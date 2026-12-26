import { it, expect, afterEach } from "vitest";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const made: string[] = [];
afterEach(() => {
  for (const dir of made.splice(0))
    rmSync(dir, { recursive: true, force: true });
});
const temp = () => {
  const dir = mkdtempSync(join(tmpdir(), "skillpick-image-"));
  made.push(dir);
  return dir;
};
// A stand-in app: the CLI records each attempt and activates a catalog once it
// has failed `failures` times. The server only reports that it started.
function app(failures: number, hang = false) {
  const root = temp();
  mkdirSync(join(root, "dist"));
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({ type: "module", version: "1.0.0" }),
  );
  writeFileSync(
    join(root, "dist/cli.js"),
    `import fs from "node:fs";import os from "node:os";import path from "node:path";
const state=path.join(os.homedir(),".skillpick"),log=path.join(state,"attempts");
fs.appendFileSync(log,"x");console.log("noise on stdout");
fs.writeFileSync(log+".args",JSON.stringify(process.argv.slice(2)));
if(${hang}) await new Promise(r=>setTimeout(r,60000));
if(fs.readFileSync(log,"utf8").length<=${failures}) process.exit(1);
fs.mkdirSync(path.join(state,"versions/abc"),{recursive:true});
fs.writeFileSync(path.join(state,"versions/abc/manifest.json"),'{"version":"1.0.0"}');
fs.writeFileSync(path.join(state,"current"),"abc");`,
  );
  writeFileSync(
    join(root, "dist/server.js"),
    `if(/server\\.js$/.test(process.argv[1])) console.log('{"served":true}');`,
  );
  return root;
}
function start(root: string, home: string, env: Record<string, string> = {}) {
  return spawnSync(
    process.execPath,
    [resolve("scripts/docker-entrypoint.mjs")],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        HOME: home,
        USERPROFILE: home,
        SKILLPICK_APP: root,
        SKILLPICK_RETRY_DELAY: "0",
        ...env,
      },
    },
  );
}
const attempts = (home: string) =>
  readFileSync(join(home, ".skillpick/attempts"), "utf8").length;

it("downloads once on an empty cache and reuses a warm one", () => {
  const root = app(0),
    home = temp();
  for (let i = 0; i < 2; i++) {
    const run = start(root, home);
    expect(run.status).toBe(0);
    expect(run.stdout).toBe('{"served":true}\n');
  }
  expect(attempts(home)).toBe(1);
  expect(readFileSync(join(home, ".skillpick/attempts.args"), "utf8")).toBe(
    '["update"]',
  );
});
it("bootstraps a signed light catalog on constrained hosts only when requested", () => {
  const home = temp();
  const root = app(0);
  expect(start(root, home, { SKILLPICK_LIGHT_BOOTSTRAP: "1" }).status).toBe(0);
  expect(readFileSync(join(home, ".skillpick/attempts.args"), "utf8")).toBe(
    '["update","--light"]',
  );
  expect(start(root, home).status).toBe(0);
  expect(attempts(home)).toBe(1);
});
it("retries a failed download and keeps stdout clean", () => {
  const home = temp(),
    run = start(app(2), home);
  expect(run.stdout).toBe('{"served":true}\n');
  expect(run.stderr).toContain("noise on stdout");
  expect(attempts(home)).toBe(3);
});
it("fails without serving when no catalog can be fetched", () => {
  const home = temp(),
    run = start(app(99), home);
  expect(run.status).toBe(1);
  expect(run.stdout).toBe("");
  expect(run.stderr).toMatch(/no catalog/);
  expect(attempts(home)).toBe(3);
});
it("enforces the startup deadline on a stalled download", () => {
  const started = Date.now(),
    run = start(app(0, true), temp(), { SKILLPICK_STARTUP_TIMEOUT: "2" });
  expect(run.status).toBe(1);
  expect(run.stdout).toBe("");
  expect(Date.now() - started).toBeLessThan(20000);
});
it("serves an installed older catalog when the update fails", () => {
  const home = temp(),
    state = join(home, ".skillpick");
  mkdirSync(join(state, "versions/old"), { recursive: true });
  writeFileSync(
    join(state, "versions/old/manifest.json"),
    '{"version":"0.9.0"}',
  );
  writeFileSync(join(state, "current"), "old");
  const run = start(app(99), home);
  expect(run.status).toBe(0);
  expect(run.stdout).toBe('{"served":true}\n');
  expect(run.stderr).toMatch(/serving the installed catalog 0\.9\.0/);
});
it.skipIf(process.platform === "win32" || process.getuid?.() === 0)(
  "reports unwritable storage",
  () => {
    const home = temp();
    chmodSync(home, 0o500);
    const run = start(app(0), home);
    chmodSync(home, 0o700);
    expect(run.status).toBe(1);
    expect(run.stderr).toMatch(/not writable/);
    expect(existsSync(join(home, ".skillpick"))).toBe(false);
  },
);
