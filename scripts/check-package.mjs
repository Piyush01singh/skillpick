import { execFileSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  statSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";

const root = mkdtempSync(join(tmpdir(), "skillpick-pack-"));
const env = { ...process.env, HOME: root, USERPROFILE: root };
const npm = (args, cwd) =>
  execFileSync("npm", args, {
    cwd,
    encoding: "utf8",
    shell: process.platform === "win32",
  });
function bytes(path) {
  return readdirSync(path, { withFileTypes: true }).reduce((sum, f) => {
    const child = join(path, f.name);
    return (
      sum +
      (f.isDirectory() ? bytes(child) : f.isFile() ? statSync(child).size : 0)
    );
  }, 0);
}

try {
  // Keep the archive separate from the installation being measured.
  // --tarball tests the exact archive that will be signed and published.
  const at = process.argv.indexOf("--tarball");
  let archive;
  if (at > -1) {
    assert.ok(process.argv[at + 1], "--tarball needs a path");
    copyFileSync(resolve(process.argv[at + 1]), join(root, "candidate.tgz"));
    archive = "candidate.tgz";
  } else {
    const [pkg] = JSON.parse(
      npm(
        [
          "pack",
          "--json",
          "--pack-destination",
          process.platform === "win32" ? '"' + root + '"' : root,
        ],
        process.cwd(),
      ),
    );
    assert.match(pkg.filename, /^[a-zA-Z0-9._-]+\.tgz$/);
    archive = pkg.filename;
  }
  npm(
    ["install", "--ignore-scripts", "--no-fund", "--no-audit", "./" + archive],
    root,
  );
  const packed = statSync(join(root, archive)).size / 1048576;
  assert.ok(packed < 10, "npm package exceeds 10 MiB: " + packed.toFixed(1));
  npm(["audit", "--omit=dev", "--audit-level=high"], root);
  const modules = join(root, "node_modules");
  const dist = join(modules, "@piyush01singh/skillpick/dist");
  const node = (args, cwd) =>
    execFileSync(process.execPath, args, { cwd, env, encoding: "utf8" });
  assert.equal(
    node(["cli.js", "--version"], dist).trim(),
    JSON.parse(readFileSync("package.json")).version,
  );
  const target = process.platform + "-" + process.arch;
  assert.ok(!existsSync(join(dist, "ort", target)), "Native files in package");
  // Install the native runtime from its release bundle, as an update would.
  execFileSync(process.execPath, ["scripts/runtime-bundles.mjs", root, target]);
  const runtimeBundle = join(root, `runtime-${target}.zip`);
  assert.deepEqual(
    JSON.parse(node(["cli.js", "runtime", runtimeBundle, "--json"], dist)),
    { runtime: "native" },
  );
  node(
    [
      "--input-type=module",
      "-e",
      "await import('./cpu.mjs');await import('./wasm.mjs')",
    ],
    dist,
  );
  const installed = bytes(modules);
  const runtime = bytes(join(root, ".skillpick", "runtime"));
  console.log({
    packageMiB: packed,
    runtimeDownloadMiB: statSync(runtimeBundle).size / 1048576,
    installedMiB: installed / 1048576,
    expandedMiB: runtime / 1048576,
    totalMiB: (installed + runtime) / 1048576,
  });
  assert.ok(
    installed + runtime < 70 * 1048576,
    "Installed footprint including host binary cache exceeds 70 MiB",
  );
  if (process.argv.includes("--catalog")) {
    const probe = resolve("scripts/package-search.mjs");
    node([probe, dist, resolve("catalog/build")], root)
      .trim()
      .split("\n")
      .forEach((x) => console.log(x));
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}
