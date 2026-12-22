// Refresh the Sigstore trust root pinned in the CLI. The download is checked
// against the TUF metadata chain. Run before cutting a release, review the diff
// and commit it: node scripts/refresh-trusted-root.mjs
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = mkdtempSync(join(tmpdir(), "skillpick-tuf-"));
try {
  execFileSync(
    "npm",
    [
      "install",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      "--prefix",
      ".",
      "@sigstore/tuf@3",
    ],
    { cwd: root, stdio: "inherit", shell: process.platform === "win32" },
  );
  const load = createRequire(join(root, "noop.js"));
  const { getTrustedRoot } = load("@sigstore/tuf");
  const { TrustedRoot } = load("@sigstore/protobuf-specs");
  const trusted = await getTrustedRoot({
    cachePath: join(root, "cache"),
    forceInit: true,
  });
  const file = resolve("packages/cli/src/sigstore-trusted-root.json");
  writeFileSync(
    file,
    JSON.stringify(TrustedRoot.toJSON(trusted), null, 2) + "\n",
  );
  console.log("Updated " + file);
} finally {
  rmSync(root, { recursive: true, force: true });
}
