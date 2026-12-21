import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { sha } from "../../core/src/router";
import { atomic, guarded } from "../../core/src/store";
import { downloadFile, progress } from "./download";
import models from "./preview-models.json";

function verifiedModel(root: string, pin: (typeof models)[number]) {
  if (!existsSync(join(root, pin.path))) return;
  const file = guarded(root, pin.path);
  if (statSync(file).size !== pin.bytes) return;
  const data = readFileSync(file);
  if (sha(data) === pin.sha256) return data;
}

export function reusePreviewModels(previous: string, next: string) {
  for (const pin of models) {
    const target = join(next, pin.path);
    if (existsSync(target)) continue;
    const data = verifiedModel(previous, pin);
    if (data) atomic(target, data);
  }
}

export async function fetchPreviewModels(root: string) {
  // Only download these eight build-time pins. Never use URLs from a catalog.
  try {
    for (const pin of models) {
      const { path, url, bytes, sha256 } = pin;
      const target = join(root, path);
      if (verifiedModel(root, pin)) continue;
      const buffer = await downloadFile(url, path, bytes);
      progress("Verifying " + path);
      if (buffer.length !== bytes || sha(buffer) !== sha256)
        throw Error("Invalid model");
      atomic(target, buffer);
    }
  } catch {
    console.error(
      "Could not finish verified model downloads. Keyword search is available. Run skillpick update to retry.",
    );
  }
}
