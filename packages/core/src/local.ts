// Private skills: discovery, a user-owned registry, and ranking kept apart
// from the public catalog so that public scores never move. Nothing here
// executes skill content or sends it anywhere.
import {
  existsSync,
  lstatSync,
  readdirSync,
  readFileSync,
  realpathSync,
  statSync,
} from "node:fs";
import { dirname, join, relative, resolve, isAbsolute, sep } from "node:path";
import { homedir } from "node:os";
import { parseDocument } from "yaml";
import { bundledModules, screen } from "./screen";
import { appFolders } from "./app-folders";
import { atomic, home, lexicon, read, sanitize } from "./store";
import { dot, type Lexicon } from "./lexicon";
import { informative, tokens } from "./evidence";
import { brief } from "./tiers";
import { options, sha, type Context, type Match } from "./router";
import { safePart, type Agent } from "./schema";

export type LocalFile = { path: string; sha256: string; bytes: number };
export type LocalSkill = {
  id: string;
  name: string;
  description: string;
  triggers: string[];
  scope: "project" | "import" | "user";
  dir: string;
  agents: Agent[];
  license: string;
  hasScripts: boolean;
  // Static warnings from screen.ts, when anything stands out.
  flags?: string[];
  files: LocalFile[];
  source?: { repo?: string; commit?: string; ref?: string; url?: string };
  via?: "skills-cli";
};
export type Registry = {
  version: 1;
  user: LocalSkill[];
  imports: LocalSkill[];
  projects: Record<string, LocalSkill[]>;
  allow: string[];
};
export type Skipped = { path: string; reason: string };

const LIMIT = { skills: 2000, files: 200, skill: 204800, total: 10485760 };

export const within = (root: string, path: string) => {
  const r = relative(root, path);
  return !r || (!isAbsolute(r) && r !== ".." && !r.startsWith(".." + sep));
};
const real = (path: string) => {
  try {
    return realpathSync(path);
  } catch {
    return undefined;
  }
};
export function safeRelative(path: string) {
  return path
    .split("/")
    .every(
      (part) =>
        !!part &&
        part !== "." &&
        part !== ".." &&
        !/[\\:%\x00-\x1f]/.test(part) &&
        !/[. ]$/.test(part) &&
        !/^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part),
    );
}

// The nearest repository or Skillpick project. Never climbs into the home
// directory, whose skill folders belong to the user scope.
export function projectRoot(cwd: string, base = homedir()) {
  const stop = real(base) ?? resolve(base);
  const start = real(cwd) ?? resolve(cwd);
  if (start === stop) return undefined;
  for (let dir = start; dir !== stop; dir = dirname(dir)) {
    if (
      [".git", ".skillpick.lock", "skills-lock.json"].some((f) =>
        existsSync(join(dir, f)),
      )
    )
      return dir;
    if (dir === dirname(dir)) break;
  }
  return start;
}

type Root = { dir: string; agents: Agent[] };
const common: Agent[] = [
  "codex",
  "antigravity",
  "gemini-cli",
  "opencode",
  "cursor",
  "copilot",
];
// Kiro is absent because its documentation names only .kiro/skills.
const universal: Agent[] = [
  ...common,
  "devin",
  "cline",
  "amp",
  "qwen-code",
  "zed",
  "warp",
  "junie",
  "droid",
  "kilo",
];
export function userRoots(base = homedir(), env = process.env): Root[] {
  const claude = env.CLAUDE_CONFIG_DIR || join(base, ".claude");
  const codex = env.CODEX_HOME || join(base, ".codex");
  const xdg = env.XDG_CONFIG_HOME || join(base, ".config");
  const app = appFolders(base, env);
  return [
    // The Skills CLI keeps the canonical copy here and links agents to it.
    { dir: join(base, ".agents/skills"), agents: universal },
    { dir: join(claude, "skills"), agents: ["claude-code"] },
    { dir: join(codex, "skills"), agents: ["codex"] },
    { dir: join(base, ".gemini/config/skills"), agents: ["antigravity"] },
    { dir: join(base, ".gemini/antigravity/skills"), agents: ["antigravity"] },
    { dir: join(base, ".gemini/skills"), agents: ["gemini-cli"] },
    { dir: join(xdg, "opencode/skills"), agents: ["opencode"] },
    { dir: join(base, ".cursor/skills"), agents: ["cursor"] },
    { dir: join(base, ".copilot/skills"), agents: ["copilot"] },
    { dir: join(app.devin, "skills"), agents: ["devin"] },
    { dir: join(base, ".cline/skills"), agents: ["cline"] },
    { dir: join(base, ".kiro/skills"), agents: ["kiro", "devin"] },
    { dir: join(base, ".config/amp/skills"), agents: ["amp"] },
    { dir: join(base, ".qwen/skills"), agents: ["qwen-code"] },
    { dir: join(base, ".warp/skills"), agents: ["warp"] },
    { dir: join(base, ".junie/skills"), agents: ["junie"] },
    { dir: join(base, ".factory/skills"), agents: ["droid"] },
    { dir: join(base, ".kilo/skills"), agents: ["kilo"] },
    { dir: join(xdg, "agents/skills"), agents: [...common, "amp"] },
  ];
}
export function projectRoots(project: string): Root[] {
  return [
    { dir: join(project, ".agents/skills"), agents: universal },
    { dir: join(project, ".claude/skills"), agents: ["claude-code"] },
    { dir: join(project, ".codex/skills"), agents: ["codex"] },
    { dir: join(project, ".gemini/skills"), agents: ["gemini-cli"] },
    { dir: join(project, ".opencode/skills"), agents: ["opencode"] },
    { dir: join(project, ".cursor/skills"), agents: ["cursor"] },
    { dir: join(project, ".github/skills"), agents: ["copilot"] },
    { dir: join(project, ".devin/skills"), agents: ["devin"] },
    { dir: join(project, ".cline/skills"), agents: ["cline"] },
    { dir: join(project, ".kiro/skills"), agents: ["kiro", "devin"] },
    { dir: join(project, ".qwen/skills"), agents: ["qwen-code"] },
    { dir: join(project, ".warp/skills"), agents: ["warp"] },
    { dir: join(project, ".junie/skills"), agents: ["junie"] },
    { dir: join(project, ".factory/skills"), agents: ["droid"] },
    { dir: join(project, ".kilo/skills"), agents: ["kilo"] },
  ];
}

export function frontmatter(raw: string): Record<string, unknown> {
  const yaml = raw.replace(/^\ufeff/, "").match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!yaml) return {};
  try {
    const doc = parseDocument(yaml[1]);
    const value = doc.errors.length ? {} : doc.toJS({ maxAliasCount: 0 });
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}
const spdx: [RegExp, string][] = [
  [/Apache License[\s\S]{0,80}Version 2\.0/i, "Apache-2.0"],
  [/Mozilla Public License[\s\S]{0,40}2\.0/i, "MPL-2.0"],
  [/Permission is hereby granted, free of charge/i, "MIT"],
  [/Permission to use, copy, modify, and\/?or distribute/i, "ISC"],
  [
    /Redistribution and use in source and binary forms[\s\S]*neither/i,
    "BSD-3-Clause",
  ],
  [/Redistribution and use in source and binary forms/i, "BSD-2-Clause"],
  [/CC0 1\.0 Universal/i, "CC0-1.0"],
  [/Attribution 4\.0 International/i, "CC-BY-4.0"],
  [/free and unencumbered software/i, "Unlicense"],
];
export const detectLicense = (text: string) =>
  spdx.find(([re]) => re.test(text))?.[1];

// Walk one skill folder without following links.
function files(dir: string) {
  const out: (LocalFile & { data: Buffer })[] = [];
  let total = 0,
    modules = false;
  const walk = (rel: string) => {
    for (const entry of readdirSync(join(dir, rel), { withFileTypes: true })) {
      const path = rel ? rel + "/" + entry.name : entry.name;
      if (entry.name === "node_modules") modules = true;
      if (entry.name === ".git" || entry.name === "node_modules") continue;
      if (!safeRelative(path) || entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (path.split("/").length < 6) walk(path);
      } else if (entry.isFile()) {
        const bytes = statSync(join(dir, path)).size;
        total += bytes;
        if (out.length >= LIMIT.files || total > LIMIT.total)
          throw Error("Skill exceeds size limits");
        const data = readFileSync(join(dir, path));
        out.push({ path, bytes: data.length, sha256: sha(data), data });
      }
    }
  };
  walk("");
  return { all: out, modules };
}

export function describe(
  dir: string,
  fallbackName: string,
): Omit<LocalSkill, "id" | "scope" | "agents"> {
  const { all, modules } = files(dir);
  const main = all.find((f) => f.path === "SKILL.md");
  if (!main) throw Error("No SKILL.md");
  if (main.bytes > LIMIT.skill) throw Error("SKILL.md is too large");
  const meta = frontmatter(main.data.toString());
  const name = String(meta.name ?? fallbackName)
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-");
  if (!safePart.safeParse(name).success || name.length > 64)
    throw Error("Invalid skill name");
  const description = sanitize(String(meta.description ?? "")).trim();
  if (!description) throw Error("Missing description");
  const licenseFile = all.find((f) =>
    /^(LICENSE|COPYING)(\.\w+)?$/i.test(f.path),
  );
  const flags = screen(all.map((f) => [f.path, f.data] as const));
  if (modules) flags.push(bundledModules);
  return {
    ...(flags.length ? { flags } : {}),
    name,
    description: description.slice(0, 1024),
    triggers: Array.isArray(meta.triggers)
      ? meta.triggers.slice(0, 20).map(String)
      : [],
    dir,
    license:
      (typeof meta.license === "string" && meta.license.slice(0, 80)) ||
      (licenseFile && detectLicense(licenseFile.data.toString())) ||
      "unknown",
    hasScripts: all.some((f) =>
      /\.(sh|py|js|mjs|cjs|ps1|ts|rb|bat|cmd)$/i.test(f.path),
    ),
    files: all.map(({ path, sha256, bytes }) => ({ path, sha256, bytes })),
  };
}

// Skills CLI provenance: skills-lock.json in a project, .skill-lock.json
// for user installs. Only source metadata is read.
function lockFile(path: string) {
  try {
    if (statSync(path).size > 4 * 1024 ** 2) return {};
    const skills = JSON.parse(read(path)).skills;
    return skills && typeof skills === "object"
      ? (skills as Record<string, Record<string, unknown>>)
      : {};
  } catch {
    return {};
  }
}
const text = (x: unknown) =>
  typeof x === "string" ? x.slice(0, 500) : undefined;

export function discover(
  roots: Root[],
  scope: "project" | "user",
  boundary: string[],
  lock: Record<string, Record<string, unknown>> = {},
  owned: Set<string> = new Set(),
) {
  const found = new Map<string, LocalSkill>(),
    skipped: Skipped[] = [],
    conflicts: { name: string; kept: string; other: string }[] = [],
    seen = new Map<string, LocalSkill>();
  const trusted = [
    ...boundary,
    ...(scope === "user" ? roots.map((r) => r.dir) : []),
  ]
    .map(real)
    .filter((x): x is string => !!x);
  for (const root of roots) {
    const rootReal = real(root.dir);
    if (!rootReal) continue;
    // A linked project root may not lead outside the project.
    if (scope === "project" && !trusted.some((t) => within(t, rootReal))) {
      skipped.push({ path: root.dir, reason: "links outside the project" });
      continue;
    }
    const scan = (dir: string, depth: number) => {
      for (const entry of readdirSync(dir, { withFileTypes: true }).sort(
        (a, b) => a.name.localeCompare(b.name),
      )) {
        const path = join(dir, entry.name);
        if (entry.name === ".git" || entry.name === "node_modules") continue;
        if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
        const target = real(path);
        if (!target) {
          skipped.push({ path, reason: "broken link" });
          continue;
        }
        if (
          entry.isSymbolicLink() &&
          ![...trusted, rootReal].some((t) => within(t, target))
        ) {
          skipped.push({
            path,
            reason: "link leaves the allowed skill folders",
          });
          continue;
        }
        if (!statSync(target).isDirectory()) continue;
        const prior = seen.get(target);
        if (prior) {
          prior.agents = [...new Set([...prior.agents, ...root.agents])];
          continue;
        }
        if (!existsSync(join(target, "SKILL.md"))) {
          // Some agents group skills one folder deeper.
          if (depth < 1 && !entry.isSymbolicLink()) scan(path, depth + 1);
          continue;
        }
        if (
          entry.name === "skillpick-router" ||
          owned.has(resolve(path)) ||
          owned.has(target)
        )
          continue;
        if (found.size >= LIMIT.skills) return;
        try {
          if (lstatSync(join(target, "SKILL.md")).isSymbolicLink())
            throw Error("Linked SKILL.md");
          const skill = describe(target, entry.name);
          const key = skill.name;
          const same = found.get(key);
          if (same) {
            if (
              same.files.find((f) => f.path === "SKILL.md")!.sha256 ===
              skill.files.find((f) => f.path === "SKILL.md")!.sha256
            ) {
              same.agents = [...new Set([...same.agents, ...root.agents])];
              seen.set(target, same);
            } else conflicts.push({ name: key, kept: same.dir, other: target });
            continue;
          }
          const item: LocalSkill = {
            ...skill,
            id: "local/" + scope + "/" + key,
            scope,
            agents: [...root.agents],
          };
          const entryLock = lock[entry.name] ?? lock[key];
          if (entryLock) {
            item.via = "skills-cli";
            item.source = {
              repo: text(entryLock.source),
              url: text(entryLock.sourceUrl),
              ref: text(entryLock.ref),
              commit: text(entryLock.commit),
            };
          }
          found.set(key, item);
          seen.set(target, item);
        } catch (error) {
          skipped.push({ path, reason: (error as Error).message });
        }
      }
    };
    try {
      scan(root.dir, 0);
    } catch (error) {
      skipped.push({ path: root.dir, reason: (error as Error).message });
    }
  }
  return { skills: [...found.values()], skipped, conflicts };
}

export function loadRegistry(state = home): Registry {
  const empty: Registry = {
    version: 1,
    user: [],
    imports: [],
    projects: {},
    allow: [],
  };
  const path = join(state, "local.json");
  if (!existsSync(path)) return empty;
  const data = JSON.parse(read(path));
  if (data.version !== 1) throw Error("Unsupported local skill registry");
  return { ...empty, ...data };
}
export const saveRegistry = (registry: Registry, state = home) =>
  atomic(join(state, "local.json"), JSON.stringify(registry));

// Folders Skillpick itself wrote (core skills and collections).
export function ownedDirs(state = home) {
  const owned = new Set<string>();
  const add = (path: string) => {
    if (/[\\/]SKILL\.md$/.test(path)) owned.add(resolve(dirname(path)));
  };
  for (const name of ["installed.json", "collections.json"]) {
    try {
      const data = JSON.parse(read(join(state, name)));
      for (const records of Object.values<any>(data))
        for (const f of Array.isArray(records)
          ? records
          : Object.keys(records.files))
          add(typeof f === "string" ? f : f.path);
    } catch {
      /* no ledger yet */
    }
  }
  return owned;
}

export function scanLocal(
  o: {
    cwd?: string;
    base?: string;
    state?: string;
    env?: NodeJS.ProcessEnv;
    allow?: string[];
    dry?: boolean;
  } = {},
) {
  const {
    cwd = process.cwd(),
    base = homedir(),
    state = home,
    env = process.env,
  } = o;
  const registry = loadRegistry(state);
  const allow = [
    ...new Set([...registry.allow, ...(o.allow ?? []).map((p) => resolve(p))]),
  ];
  const owned = ownedDirs(state);
  const xdg = env.XDG_STATE_HOME;
  const user = discover(
    userRoots(base, env),
    "user",
    allow,
    lockFile(
      xdg
        ? join(xdg, "skills/.skill-lock.json")
        : join(base, ".agents/.skill-lock.json"),
    ),
    owned,
  );
  const root = projectRoot(cwd, base);
  const project = root
    ? discover(
        projectRoots(root),
        "project",
        [root],
        lockFile(join(root, "skills-lock.json")),
        owned,
      )
    : { skills: [], skipped: [], conflicts: [] };
  const before = [
    ...registry.user,
    ...(root ? (registry.projects[root] ?? []) : []),
  ];
  const after = [...user.skills, ...project.skills];
  const digest = (s: LocalSkill) => sha(JSON.stringify(s.files));
  const prior = new Map(before.map((s) => [s.id, digest(s)]));
  const changes = {
    added: after.filter((s) => !prior.has(s.id)).map((s) => s.id),
    changed: after
      .filter((s) => prior.has(s.id) && prior.get(s.id) !== digest(s))
      .map((s) => s.id),
    removed: before
      .filter((s) => !after.some((x) => x.id === s.id))
      .map((s) => s.id),
  };
  registry.user = user.skills;
  registry.allow = allow;
  if (root) {
    if (project.skills.length) registry.projects[root] = project.skills;
    else delete registry.projects[root];
  }
  if (!o.dry) saveRegistry(registry, state);
  return {
    project: root,
    skills: after,
    skipped: [...user.skipped, ...project.skipped],
    conflicts: [...user.conflicts, ...project.conflicts],
    changes,
  };
}

// What may be routed from here: this project first, then explicit imports,
// then user skills. Other projects' skills are never visible.
export function activeSkills(
  cwd = process.cwd(),
  state = home,
  base = homedir(),
) {
  let registry: Registry;
  try {
    registry = loadRegistry(state);
  } catch {
    return [];
  }
  const root = projectRoot(cwd, base);
  const names = new Set<string>();
  return [
    ...((root && registry.projects[root]) || []),
    ...registry.imports,
    ...registry.user,
  ].filter((s) => !names.has(s.name) && !!names.add(s.name));
}

export const isLocalId = (id: string) => id.startsWith("local/");
export function findLocal(
  id: string,
  cwd = process.cwd(),
  state = home,
  base = homedir(),
) {
  if (!isLocalId(id)) return;
  let registry: Registry;
  try {
    registry = loadRegistry(state);
  } catch {
    return;
  }
  const root = projectRoot(cwd, base);
  return [
    ...((root && registry.projects[root]) || []),
    ...registry.imports,
    ...registry.user,
  ].find((s) => s.id === id);
}

// Content is served only while it still matches what was scanned.
export function localFile(s: LocalSkill, path: string) {
  const f = s.files.find((x) => x.path === path);
  if (!f || !safeRelative(path)) throw Error("Unknown file");
  let p = s.dir;
  for (const part of path.split("/")) {
    p = join(p, part);
    if (lstatSync(p).isSymbolicLink()) throw Error("Links forbidden");
  }
  const data = readFileSync(p);
  if (data.length !== f.bytes || sha(data) !== f.sha256)
    throw Error("Local skill changed since scan. Run skillpick refresh.");
  return data;
}
export function localLabel(s: LocalSkill) {
  const warning = [
    ...(s.flags?.length ? ["review before use: " + s.flags.join(", ")] : []),
    ...(s.hasScripts ? ["review before running scripts"] : []),
  ].join("; ");
  return {
    tier: warning ? ("caution" as const) : ("standard" as const),
    ...(warning ? { warning } : {}),
    origin: "local-" + s.scope,
  };
}
export function loadLocal(s: LocalSkill, light = false) {
  if (light) throw Error("No light version");
  return {
    ...localLabel(s),
    license: s.license,
    ...(s.source ? { source: s.source } : {}),
    body: sanitize(
      localFile(s, "SKILL.md")
        .toString()
        .replace(/^\ufeff?---\r?\n[\s\S]*?\r?\n---\r?\n/, ""),
    ),
    files: s.files.map((f) => f.path),
    cache_path: s.dir,
  };
}

const stop = new Set(
  (
    "a an and are as at be by can do for from has have help how i if in into is it its me my " +
    "of on or our please should so task that the their them then this to up use used using " +
    "we when with you your add build create make new set setup get need want work working " +
    "project code app application file files skill guide best way some any all"
  ).split(" "),
);
const stem = (t: string) =>
  t.length > 4 ? t.replace(/(ies)$/, "y").replace(/(ing|es|ed|e|s)$/, "") : t;
const terms = (s: string) =>
  new Set(
    options
      .tokenize(s.replace(/[-_]/g, " "))
      .filter((t) => !stop.has(t) && t.length > 1)
      .map(stem),
  );
const NEGATED =
  /\b(?:without|not|no|don't|never|avoid)\s+(?:use\s+|using\s+)?([\p{L}\p{N}+#.-]+)/gu;

// Closeness in meaning from which a private skill is offered without shared
// words. Chosen on simulated libraries (benchmarks/private.ts).
const CLOSE = 0.4;
const PART = 0.1;
// In a few words, one shared word is telling, so less closeness is enough.
const CLOSE_SHORT = 0.32;
const SHORT = 8;

export function rankLocal(
  task: string,
  skills: LocalSkill[],
  c: Context = {},
  words?: Lexicon,
) {
  const query = String(task ?? "")
    .slice(0, 2048)
    .toLowerCase();
  const negated = terms(
    [...query.matchAll(NEGATED)].map((m) => m[1]).join(" "),
  );
  const positive = query.replace(NEGATED, " ");
  const clauses = positive
    .split(/\s*(?:;|\.\s|\band then\b|\bthen\b|\band also\b|\band\b|,)\s*/)
    .filter(Boolean);
  const goals = [positive, ...(clauses.length > 1 ? clauses : [])].map(
    (text) => ({
      text: " " + [...terms(text)].join(" ") + " ",
      set: terms(text),
      vector: words?.embed(text),
    }),
  );
  const short = positive.split(/\s+/).filter(Boolean).length <= SHORT;
  const shortlist = skills
    .flatMap((s) => {
      if (
        c.blocked?.includes(s.id) ||
        (c.bash === false && s.hasScripts) ||
        (c.force && c.force !== s.id)
      )
        return [];
      const name = terms(s.name),
        body = terms([s.name, s.description, ...s.triggers].join(" "));
      if ([...negated].some((t) => name.has(t))) return [];
      let score = c.force ? 1 : 0;
      let matched: string[] = [];
      const vector = words?.describe(s.name, s.description);
      const meaning = vector
        ? Math.max(
            // One part of a longer request says less, so it must fit better.
            ...goals.map((g, i) => dot(g.vector!, vector) - (i ? PART : 0)),
          )
        : 0;
      for (const goal of goals) {
        const hits = [...goal.set].filter((t) => body.has(t));
        const named =
          name.size && goal.text.includes(" " + [...name].join(" ") + " ");
        const coverage = hits.length / Math.max(1, goal.set.size);
        const nameHits = hits.filter((t) => name.has(t)).length;
        const value =
          named && (name.size > 1 || goal.set.size <= 3)
            ? 0.97
            : hits.length >= 2 && (coverage >= 0.4 || hits.length >= 4)
              ? Math.min(0.95, 0.5 + coverage * 0.35 + nameHits * 0.08)
              : 0;
        if (value > score) {
          score = value;
          matched = hits;
        }
      }
      // Meaning decides, unless the request names the skill. Shared words alone
      // are the weaker reason.
      const shared = short && [...goals[0].set].some((t) => body.has(t));
      const close = score < 0.97 && meaning >= (shared ? CLOSE_SHORT : CLOSE);
      if (close) score = Math.min(0.95, 0.73 + (meaning - CLOSE));
      if (c.pinned?.includes(s.id) && score) score = Math.min(1, score + 0.1);
      return score >= 0.65
        ? [
            {
              s,
              score,
              close,
              why: matched.length
                ? "Private skill matches " +
                  matched.slice(0, 4).join(", ").slice(0, 48)
                : "Private skill close in meaning",
            },
          ]
        : [];
    })
    .map((x, _, all) =>
      !x.close && x.score < 0.97 && all.some((y) => y.close)
        ? { ...x, score: Math.min(x.score, 0.7) }
        : x,
    )
    .sort((a, b) => b.score - a.score || a.s.id.localeCompare(b.s.id))
    .slice(0, 3);
  // Only break competition between already eligible local guides. Keep the
  // original confidence for the public/local merge and preserve explicit picks.
  if (
    !words ||
    shortlist.length < 2 ||
    shortlist[0].score >= 0.97 ||
    shortlist.some(({ s }) => c.pinned?.includes(s.id))
  )
    return shortlist;
  const requested = new Set(tokens(positive).filter(informative));
  return shortlist
    .map((hit) => {
      const terms = new Set(tokens(hit.s.name + " " + hit.s.description));
      let matches = 0;
      for (const term of requested)
        if (term.length > 1 && terms.has(term)) matches++;
      return { hit, rank: hit.score + 0.05 * matches };
    })
    .sort((a, b) => b.rank - a.rank)
    .map(({ hit }) => hit);
}

type Reply = { results: Match[]; engine: string; tip?: string };
// Merge private hits into a public reply. Without a private hit the public
// reply is returned untouched.
export function withLocal<T extends Reply>(
  reply: T,
  task: string,
  c: Context,
  skills: LocalSkill[],
  words?: Lexicon,
): T {
  if (!skills.length || reply.tip?.startsWith("Conflicting")) return reply;
  const hits = rankLocal(task, skills, c, words ?? lexicon());
  if (!hits.length) return reply;
  const own = hits.map(({ s, score, why }) => ({
    ...localLabel(s),
    id: s.id,
    name: s.name,
    about: brief(s.description),
    why,
    confidence: +score.toFixed(3),
    order: 0,
    has_scripts: s.hasScripts,
    light: false,
  }));
  const names = new Set(own.map((x) => x.name));
  // A private skill replaces a public one of the same name. It leads only
  // when it is at least as confident; otherwise it takes the last slot.
  const rest = reply.results.filter((x) => !names.has(x.name));
  const top = rest[0]?.confidence ?? 0;
  const lead = own.filter((x) => x.confidence >= top - 0.05);
  const tail = own.filter((x) => !lead.includes(x));
  const results = [
    ...lead,
    ...rest.slice(
      0,
      Math.max(rest.length ? 1 : 0, 3 - lead.length - tail.length),
    ),
    ...tail,
  ]
    .slice(0, 3)
    .map((x, i) => ({ ...x, order: i + 1 }));
  const merged = { ...reply, results };
  delete merged.tip;
  return merged;
}
