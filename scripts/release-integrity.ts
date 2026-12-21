// Compare the tested tarball with what the npm registry holds, so a rerun after
// a partial failure never publishes twice or accepts different bytes.
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

export const integrity = (bytes: Uint8Array) =>
  "sha512-" + createHash("sha512").update(bytes).digest("base64");

export function registryState(published: string, local: string) {
  if (!published) return "absent" as const;
  if (published !== local)
    throw Error(
      "The registry holds different bytes for this version. Do not publish. Expected " +
        local +
        ", found " +
        published,
    );
  return "match" as const;
}

export function published(spec: string, run = npmView) {
  try {
    // A missing version of an existing package prints nothing.
    return run(spec).trim();
  } catch (e: any) {
    if (/\bE404\b/.test(String(e.stderr) + String(e.stdout))) return "";
    throw Error("Could not read the npm registry for " + spec);
  }
}
function npmView(spec: string) {
  return execFileSync("npm", ["view", spec, "dist.integrity"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    shell: process.platform === "win32",
  });
}

if (/[\\/]release-integrity\.ts$/.test(process.argv[1] ?? "")) {
  const [spec, tarball] = process.argv.slice(2);
  if (!/^@?[\w./-]+@\d+\.\d+\.\d+$/.test(spec ?? "") || !tarball)
    throw Error("Usage: release-integrity.ts name@version tarball.tgz");
  console.log(
    registryState(published(spec), integrity(readFileSync(tarball))),
  );
}
