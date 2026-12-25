import { applyEdits, modify, parse, type ParseError } from "jsonc-parser";
import { parse as toml } from "smol-toml";
import { isDeepStrictEqual } from "node:util";
import {
  existsSync,
  lstatSync,
  rmdirSync,
  rmSync,
  mkdirSync,
  accessSync,
  constants,
} from "node:fs";
import { join, dirname, resolve, relative, isAbsolute, sep } from "node:path";
import { homedir } from "node:os";
import { spawnSync } from "node:child_process";
import { lockSync } from "proper-lockfile";
import { atomic, dist, home, read, Store } from "../../core/src/store";
import { appFolders } from "../../core/src/app-folders";
import { agents, type Agent, type catalogAgents } from "../../core/src/schema";
import { sha } from "../../core/src/router";
type FirstAgent = (typeof catalogAgents)[number];
const paths: Record<FirstAgent, string[]> = {
  "claude-code": [".claude", ".claude.json", "claude"],
  codex: [".agents", ".codex/config.toml", "codex"],
  antigravity: [".gemini/config", ".gemini/config/mcp_config.json", "agy"],
  "gemini-cli": [".gemini", ".gemini/settings.json", "gemini"],
  opencode: [".config/opencode", ".config/opencode/opencode.json", "opencode"],
  cursor: [".cursor", ".cursor/mcp.json", "cursor"],
  copilot: [".copilot", ".copilot/mcp-config.json", "copilot"],
};
// Sources for each location are listed in docs/AGENTS.md. Any path in `signs`
// means the assistant is present. No program is started to find out.
type Layout = {
  config: string;
  skills: string;
  projectSkills: string;
  signs: string[];
};
const firstExisting = (files: string[]) =>
  files.find((f) => existsSync(f)) ?? files[0];
function layout(
  id: Exclude<Agent, FirstAgent>,
  base: string,
  app: ReturnType<typeof appFolders>,
): Layout {
  const dot = (folder: string, config: string): Layout => ({
    config: join(base, folder, config),
    skills: join(base, folder, "skills"),
    projectSkills: folder + "/skills",
    signs: [join(base, folder)],
  });
  switch (id) {
    case "devin":
      return {
        config: join(app.devin, "mcp_config.json"),
        skills: join(app.devin, "skills"),
        projectSkills: ".devin/skills",
        signs: [app.devin],
      };
    case "cline":
      return dot(".cline", "data/settings/cline_mcp_settings.json");
    case "kiro":
      return dot(".kiro", "settings/mcp.json");
    case "amp":
      return {
        config: firstExisting(
          ["settings.json", "settings.jsonc"].map((f) =>
            join(base, ".config/amp", f),
          ),
        ),
        skills: join(base, ".config/amp/skills"),
        projectSkills: ".agents/skills",
        signs: [join(base, ".config/amp")],
      };
    case "qwen-code":
      return dot(".qwen", "settings.json");
    case "zed":
      // Zed reads user skills only from the shared folder.
      return {
        config: join(app.zed, "settings.json"),
        skills: join(base, ".agents/skills"),
        projectSkills: ".agents/skills",
        signs: [app.zed],
      };
    case "warp": {
      const warp = dot(".warp", ".mcp.json");
      return { ...warp, signs: [...warp.signs, app.warp] };
    }
    case "junie":
      return dot(".junie", "mcp/mcp.json");
    case "droid":
      return dot(".factory", "mcp.json");
    case "kilo":
      return {
        // Kilo merges these files and saves to the first that exists.
        config: firstExisting(
          [
            "kilo.jsonc",
            "kilo.json",
            "opencode.jsonc",
            "opencode.json",
            "config.json",
          ].map((f) => join(app.kilo, f)),
        ),
        skills: join(base, ".kilo/skills"),
        projectSkills: ".kilo/skills",
        signs: [app.kilo, join(base, ".kilo")],
      };
  }
}
const isFirst = (id: Agent): id is FirstAgent => id in paths;
export function adapter(
  id: Agent,
  base = homedir(),
  // Another base is a sandbox, so this machine's folders do not apply to it.
  env: NodeJS.ProcessEnv = resolve(base) === resolve(homedir())
    ? process.env
    : {},
  platform: string = process.platform,
) {
  const restartHint = "Restart " + id + " to reload skills and MCP.";
  if (!isFirst(id)) {
    const at = layout(id, base, appFolders(base, env, platform));
    return {
      id,
      detect: () => at.signs.some((p) => within(base, p) && existsSync(p)),
      version: () => undefined,
      skillsDir: (project?: string) =>
        project ? join(project, at.projectSkills) : at.skills,
      mcpConfig: (project?: string) => {
        if (project) throw Error("No project MCP configuration for " + id);
        return at.config;
      },
      supportsHooks: false,
      restartHint,
    };
  }
  const [folder, file, exe] = paths[id];
  const config = join(base, file);
  const version = () =>
    spawnSync(exe, ["--version"], {
      encoding: "utf8",
      timeout: 2000,
      windowsHide: true,
    }).stdout?.trim();
  return {
    id,
    detect: () =>
      existsSync(
        dirname(config) === base ? join(base, folder) : dirname(config),
      ) || !!version(),
    version,
    skillsDir: (project?: string) =>
      project
        ? join(project, id === "antigravity" ? ".agents" : folder, "skills")
        : join(base, folder, "skills"),
    mcpConfig: (project?: string) =>
      project
        ? join(project, id === "antigravity" ? ".agents/mcp_config.json" : file)
        : id === "opencode" && existsSync(config + "c")
          ? config + "c"
          : config,
    supportsHooks: id === "claude-code",
    restartHint,
  };
}
export function value(
  id: Agent,
  node = process.execPath,
  server = join(dist, "server.js"),
) {
  return id === "opencode" || id === "kilo"
    ? { type: "local", command: [node, server, id], enabled: true }
    : id === "copilot"
      ? { type: "local", command: node, args: [server, id], tools: ["*"] }
      : { command: node, args: [server, id] };
}
const keys: Partial<Record<Agent, string>> = {
  codex: "mcp_servers",
  opencode: "mcp",
  kilo: "mcp",
  amp: "amp.mcpServers",
  zed: "context_servers",
};
const key = (id: Agent) => keys[id] ?? "mcpServers";
function decode(id: Agent, raw: string) {
  const errors: ParseError[] = [];
  const obj =
    id === "codex"
      ? toml(raw)
      : parse(raw || "{}", errors, { allowTrailingComma: true });
  if (
    errors.length ||
    !obj ||
    typeof obj !== "object" ||
    Array.isArray(obj) ||
    (key(id) in obj &&
      (!obj[key(id)] ||
        typeof obj[key(id)] !== "object" ||
        Array.isArray(obj[key(id)])))
  )
    throw Error("Invalid config for " + id);
  const item = obj[key(id)]?.skillpick;
  return item === undefined ? undefined : JSON.parse(JSON.stringify(item));
}
type Entry = Record<string, unknown>;
// Assistants add their own switches (disabled, autoApprove, timeouts) to the
// entry. It is still ours while it starts the same program.
const launch = (x: unknown) => [
  (x as Entry | undefined)?.command,
  (x as Entry | undefined)?.args,
];
const ours = (prev: unknown, owned: unknown) =>
  !!prev &&
  typeof prev === "object" &&
  !!owned &&
  isDeepStrictEqual(launch(prev), launch(owned));

function mergeToml(raw: string, next: Entry | undefined, prev: unknown) {
  const lines = raw.split(/(?<=\n)/);
  const start = lines.findIndex((l) =>
    /^\[mcp_servers\.skillpick\]/.test(l.trim()),
  );
  let end = start < 0 ? -1 : start + 1;
  while (start >= 0 && end < lines.length) {
    // The entry's own sub-tables, such as its env, belong to it.
    const line = lines[end].trim();
    if (/^\[/.test(line) && !/^\[mcp_servers\.skillpick\./.test(line)) break;
    end++;
  }
  // Blank lines and comments before the next table belong to that table.
  while (end > start + 1 && /^(#.*)?$/.test(lines[end - 1].trim())) end--;
  if (!next) {
    if (start >= 0) lines.splice(start, end - start);
    return lines.join("");
  }
  const own = ["command", "args"].map(
    (k) => k + " = " + JSON.stringify(next[k]) + "\n",
  );
  if (prev === undefined || start < 0)
    return raw + "\n[mcp_servers.skillpick]\n" + own.join("");
  const kept = lines
    .slice(start + 1, end)
    .filter((l) => !/^\s*(command|args)\s*=/.test(l));
  lines.splice(start + 1, end - start - 1, ...own, ...kept);
  return lines.join("");
}
// Everything in the file except our entry.
function others(id: Agent, raw: string) {
  const obj = (
    id === "codex"
      ? toml(raw)
      : (parse(raw || "{}", [], { allowTrailingComma: true }) ?? {})
  ) as Entry;
  const rest = { ...((obj[key(id)] as Entry | undefined) ?? {}) };
  delete rest.skillpick;
  return { ...obj, [key(id)]: rest };
}
export function merge(id: Agent, raw: string, next: unknown, owned?: unknown) {
  const prev = decode(id, raw);
  if (isDeepStrictEqual(prev, next)) return raw;
  // A missing entry was removed by hand, so there is nothing to protect.
  if (prev !== undefined && !ours(prev, owned))
    throw Error(
      "Existing or edited skillpick entry for " +
        id +
        ". Remove that entry from its settings and retry.",
    );
  const wanted = next
    ? {
        ...(next as Entry),
        ...(prev as Entry | undefined),
        ...Object.fromEntries(
          ["command", "args"]
            .filter((k) => k in (next as Entry))
            .map((k) => [k, (next as Entry)[k]]),
        ),
      }
    : undefined;
  if (isDeepStrictEqual(prev, wanted)) return raw;
  const updated =
    id === "codex"
      ? mergeToml(raw, wanted, prev)
      : applyEdits(
          raw || "{}",
          modify(raw || "{}", [key(id), "skillpick"], wanted, {}),
        );
  if (
    !isDeepStrictEqual(decode(id, updated), wanted) ||
    !isDeepStrictEqual(others(id, raw), others(id, updated))
  )
    throw Error("Cannot safely modify " + id);
  return updated;
}
type RecordFile = {
  path: string;
  before: string | null;
  after: string;
  config?: boolean;
  entry?: unknown;
};
type Ledger = Partial<Record<Agent, RecordFile[]>>;
const within = (base: string, path: string) => {
  const r = relative(base, path);
  return !r.startsWith("..") && !isAbsolute(r);
};
const snapshot = (p: string) => (existsSync(p) ? read(p) : null);
const restore = (p: string, data: string | null) =>
  data === null ? rmSync(p, { force: true }) : atomic(p, data);
export function transaction<T>(dir: string, run: () => T) {
  mkdirSync(dir, { recursive: true });
  const release = lockSync(dir, {
    stale: 30000,
    lockfilePath: join(dir, ".skillpick-write.lock"),
  });
  try {
    return run();
  } finally {
    release();
  }
}
function linked(path: string, base: string) {
  for (let p = path; p !== base && p !== dirname(p); p = dirname(p))
    if (lstatSync(p).isSymbolicLink()) return true;
  return false;
}
// Removes the folders a deleted skill leaves empty, never the skills folder
// itself or a folder that still holds anything.
function prune(dir: string, root: string) {
  while (dir.startsWith(root + sep)) {
    try {
      rmdirSync(dir);
    } catch {
      return;
    }
    dir = dirname(dir);
  }
}
export function install(
  ids: Agent[],
  db: Store | undefined,
  remove = false,
  dry = false,
  base = homedir(),
  state = home,
  server = join(dist, "server.js"),
  router = join(dist, "../router-skill/SKILL.md"),
) {
  base = resolve(base);
  const ledger = join(state, "installed.json"),
    journal = join(state, "transaction.json");
  function recover() {
    if (existsSync(journal)) {
      const saved: [string, string | null][] = JSON.parse(read(journal));
      for (const [path, data] of saved.reverse()) restore(path, data);
      rmSync(journal);
    }
  }
  function run() {
    if (!dry) recover();
    const records: Ledger = JSON.parse(snapshot(ledger) || "{}");
    const changes = new Map<string, string | null>(),
      hints: string[] = [];
    const selected = ids.length
      ? [...new Set(ids)]
      : agents.filter((a) => (remove ? records[a] : adapter(a, base).detect()));
    if (!selected.length && !remove)
      throw Error("No agents detected. Select --agent explicitly.");
    for (const id of selected) {
      const a = adapter(id, base),
        old = records[id] || [],
        files: RecordFile[] = [];
      if (
        id === "antigravity" &&
        ["antigravity", "antigravity-cli"].some((d) =>
          existsSync(join(base, ".gemini", d, "skills")),
        )
      )
        hints.push("Legacy Antigravity skills found");
      if (
        id === "amp" &&
        ["settings.json", "settings.jsonc"].every((f) =>
          existsSync(join(base, ".config/amp", f)),
        )
      )
        hints.push("Both Amp settings files exist. Using " + a.mcpConfig());
      const desired = new Map<string, string>();
      if (!remove) {
        desired.set(
          join(a.skillsDir(), "skillpick-router/SKILL.md"),
          read(router),
        );
        for (const sid of db!.data.core) {
          const s = db!.skill(sid);
          for (const f of s.files) {
            const bytes = db!.file(s, f.path);
            if (!Buffer.from(bytes.toString()).equals(bytes))
              throw Error("Binary native file unsupported");
            desired.set(join(a.skillsDir(), s.name, f.path), bytes.toString());
          }
        }
        desired.set(a.mcpConfig(), "");
      }
      for (const p of new Set([...old.map((f) => f.path), ...desired.keys()])) {
        // Assistants can read the same skills folder. Every one of them
        // records the file, and only the last one to leave restores it.
        const shared = agents
          .filter((other) => other !== id)
          .flatMap((other) => records[other] ?? [])
          .filter((f) => f.path === p && !f.config);
        const prior = old.find((f) => f.path === p) ?? shared[0];
        if (shared.length && !desired.has(p)) continue;
        // The Skills CLI may already have installed the very same router,
        // often as a link. Reuse it instead of reporting a collision.
        const identical =
          !prior &&
          p !== a.mcpConfig() &&
          desired.has(p) &&
          existsSync(p) &&
          read(p) === desired.get(p);
        if (identical && linked(p, base)) {
          hints.push("Using the identical linked skill " + p);
          continue;
        }
        let ancestor = dirname(p);
        while (ancestor !== base && ancestor !== dirname(ancestor)) {
          if (existsSync(ancestor) && lstatSync(ancestor).isSymbolicLink())
            throw Error("Linked agent directory");
          ancestor = dirname(ancestor);
        }
        if (ancestor !== base)
          throw Error("Unexpected agent path outside your home folder: " + p);
        if (existsSync(p)) {
          if (lstatSync(p).isSymbolicLink())
            throw Error("Refusing linked destination");
          accessSync(p, constants.W_OK);
        }
        // An assistant earlier in this run may already have planned a write.
        const current = changes.has(p) ? changes.get(p)! : snapshot(p),
          config = prior?.config || p === a.mcpConfig(),
          entry = value(id, process.execPath, server);
        let after: string | null;
        if (desired.has(p)) {
          if (
            !prior &&
            !identical &&
            current !== null &&
            (!config || decode(id, current) !== undefined)
          )
            throw Error("Destination already exists: " + p);
          if (prior && !config && current !== null && current !== prior.after)
            throw Error("Edited skill: " + p);
          after = config
            ? merge(
                id,
                current || "",
                entry,
                current === null ? undefined : prior?.entry,
              )
            : desired.get(p)!;
          files.push({
            path: p,
            before: prior
              ? config && current !== prior.after
                ? merge(id, current || "", undefined, prior.entry)
                : prior.before
              : current,
            after,
            config,
            entry: config ? entry : undefined,
          });
          for (const f of shared) f.after = after;
        } else if (prior && current === prior.after) after = prior.before;
        else if (config && current && prior) {
          const found = decode(id, current);
          if (found !== undefined && !ours(found, prior.entry)) {
            // Now someone else's entry. It must not block other assistants.
            hints.push("Kept the changed skillpick entry in " + p);
            continue;
          }
          after = merge(id, current, undefined, prior.entry);
        } else {
          hints.push("Preserved edited file " + p);
          continue;
        }
        if (after !== current) changes.set(p, after);
      }
      if (remove) delete records[id];
      else records[id] = files;
      hints.push(a.restartHint);
    }
    const changed = [...changes.keys()];
    if (
      !dry &&
      (changed.length || JSON.stringify(records) !== (snapshot(ledger) || "{}"))
    ) {
      changes.set(ledger, JSON.stringify(records));
      const saved = [...changes.keys()].map((p) => [p, snapshot(p)] as const);
      for (const [p, data] of saved)
        if (data !== null) atomic(join(state, "backups", sha(p + data)), data);
      atomic(journal, JSON.stringify(saved));
      try {
        for (const [p, data] of changes) restore(p, data);
        rmSync(journal);
      } catch (e) {
        recover();
        throw e;
      }
      for (const id of selected) {
        const root = adapter(id, base).skillsDir();
        for (const [p, data] of changes)
          if (data === null) prune(dirname(p), root);
      }
    }
    return { changed, hints };
  }
  return dry ? run() : transaction(state, run);
}
