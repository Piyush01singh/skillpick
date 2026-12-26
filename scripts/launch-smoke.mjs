// Run from the repo root. Uses the published package in a fresh profile.
// Candidate mode shares its verified catalog with the local build. Release
// mode requires the published CLI itself to support a cold recommendation.
import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { execa } from "execa";

const mode = process.argv[2];
assert(["candidate", "release"].includes(mode), "Supply candidate or release");
const cli = resolve("dist/cli.js");
if (mode === "candidate") assert(existsSync(cli), "Run pnpm build first");
const root = mkdtempSync(join(tmpdir(), "skillpick-launch-"));
const pkg = "@piyush01singh/skillpick@latest";
const cases = [
  [
    "web",
    "package.json",
    JSON.stringify({
      dependencies: {
        next: "1",
        react: "1",
        "@prisma/client": "1",
        "@playwright/test": "1",
        typescript: "1",
      },
    }),
    ["next", "react", "@prisma/client", "@playwright/test", "typescript"],
  ],
  [
    "api",
    "requirements.txt",
    "fastapi>=0.103.1\npytest==7.0.0\n",
    ["fastapi", "pytest"],
  ],
  ["empty", "README.md", "Example", []],
];

try {
  for (const [name, file, body, expected] of cases) {
    const home = join(root, name);
    const cwd = join(home, "project");
    mkdirSync(join(cwd, ".git"), { recursive: true });
    writeFileSync(join(cwd, file), body);
    const options = {
      cwd,
      timeout: 120000,
      env: {
        HOME: home,
        USERPROFILE: home,
        APPDATA: join(home, "roaming"),
        LOCALAPPDATA: join(home, "local"),
        XDG_CONFIG_HOME: join(home, "config"),
        DO_NOT_TRACK: "1",
        CI: "true",
      },
    };
    const published = (...args) => execa("npx", ["-y", pkg, ...args], options);
    const run =
      mode === "candidate"
        ? (...args) => execa(process.execPath, [cli, ...args], options)
        : published;
    const state = join(home, ".skillpick");
    if (mode === "candidate" && expected.length) {
      const trial = JSON.parse(
        (await published("try", "Test a login form with Playwright", "--json"))
          .stdout,
      );
      assert(trial.results.length && trial.catalog.source === "downloaded");
      console.log("Catalog from npm", trial.catalog.cliVersion);
      const before = JSON.parse(
        (await published("recommend", "--json")).stdout,
      );
      console.log(name, "published signals", before.signals);
    }
    const preview = await run("recommend", "--human", "--download");
    assert.match(preview.stdout, /Preview only/);
    assert.equal(existsSync(join(state, "current")), !!expected.length);
    const report = JSON.parse((await run("recommend", "--json")).stdout);
    assert.deepEqual(new Set(report.signals), new Set(expected));
    assert.deepEqual(
      new Set(report.recommendations.map((r) => r.signal)),
      new Set(expected),
    );
    assert(!existsSync(join(cwd, ".skillpick.lock")));
    assert(!existsSync(join(state, "installed.json")));
    console.log(
      name,
      preview.stdout.replaceAll(cwd, "<demo>").replaceAll(home, "<home>"),
    );
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}
