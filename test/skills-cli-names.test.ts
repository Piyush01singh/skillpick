// Commands named after the `skills` CLI, and the grouped top-level help.
import { afterAll, expect, it } from "vitest";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { execa } from "execa";
import { fake } from "./fixtures/home";
import { removeImport } from "../packages/cli/src/import";
import {
  describe as describeSkill,
  loadRegistry,
  saveRegistry,
} from "../packages/core/src/local";
import { agents } from "../packages/core/src/schema";

const f = fake();
const cwd = join(f.dir, "repo");
mkdirSync(join(cwd, ".git"), { recursive: true });
afterAll(f.cleanup);

const run = (...args: string[]) =>
  execa(process.execPath, [join(process.cwd(), "dist/cli.js"), ...args], {
    cwd,
    env: { ...f.env, CODEX_HOME: "", CLAUDE_CONFIG_DIR: "", CI: "1" },
    reject: false,
  });
const json = async (...args: string[]) =>
  JSON.parse((await run(...args)).stdout);

function put(path: string, name: string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `---\nname: ${name}\ndescription: Guide ${name}\n---\n`);
}
// Record imports as applyImport would, without a network.
function seed(...skills: [id: string, repo: string][]) {
  const registry = loadRegistry(f.home);
  registry.imports = skills.map(([id, repo]) => {
    const name = id.split("-from-")[0];
    const dir = join(f.home, "imports", ...repo.split("/"), id);
    put(join(dir, "SKILL.md"), name);
    return {
      ...describeSkill(dir, name),
      id: "local/import/" + id,
      scope: "import" as const,
      agents: [...agents],
      source: { repo, commit: "b".repeat(40) },
    };
  });
  saveRegistry(registry, f.home);
}

it("runs the same search as find", async () => {
  const [a, b] = await Promise.all([
    json("search", "keyword1"),
    json("find", "keyword1"),
  ]);
  expect(b).toEqual(a);
  expect(b.results[0].name).toBe("item-1");
});

it("treats add as import, including its review requirement and short flags", async () => {
  expect((await run("add", "--help")).stdout).toBe(
    (await run("import", "--help")).stdout,
  );
  const bad = await run("add", "../x", "-s", "one", "-y");
  expect(bad.exitCode).toBe(1);
  expect(bad.stderr).toContain("Use owner/repository");
});

it("lists own skills with local and leaves list for project preferences", async () => {
  expect((await json("local")).skills).toEqual([]);
  put(join(cwd, ".claude/skills/house-style/SKILL.md"), "house-style");
  await run("scan");
  seed(["alpha", "acme/tools"]);
  const { skills, tip } = await json("local");
  expect(tip).toBeUndefined();
  expect(
    skills.map((s: { id: string; scope: string }) => [s.id, s.scope]),
  ).toEqual([
    ["local/project/house-style", "project"],
    ["local/import/alpha", "import"],
  ]);
  expect(skills[1].source.repo).toBe("acme/tools");
  expect(await json("list")).toMatchObject({ pinned: [], blocked: [] });
});

it("removes imports by name, ID or repository, all or nothing", async () => {
  seed(
    ["alpha", "acme/tools"],
    ["beta", "acme/tools"],
    ["gamma", "acme/other"],
    ["alpha-from-zed", "zed/tools"],
  );
  const ids = () => loadRegistry(f.home).imports.map((s) => s.id);
  const before = ids();
  for (const [targets, message] of [
    [["beta", "missing"], "No imported skill named missing"],
    [["alpha"], "Several imports are named alpha"],
    [["house-style"], "delete them there"],
    [["acme/tools@beta"], "without @"],
    [["nobody/nothing"], "Nothing imported from nobody/nothing"],
  ] as const) {
    const { exitCode, stderr } = await run("remove", ...targets);
    expect(exitCode).toBe(1);
    expect(stderr).toContain(message);
    expect(ids()).toEqual(before);
  }
  expect(await json("remove", "beta", "local/import/alpha-from-zed")).toEqual({
    removed: ["local/import/beta", "local/import/alpha-from-zed"],
  });
  expect(existsSync(join(f.home, "imports/acme/tools/beta"))).toBe(false);
  expect(existsSync(join(f.home, "imports/acme/tools/alpha"))).toBe(true);
  expect(await json("rm", "acme/tools")).toEqual({
    removed: ["local/import/alpha"],
  });
  // The original spelling still works.
  expect(await json("import", "acme/other", "--remove")).toEqual({
    removed: ["local/import/gamma"],
  });
  expect(() => removeImport("acme/tools", f.home)).toThrow("Nothing imported");
});

it("groups every command with a description in the help", async () => {
  const { stdout, exitCode } = await run("--help");
  expect(exitCode).toBe(0);
  expect(stdout).not.toContain("Other:");
  const rows = [
    ...stdout.matchAll(/^ {2}([a-z]+)(?:, [a-z]+)*(?: .*?)? {2,}(\S.*)$/gm),
  ];
  expect(rows.map((r) => r[1])).toEqual([
    ...["try", "search", "use", "recommend"],
    ...["setup", "doctor", "update", "rollback", "install", "uninstall"],
    ...["scan", "refresh", "local", "import", "remove", "collection"],
    ...["init", "pin", "off", "unpin", "list"],
    ...[
      "export",
      "tools",
      "pack",
      "runtime",
      "cache",
      "telemetry",
      "serve",
      "version",
    ],
  ]);
  const bare = await run();
  expect(bare).toMatchObject({ exitCode: 0, stdout });
  expect((await run("collection")).stdout).toContain("remove [options] <name>");
  expect((await run("no-such-command")).exitCode).toBe(1);
});
