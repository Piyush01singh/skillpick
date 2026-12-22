import { execFileSync } from "node:child_process";
import { join, resolve } from "node:path";
import { readFileSync } from "node:fs";
import { releasePlan } from "./release-plan";
import models from "../packages/cli/src/preview-models.json";
import { zipSync } from "fflate";
import { Store, atomic, guarded, read } from "../packages/core/src/store";
import { sha } from "../packages/core/src/router";
import { file } from "../packages/core/src/schema";
import { semantic } from "../packages/cli/src/update";
const root = resolve("catalog/build"),
  pkg = JSON.parse(read("package.json"));
const mode = process.argv[2];
const preview = pkg.version.includes("-preview.");
if (mode === "plan") {
  const plan = releasePlan(
    process.env.GITHUB_REF_NAME ?? "",
    pkg,
    JSON.parse(read("server.json")),
  );
  console.log("version=" + plan.version);
  console.log("checksum=" + plan.checksum);
  process.exit(0);
}
if (!["check", "stable-input", "prepare", "bundle"].includes(mode))
  throw Error("Use plan, check, stable-input, prepare or bundle");
if (preview && mode !== "check")
  throw Error("Only stable versions can be prepared for release");
const manifest = JSON.parse(read(join(root, "manifest.json")));
if (
  (manifest.version !== pkg.version &&
    // A preview checkout may verify the operator's stable catalog.
    !(preview && manifest.version === "1.0.0" && mode === "check")) ||
  manifest.schema !== 1 ||
  (process.env.GITHUB_REF_NAME?.startsWith("v") &&
    process.env.GITHUB_REF_NAME !== "v" + pkg.version)
)
  throw Error("Version mismatch");
const files: Record<string, Uint8Array> = Object.create(null);
for (const f of file.array().parse(manifest.files)) {
  const b = readFileSync(guarded(root, f.path));
  if (sha(b) !== f.sha256 || b.length !== f.bytes || files[f.path])
    throw Error("Invalid release manifest");
  files[f.path] = b;
}
const db = new Store(root);
if (
  db.data.skills.length !== 1200 ||
  db.data.tools.length !== 80 ||
  db.data.core.length !== 8
)
  throw Error("Catalog incomplete");
for (const s of db.data.skills)
  for (const f of s.files) {
    if (s.tier === "excluded") throw Error("Excluded skill in release");
    const p = "skills/" + s.id + "/" + f.path;
    if (s.tier === "link-only" || s.link_only) {
      if (files[p]) throw Error("Linked file in release");
      continue;
    }
    if (!files[p] || sha(Buffer.from(files[p])) !== f.sha256)
      throw Error("Invalid mirror");
  }

if (mode !== "bundle") {
  if (
    new Set(db.data.core).size !== 8 ||
    db.data.core.some((id) => db.skill(id).tier !== "standard")
  )
    throw Error("Core skills must be distinct standard entries");
  for (const path of [
    "catalog.json",
    "bm25.json",
    "chunks.json",
    "vectors.f32",
  ])
    if (!files[path]) throw Error("Missing index " + path);
}
const commit = () =>
  execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
if (mode === "check")
  console.log({
    filesVerified: Object.keys(files).length,
    skills: db.data.skills.length,
    tools: db.data.tools.length,
    core: db.data.core.length,
    signature: "Not checked. This command verifies local integrity only.",
  });
else if (mode === "stable-input") {
  const out = process.argv[3] ?? "catalog-input.zip";
  // The stable client only fetches models its signed manifest lists, so a
  // release without them could never enable hybrid search.
  const entries = manifest.files;
  const input: Record<string, Uint8Array> = Object.create(null);
  for (const f of entries) input[f.path] = files[f.path];
  // Redistributing the weights requires naming them and their licenses.
  const notice = entries.find((f: { path: string }) => f.path === "NOTICE");
  const attribution = "\n\n" + read("scripts/model-notice.txt");
  let listed = entries;
  if (
    notice &&
    entries.some((f: { path: string }) => f.path.startsWith("models/")) &&
    !Buffer.from(files.NOTICE).toString().includes(attribution.trim())
  ) {
    input.NOTICE = Buffer.from(
      Buffer.from(files.NOTICE).toString().trimEnd() + attribution,
    );
    listed = entries.map((f: { path: string }) =>
      f.path === "NOTICE"
        ? {
            ...f,
            sha256: sha(Buffer.from(input.NOTICE)),
            bytes: input.NOTICE.length,
          }
        : f,
    );
  }
  input["manifest.json"] = Buffer.from(
    JSON.stringify({ version: pkg.version, schema: 1, files: listed }),
  );
  const bytes = Buffer.from(zipSync(input, { mtime: new Date(2026, 0, 1) }));
  atomic(out, bytes);
  console.log({ file: out, entries: entries.length, sha256: sha(bytes) });
} else if (mode === "prepare") {
  const git = commit();
  atomic(
    join(root, "manifest.json"),
    JSON.stringify({ ...manifest, commit: git }),
  );
  atomic("dist/revision", git);
} else {
  if (manifest.commit !== commit()) throw Error("Revision mismatch");
  const listed = new Set(manifest.files.map((f: { path: string }) => f.path));
  if (models.some((m) => !listed.has(m.path)))
    throw Error("The catalog manifest must list every pinned model file");
  for (const path of ["manifest.json", "manifest.sig"])
    files[path] = readFileSync(guarded(root, path));
  atomic("offline.zip", Buffer.from(zipSync(files)));
  // The same signed manifest without semantic search data, for --light and try.
  atomic(
    "light.zip",
    Buffer.from(
      zipSync(
        Object.fromEntries(Object.entries(files).filter(([p]) => !semantic(p))),
      ),
    ),
  );
  atomic(
    "index.zip",
    Buffer.from(
      zipSync(
        Object.fromEntries(
          Object.entries(files).filter(
            ([p]) => !p.startsWith("models/") && !p.startsWith("skills/"),
          ),
        ),
      ),
    ),
  );
}
