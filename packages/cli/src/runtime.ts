import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { unzipSync } from "fflate";
import { sha } from "../../core/src/router";
import { dist } from "../../core/src/store";
import { nativeRuntime, runtimeTarget } from "../../core/src/native";
import { downloadFile, progress } from "./download";
import { release } from "./update";

// The native ONNX libraries are the largest part of semantic search and each
// computer needs one platform of six. The npm package carries only their
// SHA-256 digests, so a download is checked against this exact build.
export const runtimeAsset = () => "runtime-" + runtimeTarget + ".zip";

type Plan = NonNullable<ReturnType<typeof nativeRuntime>>;
// Every digest, so that a damaged copy is replaced instead of reported ready.
function intact({ files, root, ready }: Plan) {
  if (!ready) return false;
  if (!existsSync(root)) return true; // carried by a local build
  try {
    return files.every((f) => sha(readFileSync(join(root, f.file))) === f.hash);
  } catch {
    return false;
  }
}

export function installRuntime(bytes: Uint8Array, runtime = dist) {
  const plan = nativeRuntime(runtime);
  if (!plan) throw Error("No native runtime for " + runtimeTarget);
  const { files, root } = plan;
  if (intact(plan)) return root;
  const damaged = existsSync(root);
  const pinned = new Map(files.map((f) => [f.file, f]));
  const unpacked = unzipSync(bytes, {
    filter: (f) => {
      const pin = pinned.get(f.name);
      if (!pin || f.originalSize !== pin.bytes)
        throw Error("Unexpected file in the runtime bundle");
      return true;
    },
  });
  for (const f of files) {
    const data = unpacked[f.file];
    if (!data || data.length !== f.bytes || sha(Buffer.from(data)) !== f.hash)
      throw Error("Runtime bundle does not match this Skillpick version");
  }
  const parent = dirname(root);
  mkdirSync(parent, { recursive: true, mode: 0o700 });
  try {
    if (damaged) rmSync(root, { recursive: true, force: true });
  } catch {
    throw Error(
      "The damaged native runtime is in use. Close your assistants and retry",
    );
  }
  const temp = mkdtempSync(join(parent, "staging-"));
  try {
    for (const { file } of files)
      writeFileSync(join(temp, file), unpacked[file], {
        flag: "wx",
        mode: 0o700,
      });
    try {
      renameSync(temp, root);
    } catch (error) {
      // Another process finished first. The loader checks every digest.
      if (!existsSync(root)) throw error;
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
  return root;
}

// The packaged portable runtime gives the same search, only slower, so a
// failed download never fails the command.
export async function addRuntime(offlineBundle?: string) {
  const plan = nativeRuntime(dist);
  if (!plan || intact(plan)) return;
  const name = runtimeAsset();
  try {
    let bytes: Uint8Array;
    if (offlineBundle) {
      const beside = join(dirname(offlineBundle), name);
      if (!existsSync(beside)) {
        console.error(
          "Using the slower portable runtime. Put " +
            name +
            " beside the bundle to install the native one.",
        );
        return;
      }
      bytes = readFileSync(beside);
    } else bytes = await downloadFile(release + name, name, 64 * 1024 ** 2);
    installRuntime(bytes);
    progress("Installed the native search runtime.");
  } catch (error) {
    console.error(
      "Could not add the native runtime. The slower portable runtime is used. Run skillpick update to retry. (" +
        (error as Error).message +
        ")",
    );
  }
}
