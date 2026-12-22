import { existsSync, readFileSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { InferenceSession } from "onnxruntime-common";
import { names, type Models } from "./models";

export const runtimeTarget = process.platform + "-" + process.arch;

// The published libraries need glibc. Alpine and other musl systems do not
// have it and use the portable build.
let usesMusl: boolean | undefined;
function musl() {
  if (process.platform !== "linux") return false;
  if (usesMusl === undefined) {
    const report = process.report as typeof process.report & {
      excludeNetwork?: boolean;
    };
    report.excludeNetwork = true;
    const { header } = report.getReport() as {
      header?: { glibcVersionRuntime?: string };
    };
    usesMusl = !header?.glibcVersionRuntime;
  }
  return usesMusl;
}
// A quick check. The loader and installer also compare digests.
function complete(root: string, files: { file: string; bytes: number }[]) {
  return files.every(
    ({ file, bytes }) =>
      statSync(join(root, file), { throwIfNoEntry: false })?.size === bytes,
  );
}

// Where the native libraries pinned by this build live. Keep in step with
// scripts/native-loader.cjs, which checks every digest before loading them.
export function nativeRuntime(dist: string) {
  const list = join(dist, "ort", "files.json");
  if (!existsSync(list) || musl()) return;
  const files: { file: string; bytes: number; hash: string }[] | undefined =
    JSON.parse(readFileSync(list, "utf8"))[runtimeTarget];
  if (!files) return;
  const id = createHash("sha256").update(JSON.stringify(files)).digest("hex");
  const root = join(homedir(), ".skillpick", "runtime", id);
  return {
    files,
    root,
    // Local builds and the container image carry the libraries themselves.
    ready:
      complete(root, files) || existsSync(join(dist, "ort", runtimeTarget)),
  };
}
// Without the pin list (tests, source runs) the installed module is used.
export const nativeAvailable = (dist: string) =>
  !existsSync(join(dist, "ort", "files.json")) || !!nativeRuntime(dist)?.ready;

// The pinned encoders share one BERT vocabulary. Open their quantized
// graphs by path so the JS heap never holds copies of both model files.
export async function nativeModels(
  dir: string,
  dist: string,
): Promise<Models | undefined> {
  const files = names.map((n) => join(dir, n, "tokenizer.json"));
  if (!files.every((f) => existsSync(f)) || !nativeAvailable(dist)) return;
  const sessions: InferenceSession[] = [];
  const close = async () => {
    await Promise.all(sessions.splice(0).map((s) => s.release()));
  };
  try {
    if (!readFileSync(files[0]).equals(readFileSync(files[1]))) return;
    const backend = "onnxruntime-node";
    const t = await import(pathToFileURL(join(dist, "cpu.mjs")).href);
    const ort: typeof import("onnxruntime-common") =
      t.ortNative ?? (await import(backend));
    t.env.allowRemoteModels = false;
    t.env.localModelPath = dir;
    t.env.useFSCache = false;
    const tokenize = await t.AutoTokenizer.from_pretrained(names[0], {
      local_files_only: true,
    });
    for (const name of names) {
      sessions.push(
        await ort.InferenceSession.create(
          join(dir, name, "onnx/model_quantized.onnx"),
          {
            intraOpNumThreads: 2,
            enableCpuMemArena: false,
            enableMemPattern: false,
          },
        ),
      );
    }
    async function run(session: InferenceSession, q: string, text?: string) {
      const inputs: Record<string, { data: BigInt64Array; dims: number[] }> =
        tokenize(q, {
          text_pair: text,
          truncation: true,
          max_length: 512,
          padding: true,
        });
      const feeds = Object.fromEntries(
        Object.entries(inputs).map(([k, v]) => [
          k,
          new ort.Tensor("int64", v.data, v.dims),
        ]),
      );
      return session.run(feeds);
    }
    return {
      backend: "native",
      async embed(q) {
        const data = (await run(sessions[0], q)).last_hidden_state.data;
        if (!(data instanceof Float32Array) || data.length < 384)
          throw Error("Invalid embedding");
        const cls = data.slice(0, 384);
        const length = Math.hypot(...cls);
        return cls.map((x) => x / length);
      },
      async rank(q, text) {
        const logits = (await run(sessions[1], q, text)).logits.data;
        return 1 / (1 + Math.exp(-Number(logits[0])));
      },
      close,
    };
  } catch {
    await close();
    // Optional CPU backend unavailable. Store retries the portable loader.
    return;
  }
}
