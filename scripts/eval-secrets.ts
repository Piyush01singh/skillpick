// GitHub limits a secret to 48 KB. Records may be stored as plain JSONL or as
// base64 of the gzipped JSONL. Never print their contents.
import { gzipSync, gunzipSync } from "node:zlib";
import { writeFileSync } from "node:fs";
export const limit = 48 * 1024;
export const encodeSecret = (text: string) =>
  gzipSync(text, { level: 9 }).toString("base64");
export function decodeSecret(value: string) {
  const text = value.trim();
  if (!text.startsWith("H4sI")) return text + "\n";
  return gunzipSync(Buffer.from(text, "base64")).toString("utf8");
}

// In CI: write the two private files from the environment.
if (/[\\/]eval-secrets\.ts$/.test(process.argv[1] ?? ""))
  for (const [name, file] of [
    ["GOLDEN_JSONL", "benchmarks/golden.jsonl"],
    ["NEGATIVES_JSONL", "benchmarks/negatives.jsonl"],
  ]) {
    const value = process.env[name];
    if (value) writeFileSync(file, decodeSecret(value));
    else console.error(name + " is not set; keeping " + file);
  }
