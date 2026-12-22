// Explicit import of a public GitHub repository at one pinned commit. Files
// are written as data; nothing downloaded here is ever executed.
import { rmSync } from "node:fs";
import { join } from "node:path";
import { unzipSync } from "fflate";
import { atomic, home } from "../../core/src/store";
import { sha } from "../../core/src/router";
import { agents } from "../../core/src/schema";
import {
  describe,
  detectLicense,
  loadRegistry,
  safeRelative,
  saveRegistry,
  type LocalSkill,
} from "../../core/src/local";
import { bundledModules } from "../../core/src/screen";

const MAX_ARCHIVE = 100 * 1024 ** 2;
export function parseSource(input: string, ref?: string) {
  const m = input
    .replace(/^https:\/\/github\.com\//, "")
    .replace(/\.git$|\/$/g, "")
    .match(/^([A-Za-z0-9][\w-]*)\/([\w.-]+?)(?:[@#]([\w./-]+))?$/);
  if (!m || m[2] === "." || m[2] === "..")
    throw Error("Use owner/repository or a github.com repository URL");
  return { repo: m[1] + "/" + m[2], ref: ref ?? m[3] };
}

async function get(
  url: string,
  limit: number,
  request: typeof fetch,
  accept?: string,
) {
  const response = await request(url, {
    headers: { "user-agent": "skillpick", ...(accept ? { accept } : {}) },
    redirect: "follow",
    credentials: "omit",
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok || !response.body)
    throw Error("GitHub request failed (" + response.status + "): " + url);
  const chunks: Uint8Array[] = [];
  let total = 0;
  for await (const chunk of response.body) {
    total += chunk.length;
    if (total > limit) throw Error("Download exceeds size limit");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function fetchImport(
  input: string,
  o: { ref?: string; skills?: string[]; fetch?: typeof fetch } = {},
) {
  const { repo, ref } = parseSource(input, o.ref),
    request = o.fetch ?? fetch;
  const commit = (
    await get(
      "https://api.github.com/repos/" +
        repo +
        "/commits/" +
        encodeURIComponent(ref ?? "HEAD"),
      200,
      request,
      "application/vnd.github.sha",
    )
  )
    .toString()
    .trim();
  if (!/^[a-f0-9]{40}$/.test(commit)) throw Error("Could not pin a revision");
  const zip = await get(
    "https://codeload.github.com/" + repo + "/zip/" + commit,
    MAX_ARCHIVE,
    request,
  );
  // First pass reads names only, so unrelated files are never inflated.
  const names: string[] = [];
  unzipSync(zip, {
    filter: (f) => (names.push(f.name), false),
  });
  const strip = (name: string) => name.slice(name.indexOf("/") + 1);
  const dirs = names
    .map(strip)
    .filter(
      (p) =>
        /(^|\/)SKILL\.md$/.test(p) &&
        !/(^|\/)(node_modules|\.git)\//.test(p) &&
        safeRelative(p),
    )
    .map((p) => p.slice(0, -"SKILL.md".length));
  // The shallowest folder owns its subtree.
  const roots = dirs.filter(
    (d) => !dirs.some((x) => x !== d && d.startsWith(x) && x !== ""),
  );
  const rootLicense = /^(LICENSE|COPYING)(\.\w+)?$/i;
  const owner = (p: string) => roots.find((d) => p.startsWith(d));
  let total = 0;
  const oversized = new Set<string>();
  const data = unzipSync(zip, {
    filter: (f) => {
      const p = strip(f.name);
      if (!p || p.endsWith("/")) return false;
      const root = owner(p);
      if (root === undefined && !rootLicense.test(p)) return false;
      total += f.originalSize;
      if (total > MAX_ARCHIVE) throw Error("Archive contents exceed limits");
      if (f.originalSize <= 10485760) return true;
      // Report the skill instead of importing it without this file.
      if (root !== undefined) oversized.add(root);
      return false;
    },
  });
  const entries = Object.entries(data).map(
    ([name, bytes]) => [strip(name), Buffer.from(bytes)] as const,
  );
  const license = detectLicense(
    entries
      .filter(([p]) => rootLicense.test(p))
      .map(([, b]) => b.toString())
      .join("\n"),
  );
  const found = roots.map((dir) => {
    const files = new Map<string, Buffer>();
    let size = 0;
    for (const [p, bytes] of entries) {
      if (owner(p) !== dir) continue;
      const rel = p.slice(dir.length);
      if (!safeRelative(rel) || /(^|\/)(node_modules|\.git)\//.test(rel))
        continue;
      size += bytes.length;
      files.set(rel, bytes);
    }
    return {
      dir: dir.replace(/\/$/, ""),
      files,
      size,
      oversized: oversized.has(dir),
      // Never imported, but worth saying: it can hide code from a reader.
      modules: names
        .map(strip)
        .some(
          (p) =>
            owner(p) === dir &&
            /(^|\/)node_modules\//.test(p.slice(dir.length)),
        ),
    };
  });
  return { repo, commit, ref, license, found };
}

export type ImportPlan = Awaited<ReturnType<typeof planImport>>;
export async function planImport(
  input: string,
  o: {
    ref?: string;
    skills?: string[];
    fetch?: typeof fetch;
    state?: string;
    allowUnknownLicense?: boolean;
    all?: boolean;
  } = {},
) {
  const state = o.state ?? home;
  const source = await fetchImport(input, o);
  const registry = loadRegistry(state);
  const items: (LocalSkill & { data: Map<string, Buffer>; change: string })[] =
    [];
  const skipped: { path: string; reason: string }[] = [];
  const taken = new Set(
    registry.imports
      .filter((s) => s.source?.repo !== source.repo)
      .map((s) => s.id),
  );
  const base = join(state, "imports", ...source.repo.split("/"));
  // Importing a repository again updates what was chosen before. Anything new
  // is only listed, so an update never adds skills nobody asked for.
  const mine = registry.imports.filter((s) => s.source?.repo === source.repo);
  const updating = !!mine.length && !o.all && !o.skills?.length;
  const available: string[] = [];
  for (const skill of source.found) {
    const path = skill.dir || ".";
    if (skill.oversized || skill.files.size > 200 || skill.size > 10485760) {
      skipped.push({ path, reason: "exceeds size limits" });
      continue;
    }
    if (!skill.files.has("SKILL.md")) continue;
    // Validate through the same reader used for discovery.
    const staging = join(state, "imports", ".staging");
    rmSync(staging, { recursive: true, force: true });
    try {
      for (const [rel, bytes] of skill.files) atomic(join(staging, rel), bytes);
      const fallback = skill.dir.split("/").pop() || source.repo.split("/")[1];
      const meta = describe(staging, fallback);
      if (
        o.skills?.length &&
        !o.skills.includes(meta.name) &&
        !o.skills.includes(path)
      )
        continue;
      if (updating && !mine.some((s) => s.name === meta.name)) {
        available.push(meta.name);
        continue;
      }
      const license =
        meta.license !== "unknown"
          ? meta.license
          : (source.license ?? "unknown");
      if (license === "unknown" && !o.allowUnknownLicense) {
        skipped.push({
          path,
          reason: "no recognized license (--allow-unknown-license to override)",
        });
        continue;
      }
      let id = "local/import/" + meta.name;
      if (taken.has(id)) id += "-" + source.repo.split("/")[0].toLowerCase();
      if (taken.has(id)) {
        skipped.push({ path, reason: "name conflicts with " + id });
        continue;
      }
      taken.add(id);
      const prior = registry.imports.find((s) => s.id === id);
      const flags = [
        ...(meta.flags ?? []),
        ...(skill.modules ? [bundledModules] : []),
      ];
      items.push({
        ...meta,
        ...(flags.length ? { flags } : {}),
        license,
        id,
        scope: "import",
        agents: [...agents],
        dir: join(base, id.split("/")[2]),
        source: {
          repo: source.repo,
          commit: source.commit,
          ref: source.ref,
          url:
            "https://github.com/" +
            source.repo +
            "/tree/" +
            source.commit +
            (skill.dir ? "/" + skill.dir : ""),
        },
        data: skill.files,
        change: !prior
          ? "new"
          : JSON.stringify(prior.files) === JSON.stringify(meta.files)
            ? "unchanged"
            : "changed",
      });
    } catch (error) {
      skipped.push({ path, reason: (error as Error).message });
    } finally {
      rmSync(staging, { recursive: true, force: true });
    }
  }
  if (updating)
    for (const s of mine)
      if (!items.some((x) => x.id === s.id))
        skipped.push({
          path: s.name,
          reason: "not updated; the earlier copy is kept",
        });
  return {
    repo: source.repo,
    commit: source.commit,
    state,
    available,
    items,
    skipped,
    review: items.map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description.slice(0, 200),
      license: s.license,
      ...(s.flags ? { warnings: s.flags } : {}),
      files: s.files.length,
      scripts: s.files
        .filter((f) => /\.(sh|py|js|mjs|cjs|ps1|ts|rb|bat|cmd)$/i.test(f.path))
        .map((f) => f.path),
      change: s.change,
    })),
  };
}

export function applyImport(plan: ImportPlan) {
  const registry = loadRegistry(plan.state);
  for (const item of plan.items) {
    const { data, ...rest } = item;
    const skill: LocalSkill & { change?: string } = { ...rest };
    delete skill.change;
    rmSync(skill.dir, { recursive: true, force: true });
    for (const [rel, bytes] of data) {
      const expected = skill.files.find((f) => f.path === rel);
      if (expected && expected.sha256 === sha(bytes))
        atomic(join(skill.dir, rel), bytes);
    }
    registry.imports = registry.imports.filter((s) => s.id !== skill.id);
    registry.imports.push(skill);
  }
  saveRegistry(registry, plan.state);
  return plan.items.map((s) => s.id);
}

// Accepts an owner/repository, which removes everything imported from it, or
// the name or ID of one imported skill. Nothing is deleted unless all resolve.
export function removeImport(input: string | string[], state = home) {
  const registry = loadRegistry(state);
  const gone = new Set<LocalSkill>();
  for (const target of [input].flat()) {
    const single = target.startsWith("local/") || !target.includes("/");
    const repo = single ? undefined : parseSource(target).repo;
    const found = registry.imports.filter((s) =>
      single ? s.id === target || s.name === target : s.source?.repo === repo,
    );
    if (!found.length)
      throw Error(
        single
          ? "No imported skill named " +
              target +
              ". Skills found by scan stay in their own folders: delete them there, then run skillpick refresh."
          : "Nothing imported from " + repo,
      );
    if (single && found.length > 1)
      throw Error(
        "Several imports are named " +
          target +
          ". Use one of: " +
          found.map((s) => s.id).join(", "),
      );
    found.forEach((s) => gone.add(s));
  }
  registry.imports = registry.imports.filter((s) => !gone.has(s));
  saveRegistry(registry, state);
  for (const s of gone) rmSync(s.dir, { recursive: true, force: true });
  return [...gone].map((s) => s.id);
}
