// Writes runtime-<platform>.zip for each native target in dist/ort. The npm
// package pins the digests in dist/ort/files.json and ships none of the files.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gunzipSync } from "node:zlib";
import { zipSync } from "fflate";

const out = process.argv[2] ?? ".";
const only = process.argv[3];
mkdirSync(out, { recursive: true });
const targets = JSON.parse(readFileSync("dist/ort/files.json", "utf8"));
for (const [target, files] of Object.entries(targets)) {
  if (only && target !== only) continue;
  const entries = {};
  for (const { file, bytes, hash } of files) {
    const data = gunzipSync(readFileSync(`dist/ort/${target}/${file}.gz`));
    if (
      data.length !== bytes ||
      createHash("sha256").update(data).digest("hex") !== hash
    )
      throw Error("Unexpected contents of " + file);
    entries[file] = data;
  }
  const path = join(out, `runtime-${target}.zip`);
  const zip = zipSync(entries, { level: 9, mtime: new Date(2026, 0, 1) });
  writeFileSync(path, zip);
  console.log(path, zip.length);
}
