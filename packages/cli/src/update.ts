import { version } from "../../../package.json";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  mkdirSync,
  mkdtempSync,
  existsSync,
  renameSync,
  rmSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { unzipSync } from "fflate";
import { z } from "zod";
import { file } from "../../core/src/schema";
import { home, atomic, guarded, Store, read, dist } from "../../core/src/store";
import { sha } from "../../core/src/router";
import { reusePreviewModels } from "./preview-models-download";
import { transaction } from "./adapters";
import { verifyReleaseSignature } from "./verify";
export const preview = version.includes("-preview.");
export const release =
  "https://github.com/Piyush01singh/skillpick/releases/download/v" +
  version +
  "/";
export function verifyPreviewPins(dir: string, pins: string) {
  const trusted = JSON.parse(read(pins));
  for (const name of ["manifest.sig", "manifest.json"]) {
    if (sha(readFileSync(join(dir, name))) !== trusted[name])
      throw Error("Signed catalog does not match the installed preview.");
  }
}
export function verify(dir: string) {
  // The preview tarball pins both files after the tag workflow verifies
  // their Sigstore identity. Every other build checks the signature itself.
  const pins = join(dist, "verified-preview.json");
  if (preview && existsSync(pins)) {
    verifyPreviewPins(dir, pins);
    return;
  }
  verifyReleaseSignature(
    readFileSync(join(dir, "manifest.json")),
    readFileSync(join(dir, "manifest.sig")),
    version,
  );
}
// Files that only semantic search reads. Keyword search works without them.
export const semantic = (path: string) =>
  path.startsWith("models/") ||
  path === "vectors.f32" ||
  path === "chunks.json";
// A file that is already on disk and still matches the signed manifest.
export function cachedFile(root: string, f: z.infer<typeof file>) {
  try {
    const data = readFileSync(guarded(root, f.path));
    if (data.length === f.bytes && sha(data) === f.sha256) return data;
  } catch {}
}
export function activeRoot(state = home) {
  const p = join(state, "current");
  const id = existsSync(p) ? read(p).trim() : "";
  if (/^[a-f0-9]{64}$/.test(id)) return join(state, "versions", id);
}
// `light` stores no semantic search data. Nothing else may be missing.
// Several bundles of one release can be combined; the manifest covers them all.
export function activate(
  bundles: Uint8Array | Uint8Array[],
  state = home,
  check = verify,
  { light = false } = {},
) {
  return transaction(state, () => {
    // Holding the lock, so leftovers belong to an interrupted run.
    for (const name of readdirSync(state))
      if (/^versions-.{6}$/.test(name))
        rmSync(join(state, name), { recursive: true, force: true });
    const temp = mkdtempSync(join(state, "versions-"));
    try {
      let size = 0;
      const files: Record<string, Uint8Array> = Object.create(null);
      for (const bytes of [bundles].flat())
        Object.assign(
          files,
          unzipSync(bytes, {
            filter: (f) => {
              if (light && semantic(f.name)) return false;
              size += f.originalSize;
              if (size > 1024 ** 3) throw Error("Bundle too large");
              return true;
            },
          }),
        );
      for (const name of ["manifest.json", "manifest.sig"])
        if (!files[name]) throw Error("Incomplete release bundle: " + name);
      for (const name of ["manifest.json", "manifest.sig"])
        atomic(join(temp, name), Buffer.from(files[name]));
      check(temp);
      const manifest = z
        .object({
          version: z.literal(version),
          schema: z.literal(1),
          commit: z
            .string()
            .regex(/^[a-f0-9]{40}$/)
            .optional(),
          files: z.array(file),
        })
        .parse(JSON.parse(read(join(temp, "manifest.json"))));
      const revision = join(dist, "revision");
      if (
        check === verify &&
        (!existsSync(revision) || read(revision).trim() !== manifest.commit)
      )
        throw Error(
          "Release revision mismatch. Install the corresponding npm package.",
        );
      const prior = activeRoot(state);
      for (const f of manifest.files) {
        const optional = semantic(f.path);
        let b = files[f.path] && Buffer.from(files[f.path]);
        if (!b && optional && prior) b = cachedFile(prior, f)!;
        if (!b && optional && light) continue;
        if (!b) throw Error("Incomplete release bundle: " + f.path);
        if (b.length !== f.bytes || sha(b) !== f.sha256)
          throw Error("Corrupt bundle");
        // Nothing reads the staging directory until it is renamed into place,
        // so thousands of skill files need no per-file temporary and rename.
        const path = join(temp, f.path);
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, b, { mode: 0o600 });
      }
      new Store(temp);
      const id = sha(read(join(temp, "manifest.json"))),
        p = join(state, "current");
      const target = join(state, "versions", id);
      if (!existsSync(target)) {
        mkdirSync(dirname(target), { recursive: true });
        // Only reuse assets pinned by this CLI, before switching the active pointer.
        if (preview && prior) reusePreviewModels(prior, temp);
        renameSync(temp, target);
      } else
        // A full download of the same release completes a light install.
        for (const f of manifest.files)
          if (semantic(f.path) && !cachedFile(target, f)) {
            const data = cachedFile(temp, f);
            if (data) atomic(join(target, f.path), data);
          }
      new Store(target);
      if (existsSync(p) && read(p) !== id)
        atomic(join(state, "previous"), read(p));
      atomic(p, id);
      const prev = join(state, "previous");
      const retained = new Set([id, existsSync(prev) ? read(prev) : ""]);
      for (const item of readdirSync(join(state, "versions"), {
        withFileTypes: true,
      })) {
        if (
          !item.isDirectory() ||
          !/^[a-f0-9]{64}$/.test(item.name) ||
          retained.has(item.name)
        )
          continue;
        const old = join(state, "versions", item.name);
        try {
          if (sha(read(join(old, "manifest.json"))) === item.name)
            rmSync(old, { recursive: true });
        } catch {
          console.error("Could not prune obsolete catalog");
        }
      }
      return id;
    } finally {
      rmSync(temp, { recursive: true, force: true });
    }
  });
}
export function rollback(state = home) {
  return transaction(state, () => {
    const p = join(state, "current"),
      old = join(state, "previous"),
      id = existsSync(old) ? read(old) : "";
    if (!/^[0-9a-f]{64}$/.test(id)) throw Error("No valid previous version");
    new Store(join(state, "versions", id));
    const was = read(p);
    atomic(p, id);
    atomic(old, was);
    return id;
  });
}
