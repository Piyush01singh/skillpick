import { existsSync } from "node:fs";
import { join } from "node:path";
import { read } from "../../core/src/store";
import { file } from "../../core/src/schema";
import { downloadFile, progress } from "./download";
import { fetchPreviewModels } from "./preview-models-download";
import {
  activate,
  activeRoot,
  cachedModel,
  preview,
  release,
  verify,
} from "./update";

export function download(name: string) {
  return downloadFile(
    release + name,
    name,
    name === "manifest.json" ? 64 * 1024 ** 2 : 1024 ** 3,
  );
}

// Signed model files of a stable release that are absent locally.
export function missingModels(root: string) {
  const manifest = join(root, "manifest.json");
  if (!existsSync(manifest)) return [];
  return file
    .array()
    .parse(JSON.parse(read(manifest)).files)
    .filter((f) => f.path.startsWith("models/") && !cachedModel(root, f));
}

// light.zip is offline.zip without models/. Preview archives never had them.
async function bundle(light: boolean) {
  let small = light && !preview;
  const prior = activeRoot();
  if (!light && !preview && prior) {
    // Skip the model download when every file in this release is cached.
    const list = file
      .array()
      .parse(
        JSON.parse(Buffer.from(await download("manifest.json")).toString())
          .files,
      )
      .filter((f) => f.path.startsWith("models/"));
    small = list.length > 0 && list.every((f) => cachedModel(prior, f));
  }
  if (small)
    try {
      return await download("light.zip");
    } catch (error) {
      if (!/HTTP 404$/.test((error as Error).message)) throw error;
      console.error(
        "This release has no light bundle. Downloading the full bundle.",
      );
    }
  return download("offline.zip");
}

export async function onlineCatalog(light = false) {
  const bytes = await bundle(light);
  progress("Verifying catalog before activation…");
  const id = activate(bytes, undefined, verify, { light });
  if (preview && !light) {
    const root = activeRoot();
    if (root) await fetchPreviewModels(root);
  }
  return id;
}

// Models only improve ranking, so a failed download leaves keyword search.
export async function addModels(root: string) {
  if (preview) return fetchPreviewModels(root);
  if (!missingModels(root).length) return;
  try {
    await onlineCatalog(false);
  } catch (error) {
    console.error(
      "Could not add the verified models. Keyword search is available. Run skillpick update to retry. (" +
        (error as Error).message +
        ")",
    );
  }
}
