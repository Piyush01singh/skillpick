import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { home, read } from "../../core/src/store";
import { file } from "../../core/src/schema";
import { downloadFile, progress } from "./download";
import { fetchPreviewModels } from "./preview-models-download";
import { addRuntime } from "./runtime";
import {
  activate,
  activeRoot,
  cachedFile,
  preview,
  release,
  semantic,
  verify,
} from "./update";

export function download(name: string) {
  return downloadFile(
    release + name,
    name,
    name === "manifest.json" ? 64 * 1024 ** 2 : 1024 ** 3,
  );
}

// Signed semantic search files of a stable release that are absent locally.
export function missingFiles(root: string) {
  const manifest = join(root, "manifest.json");
  if (!existsSync(manifest)) return [];
  return file
    .array()
    .parse(JSON.parse(read(manifest)).files)
    .filter((f) => semantic(f.path) && !cachedFile(root, f));
}

// light.zip is offline.zip without semantic search data. index.zip has that
// data except the models. Preview archives never contained models.
async function bundle(light: boolean) {
  let small = light && !preview;
  let withIndex = false;
  const prior = activeRoot();
  if (!light && !preview && prior) {
    // Skip the model download when every model in this release is cached.
    const list = file
      .array()
      .parse(
        JSON.parse(Buffer.from(await download("manifest.json")).toString())
          .files,
      )
      .filter((f) => semantic(f.path));
    const models = list.filter((f) => f.path.startsWith("models/"));
    small = models.length > 0 && models.every((f) => cachedFile(prior, f));
    withIndex = list.some((f) => !cachedFile(prior, f));
  }
  if (small)
    try {
      const names = withIndex ? ["light.zip", "index.zip"] : ["light.zip"];
      const parts: Uint8Array[] = [];
      for (const name of names) parts.push(await download(name));
      return parts;
    } catch (error) {
      if (!/HTTP 404$/.test((error as Error).message)) throw error;
      console.error(
        "This release has no light bundle. Downloading the full bundle.",
      );
    }
  return [await download("offline.zip")];
}

export async function onlineCatalog(light = false) {
  const parts = await bundle(light);
  progress("Verifying catalog before activation…");
  const id = activate(parts, undefined, verify, { light });
  if (light) return id;
  if (preview) {
    const root = activeRoot();
    if (root) await fetchPreviewModels(root);
  }
  await addRuntime();
  return id;
}

export async function offlineCatalog(path: string, light = false) {
  const id = activate(readFileSync(path), home, verify, { light });
  if (!light) await addRuntime(path);
  return id;
}

// Models only improve ranking, so a failed download leaves keyword search.
export async function addModels(root: string) {
  if (preview) await fetchPreviewModels(root);
  else if (missingFiles(root).length)
    try {
      await onlineCatalog(false);
      return;
    } catch (error) {
      console.error(
        "Could not add the verified models. Keyword search is available. Run skillpick update to retry. (" +
          (error as Error).message +
          ")",
      );
      return;
    }
  await addRuntime();
}
