// Curated public collections. Manifests pin every file by commit and digest,
// so an install is reproducible and never contains private skills.
import {
  accessSync,
  constants,
  existsSync,
  lstatSync,
  readdirSync,
  readFileSync,
  rmSync,
  rmdirSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { homedir } from "node:os";
import { z } from "zod";
import { atomic, dist, home, read } from "../../core/src/store";
import { sha } from "../../core/src/router";
import { agent, file, id, type Agent } from "../../core/src/schema";
import { safeRelative, within } from "../../core/src/local";
import { adapter, transaction } from "./adapters";

export const collectionNames = [
  "saas",
  "frontend",
  "production-readiness",
  "mobile",
  "code-quality",
] as const;
export const manifest = z.object({
  name: z.enum(collectionNames),
  title: z.string(),
  description: z.string(),
  compatibility: z.array(agent),
  skills: z
    .array(
      z.object({
        id: id.refine((x) => !x.startsWith("local/"), "Private skill"),
        reason: z.string().min(1),
        name: z
          .string()
          .regex(/^[\p{Ll}\p{Lo}\p{N}]+(-[\p{Ll}\p{Lo}\p{N}]+)*$/u),
        tier: z.string(),
        license: z.string(),
        attribution: z.string(),
        repo: z.string().regex(/^[-\w]+\/[\w.-]+$/),
        path: z.string(),
        commit: z.string().regex(/^[a-f0-9]{40}$/),
        url: z.string().url(),
        has_scripts: z.boolean(),
        files: z.array(file).min(1),
      }),
    )
    .min(1),
});
export type Collection = z.infer<typeof manifest>;
export const collectionsDir = () => join(dist, "../collections");

export function collection(name: string, dir = collectionsDir()) {
  if (!(collectionNames as readonly string[]).includes(name))
    throw Error("Unknown collection. Use: " + collectionNames.join(", "));
  return manifest.parse(JSON.parse(read(join(dir, name + ".json"))));
}
export const listCollections = (dir = collectionsDir()) =>
  collectionNames.map((name) => collection(name, dir));

type Entry = {
  agent: Agent;
  collection: string;
  files: Record<string, string>;
};
type Ledger = Record<string, Entry>;
const ledgerPath = (state: string) => join(state, "collections.json");
const loadLedger = (state: string): Ledger =>
  existsSync(ledgerPath(state)) ? JSON.parse(read(ledgerPath(state))) : {};
const digest = (path: string) =>
  existsSync(path) ? sha(readFileSync(path)) : undefined;

// Refuse to write or delete through links below the chosen base.
function assertPlain(path: string, base: string) {
  if (!within(base, path)) throw Error("Unexpected agent path");
  for (let p = path; p !== base && p !== dirname(p); p = dirname(p))
    if (existsSync(p) && lstatSync(p).isSymbolicLink())
      throw Error("Refusing linked destination: " + p);
}

async function download(
  skill: Collection["skills"][number],
  f: Collection["skills"][number]["files"][number],
  request: typeof fetch,
) {
  const rel = [
    ...(skill.path === "." ? [] : skill.path.split("/")),
    ...(f.upstream_path ?? f.path).split("/"),
  ];
  if (!safeRelative(rel.join("/"))) throw Error("Invalid upstream path");
  const path = rel.map(encodeURIComponent).join("/");
  // The API is a second route to the same pinned bytes; both are verified.
  const urls = [
    "https://raw.githubusercontent.com/" +
      skill.repo +
      "/" +
      skill.commit +
      "/" +
      path,
    "https://api.github.com/repos/" +
      skill.repo +
      "/contents/" +
      path +
      "?ref=" +
      skill.commit,
  ];
  let failure = "";
  for (const url of urls) {
    try {
      const response = await request(url, {
        headers: {
          "user-agent": "skillpick",
          accept: "application/vnd.github.raw",
        },
        credentials: "omit",
        signal: AbortSignal.timeout(30000),
      });
      if (!response.ok) throw Error("status " + response.status);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length !== f.bytes || sha(bytes) !== f.sha256)
        throw Error("digest mismatch");
      return bytes;
    } catch (error) {
      failure = (error as Error).message;
    }
  }
  throw Error(
    "Could not fetch " + skill.id + "/" + f.path + " (" + failure + ")",
  );
}

export type CollectionOptions = {
  base?: string;
  state?: string;
  project?: string;
  dry?: boolean;
  catalog?: string; // installed catalog root, used offline when it matches
  dir?: string;
  fetch?: typeof fetch;
};

async function content(c: Collection, o: CollectionOptions) {
  const out = new Map<string, Map<string, Buffer>>();
  for (const skill of c.skills) {
    const files = new Map<string, Buffer>();
    for (const f of skill.files) {
      if (!safeRelative(f.path)) throw Error("Invalid path");
      const local =
        o.catalog &&
        join(o.catalog, "skills", ...skill.id.split("/"), ...f.path.split("/"));
      let bytes =
        local && existsSync(local) && lstatSync(local).isFile()
          ? readFileSync(local)
          : undefined;
      if (!bytes || sha(bytes) !== f.sha256)
        bytes = await download(skill, f, o.fetch ?? fetch);
      files.set(f.path, bytes);
    }
    files.set(
      ".skillpick-source.json",
      Buffer.from(
        JSON.stringify(
          {
            id: skill.id,
            license: skill.license,
            attribution: skill.attribution,
            source: skill.url,
            commit: skill.commit,
          },
          null,
          2,
        ) + "\n",
      ),
    );
    out.set(skill.name, files);
  }
  return out;
}

// Install or update. Files the user edited, or that Skillpick did not write,
// are left alone and reported.
export async function addCollection(
  name: string,
  ids: Agent[],
  o: CollectionOptions = {},
) {
  if (!ids.length) throw Error("Choose at least one assistant with --agent");
  const c = collection(name, o.dir),
    base = resolve(o.project ?? o.base ?? homedir()),
    state = o.state ?? home;
  const desired = await content(c, o); // verify everything before writing
  const run = () => {
    const ledger = loadLedger(state),
      written: string[] = [],
      preserved: string[] = [];
    const installed = existsSync(join(state, "installed.json"))
      ? read(join(state, "installed.json"))
      : "{}";
    const core = new Set<string>(
      Object.values<{ path: string }[]>(JSON.parse(installed))
        .flat()
        .map((f) => f.path),
    );
    for (const agentId of [...new Set(ids)]) {
      const skills = adapter(agentId, o.base ?? homedir()).skillsDir(
        o.project && resolve(o.project),
      );
      const key = agentId + "|" + name + "|" + skills;
      const prior = ledger[key]?.files ?? {};
      const others = Object.entries(ledger)
        .filter(([k]) => k !== key)
        .map(([, e]) => e.files);
      const next: Record<string, string> = {};
      const writes: [string, Buffer][] = [];
      for (const [skill, files] of desired) {
        const dir = join(skills, skill);
        assertPlain(skills, base);
        // Skills CLI links skill folders; never write through one.
        if (lstatSync(dir, { throwIfNoEntry: false })?.isSymbolicLink()) {
          preserved.push(dir + " (linked by another installer)");
          continue;
        }
        const main = join(dir, "SKILL.md");
        const tracked = (p: string) =>
          prior[p] !== undefined || others.some((f) => f[p] !== undefined);
        if (core.has(main)) {
          preserved.push(dir + " (installed by skillpick setup)");
          continue;
        }
        if (
          existsSync(main) &&
          !tracked(main) &&
          digest(main) !== sha(files.get("SKILL.md")!)
        ) {
          preserved.push(dir + " (another skill with this name)");
          continue;
        }
        for (const [rel, bytes] of files) {
          const path = join(dir, ...rel.split("/"));
          assertPlain(path, base);
          const current = digest(path),
            wanted = sha(bytes),
            known = prior[path] ?? others.map((f) => f[path]).find(Boolean);
          if (current === wanted) {
            // Only claim identical files this tool wrote before.
            if (known !== undefined) next[path] = wanted;
            continue;
          }
          if (current !== undefined && current !== known) {
            preserved.push(path + " (edited)");
            if (known !== undefined) next[path] = known;
            continue;
          }
          written.push(path);
          next[path] = wanted;
          writes.push([path, bytes]);
        }
      }
      // Record ownership before writing, so an interrupted add can be removed.
      // Removal only deletes files that still match a recorded digest.
      if (!o.dry && writes.length) {
        ledger[key] = {
          agent: agentId,
          collection: name,
          files: { ...prior, ...next },
        };
        atomic(ledgerPath(state), JSON.stringify(ledger));
        for (const [path, bytes] of writes) atomic(path, bytes);
      }
      // Files dropped by a newer manifest.
      for (const [path, hash] of Object.entries(prior))
        if (
          !(path in next) &&
          !others.some((f) => f[path]) &&
          digest(path) === hash
        ) {
          assertPlain(path, base);
          written.push(path);
          if (!o.dry) rmSync(path);
        }
      ledger[key] = { agent: agentId, collection: name, files: next };
    }
    if (!o.dry) atomic(ledgerPath(state), JSON.stringify(ledger));
    return {
      collection: name,
      skills: c.skills.map((s) => s.name),
      written,
      preserved,
      ...(c.skills.some((s) => s.has_scripts)
        ? { warning: "Includes scripts. Review them before running." }
        : {}),
    };
  };
  return o.dry ? run() : transaction(state, run);
}

export function removeCollection(
  name: string,
  ids: Agent[],
  o: CollectionOptions = {},
) {
  if (!ids.length) throw Error("Choose at least one assistant with --agent");
  collection(name, o.dir);
  const base = resolve(o.project ?? o.base ?? homedir()),
    state = o.state ?? home;
  const run = () => {
    const ledger = loadLedger(state),
      removed: string[] = [],
      preserved: string[] = [];
    for (const agentId of [...new Set(ids)]) {
      const skills = adapter(agentId, o.base ?? homedir()).skillsDir(
        o.project && resolve(o.project),
      );
      const key = agentId + "|" + name + "|" + skills;
      const entry = ledger[key];
      if (!entry) continue;
      delete ledger[key];
      for (const [path, hash] of Object.entries(entry.files)) {
        // Shared with another collection or assistant.
        if (Object.values(ledger).some((e) => e.files[path])) continue;
        if (!existsSync(path)) continue;
        assertPlain(path, base);
        if (digest(path) !== hash) {
          preserved.push(path + " (edited)");
          continue;
        }
        accessSync(path, constants.W_OK);
        removed.push(path);
        if (o.dry) continue;
        rmSync(path);
        for (
          let dir = dirname(path);
          dir !== skills && within(skills, dir) && !readdirSync(dir).length;
          dir = dirname(dir)
        )
          rmdirSync(dir);
      }
    }
    if (!o.dry) atomic(ledgerPath(state), JSON.stringify(ledger));
    return { collection: name, removed, preserved };
  };
  return o.dry ? run() : transaction(state, run);
}
