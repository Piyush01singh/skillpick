import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { parse } from "jsonc-parser";
import { agents, catalogAgents, type Agent } from "../packages/core/src/schema";
import { adapter, install, value } from "../packages/cli/src/adapters";
import { scanLocal } from "../packages/core/src/local";
import { Router, sha } from "../packages/core/src/router";
import { atomic, read, Store } from "../packages/core/src/store";
import { record, telemetry } from "../packages/core/src/telemetry";
import { fixtures } from "./fixtures/catalog";
import { fake } from "./fixtures/home";

const server = resolve("dist/server.js"),
  router = resolve("router-skill/SKILL.md");
let f: ReturnType<typeof fake>;
beforeEach(() => {
  f = fake();
});
afterEach(() => f.cleanup());

const run = (ids: Agent[], remove = false, dry = false) =>
  install(ids, new Store(f.root), remove, dry, f.dir, f.home, server, router);
const added = agents.filter(
  (id) => !(catalogAgents as readonly string[]).includes(id),
);
const tree = (dir: string) =>
  existsSync(dir)
    ? readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((e) => e.isFile())
        .map((e) => join(e.parentPath, e.name))
        .filter((p) => !p.startsWith(f.home))
        .sort()
    : [];

// The key each assistant's own documentation gives for its server list.
const keys: Record<string, string> = {
  amp: "amp.mcpServers",
  kilo: "mcp",
  zed: "context_servers",
};
const other = { command: "other", args: ["--flag"] };
const withComments = (id: Agent) =>
  "// top comment\n{\n  /* theme */ " +
  '"theme": "dark",\n  "' +
  (keys[id] ?? "mcpServers") +
  '": {\n    // mine\n    "other": ' +
  JSON.stringify(other) +
  ",\n  },\n}\n";

describe.each(added)("%s", (id) => {
  const config = () => adapter(id, f.dir).mcpConfig();
  const entry = (raw: string) =>
    parse(raw, [], { allowTrailingComma: true })[keys[id] ?? "mcpServers"];

  it("connects without an existing configuration and removes everything", () => {
    const planned = run([id], false, true).changed;
    expect(tree(f.dir)).toEqual([]);
    expect(run([id]).changed).toEqual(planned);
    expect(tree(f.dir)).toEqual(planned.map((p) => resolve(p)).sort());
    expect(entry(read(config()))).toEqual({
      skillpick: value(id, process.execPath, server),
    });
    expect(
      existsSync(
        join(adapter(id, f.dir).skillsDir(), "skillpick-router/SKILL.md"),
      ),
    ).toBe(true);
    expect(run([id]).changed).toEqual([]);
    run([id], true);
    expect(tree(f.dir)).toEqual([]);
  });

  it("keeps comments and other servers, backs up and restores exactly", () => {
    const original = withComments(id);
    atomic(config(), original);
    expect(run([id], false, true).changed).toContain(config());
    expect(read(config())).toBe(original);
    run([id]);
    const updated = read(config());
    for (const kept of ["// top comment", "/* theme */", "// mine"])
      expect(updated).toContain(kept);
    expect(entry(updated)).toEqual({
      other,
      skillpick: value(id, process.execPath, server),
    });
    expect(read(join(f.home, "backups", sha(config() + original)))).toBe(
      original,
    );
    expect(run([id]).changed).toEqual([]);
    run([id], true);
    expect(read(config())).toBe(original);
  });

  it("removes only its own entry after the user edits the file", () => {
    atomic(config(), withComments(id));
    run([id]);
    atomic(config(), read(config()).replace('"dark"', '"light"'));
    run([id], true);
    expect(read(config())).toContain('"light"');
    expect(read(config())).toContain("// mine");
    expect(entry(read(config()))).toEqual({ other });
  });

  it("accepts an empty file and refuses malformed or conflicting ones", () => {
    atomic(config(), "");
    run([id]);
    run([id], true);
    expect(read(config())).toBe("");
    const key = JSON.stringify(keys[id] ?? "mcpServers");
    for (const [raw, message] of [
      ["{broken", "Invalid config"],
      ["[]", "Invalid config"],
      ["{" + key + ":[]}", "Invalid config"],
      ["{" + key + ':{"skillpick":{"command":"mine"}}}', "already exists"],
    ]) {
      atomic(config(), raw);
      expect(() => run([id])).toThrow(message);
      expect(tree(f.dir)).toEqual([resolve(config())]);
      expect(read(config())).toBe(raw);
    }
  });

  it("is detected from its folder without creating anything", () => {
    expect(adapter(id, f.dir).detect()).toBe(false);
    expect(tree(f.dir)).toEqual([]);
    atomic(config(), "{}");
    expect(adapter(id, f.dir).detect()).toBe(true);
    expect(adapter(id, f.dir).version()).toBeUndefined();
  });

  it("finds its user and project skills and routes without catalog ratings", async () => {
    const skill = (name: string) =>
      `---\nname: ${name}\ndescription: ${name} steps\n---\nBody\n`;
    const a = adapter(id, f.dir),
      repo = join(f.dir, "work/repo");
    atomic(join(repo, ".git/HEAD"), "");
    atomic(join(a.skillsDir(), "user-one/SKILL.md"), skill("user-one"));
    atomic(join(a.skillsDir(repo), "repo-one/SKILL.md"), skill("repo-one"));
    const found = scanLocal({
      cwd: repo,
      base: f.dir,
      state: f.home,
      env: {},
    });
    for (const name of ["user-one", "repo-one"])
      expect(found.skills.find((s) => s.name === name)?.agents).toContain(id);
    expect(
      (await new Router(fixtures).find("keyword1", { agent: id })).results[0]
        ?.name,
    ).toBe("item-1");
  });
});

it("resolves platform folders the way each assistant documents them", () => {
  const at = (id: Agent, platform: string, env = {}) => {
    const a = adapter(id, f.dir, env, platform);
    return [a.mcpConfig(), a.skillsDir()].map((p) =>
      relative(f.dir, p).replaceAll("\\", "/"),
    );
  };
  const xdg = { XDG_CONFIG_HOME: join(f.dir, "xdg") };
  expect(at("zed", "win32")).toEqual([
    "AppData/Roaming/Zed/settings.json",
    ".agents/skills",
  ]);
  expect(at("zed", "darwin", xdg)[0]).toBe(".config/zed/settings.json");
  expect(at("zed", "linux")[0]).toBe(".config/zed/settings.json");
  expect(at("zed", "linux", xdg)[0]).toBe("xdg/zed/settings.json");
  expect(at("devin", "win32")).toEqual([
    "AppData/Roaming/devin/mcp_config.json",
    "AppData/Roaming/devin/skills",
  ]);
  expect(at("devin", "win32", { APPDATA: join(f.dir, "R") })[0]).toBe(
    "R/devin/mcp_config.json",
  );
  expect(at("devin", "darwin")).toEqual([
    ".config/devin/mcp_config.json",
    ".config/devin/skills",
  ]);
  for (const platform of ["darwin", "linux"])
    expect(at("devin", platform, xdg)[0]).toBe("xdg/devin/mcp_config.json");
  for (const platform of ["win32", "darwin", "linux"]) {
    expect(at("kilo", platform, xdg)[0]).toBe("xdg/kilo/kilo.jsonc");
    expect(at("amp", platform, xdg)[0]).toBe(".config/amp/settings.json");
  }
  // A relative value is not a location.
  expect(at("kilo", "linux", { XDG_CONFIG_HOME: "x" })[0]).toBe(
    ".config/kilo/kilo.jsonc",
  );
});

it("ignores settings folders outside the home folder", () => {
  const env = { APPDATA: resolve(f.dir, "../elsewhere"), XDG_CONFIG_HOME: "" };
  const a = adapter("zed", f.dir, env, "win32");
  expect(a.detect()).toBe(false);
  expect(relative(f.dir, a.mcpConfig()).startsWith("..")).toBe(true);
});

it("uses the settings file that Amp and Kilo already have", () => {
  const amp = (name: string) => join(f.dir, ".config/amp", name);
  atomic(amp("settings.jsonc"), "{}");
  expect(adapter("amp", f.dir).mcpConfig()).toBe(amp("settings.jsonc"));
  atomic(amp("settings.json"), "{}");
  expect(run(["amp"]).hints.join()).toContain("Both Amp settings files exist");
  expect(read(amp("settings.jsonc"))).toBe("{}");
  const kilo = (name: string) => join(f.dir, ".config/kilo", name);
  atomic(kilo("kilo.json"), "{}");
  expect(adapter("kilo", f.dir).mcpConfig()).toBe(kilo("kilo.json"));
  atomic(kilo("kilo.jsonc"), "{}");
  expect(adapter("kilo", f.dir).mcpConfig()).toBe(kilo("kilo.jsonc"));
});

describe("a skills folder shared by Codex and Zed", () => {
  const file = () => join(f.dir, ".agents/skills/item-1/SKILL.md");

  it.each([
    ["codex", "zed"],
    ["zed", "codex"],
  ] as Agent[][])("keeps files until %s and then %s leave", (first, last) => {
    run([first]);
    run([last]);
    const body = read(file());
    run([first], true);
    expect(read(file())).toBe(body);
    expect(run([last]).changed).toEqual([]);
    run([last], true);
    expect(tree(f.dir)).toEqual([]);
  });

  it("installs and removes both in one run", () => {
    run(["codex", "zed"]);
    expect(run(["codex", "zed"]).changed).toEqual([]);
    run([], true);
    expect(tree(f.dir)).toEqual([]);
  });

  it("returns a file that existed before either of them", () => {
    run(["codex"]);
    const body = read(file());
    run(["codex"], true);
    atomic(file(), body);
    run(["codex"]);
    run(["zed"]);
    run(["codex"], true);
    run(["zed"], true);
    expect(tree(f.dir)).toEqual([file()]);
    expect(read(file())).toBe(body);
  });

  it("updates the copy for both when the catalog changes", () => {
    run(["codex", "zed"]);
    const source = join(f.root, "skills", fixtures[0].id, "SKILL.md");
    const next = read(source) + "\nNew line\n";
    atomic(source, next);
    const catalog = JSON.parse(read(join(f.root, "catalog.json")));
    Object.assign(
      catalog.skills
        .find((s: { id: string }) => s.id === fixtures[0].id)
        .files.find((x: { path: string }) => x.path === "SKILL.md"),
      { sha256: sha(next), bytes: Buffer.byteLength(next) },
    );
    atomic(join(f.root, "catalog.json"), JSON.stringify(catalog));
    expect(run(["codex"]).changed).toHaveLength(1);
    expect(run(["zed"]).changed).toEqual([]);
    run(["codex"], true);
    expect(run(["zed"]).changed).toEqual([]);
    run(["zed"], true);
    expect(tree(f.dir)).toEqual([]);
  });

  it("still refuses to overwrite an edited shared file", () => {
    run(["codex"]);
    atomic(file(), "edited");
    expect(() => run(["zed"])).toThrow("Edited skill");
    run(["codex"], true);
    expect(read(file())).toBe("edited");
  });
});

it("reads a ledger written before these assistants existed", () => {
  run(["codex"]);
  const ledger = join(f.home, "installed.json");
  expect(Object.keys(JSON.parse(read(ledger)))).toEqual(["codex"]);
  run(["zed", "kiro"]);
  expect(Object.keys(JSON.parse(read(ledger))).sort()).toEqual([
    "codex",
    "kiro",
    "zed",
  ]);
  run(["codex"], true);
  run(["zed", "kiro"], true);
  expect(read(ledger)).toBe("{}");
  rmSync(ledger);
});

it("reports assistants the telemetry collector does not know as unknown", async () => {
  telemetry("on", f.home);
  for (const agent of ["kiro", "codex"] as const)
    await record({ action: "setup", agent }, f.home, Date.now(), "");
  const rows = read(join(f.home, "pending.jsonl")).trim().split("\n");
  expect(rows.map((row) => JSON.parse(row).agent)).toEqual([
    "unknown",
    "codex",
  ]);
});

it("leaves no empty skill folders behind, and keeps the user's own", () => {
  run(["cursor"]);
  const skills = adapter("cursor", f.dir).skillsDir();
  atomic(join(skills, "mine/SKILL.md"), "my skill");
  expect(readdirSync(skills)).toContain("skillpick-router");
  run([], true);
  expect(readdirSync(skills)).toEqual(["mine"]);
});

describe("an entry the assistant or user added settings to", () => {
  const path = (id: Agent) => adapter(id, f.dir).mcpConfig();
  const edit = (id: Agent, key: string, value: unknown) => {
    const raw = JSON.parse(read(path(id)));
    raw.mcpServers.skillpick[key] = value;
    atomic(path(id), JSON.stringify(raw, null, 2));
  };

  it("keeps the settings on reinstall and never blocks uninstall", () => {
    run(["cursor", "kiro"]);
    edit("kiro", "autoApprove", ["find_skills"]);
    run(["cursor", "kiro"]);
    expect(JSON.parse(read(path("kiro"))).mcpServers.skillpick).toEqual({
      ...value("kiro", process.execPath, server),
      autoApprove: ["find_skills"],
    });
    run([], true);
    for (const id of ["cursor", "kiro"] as const)
      expect(existsSync(path(id)) ? read(path(id)) : "").not.toContain(
        "skillpick",
      );
  });

  it("leaves a replaced entry alone but disconnects the others", () => {
    run(["cursor", "kiro"]);
    edit("kiro", "command", "their-own-server");
    expect(() => run(["kiro"])).toThrow(/edited skillpick entry for kiro/);
    expect(run([], true).hints.join()).toContain("Kept the changed");
    expect(read(path("kiro"))).toContain("their-own-server");
    expect(existsSync(path("cursor"))).toBe(false);
    expect(JSON.parse(read(join(f.home, "installed.json")))).toEqual({});
  });

  it("handles extra Codex keys and sub-tables without touching its neighbours", () => {
    const before =
      '# mine\nmodel = "x"\n\n[mcp_servers.other]\ncommand = "o"\n';
    atomic(path("codex"), before);
    run(["codex"]);
    const after =
      '\n# about tools\n[tools]\nweb = true\n\n[[list]]\nname = "a"\n';
    atomic(
      path("codex"),
      read(path("codex")) +
        'startup_timeout_sec = 20\n\n[mcp_servers.skillpick.env]\nA = "1"\n' +
        after,
    );
    run(["codex"]);
    expect(read(path("codex"))).toContain("startup_timeout_sec = 20");
    run(["codex"], true);
    expect(read(path("codex"))).not.toMatch(/skillpick|timeout|A = /);
    expect(read(path("codex")).startsWith(before)).toBe(true);
    expect(read(path("codex")).endsWith(after)).toBe(true);
  });
});
