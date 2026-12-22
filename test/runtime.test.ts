import { zipSync } from "fflate";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { sha } from "../packages/core/src/router";
import { atomic, read } from "../packages/core/src/store";
import { fake } from "./fixtures/home";

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetModules();
  vi.doUnmock("node:os");
});

const target = process.platform + "-" + process.arch;
const files = { "binding.node": "native code", "library.bin": "more code" };
const pins = Object.entries(files).map(([file, data]) => ({
  file,
  bytes: data.length,
  hash: sha(data),
}));
const zip = (contents: Record<string, string>) =>
  zipSync(
    Object.fromEntries(
      Object.entries(contents).map(([k, v]) => [k, Buffer.from(v)]),
    ),
  );

async function setup(dir: string) {
  const dist = join(dir, "dist");
  atomic(
    join(dist, "ort/files.json"),
    JSON.stringify({ [target]: pins, "other-arch": [] }),
  );
  vi.resetModules();
  vi.doMock("node:os", async (original) => ({
    ...(await original<typeof import("node:os")>()),
    homedir: () => dir,
  }));
  return {
    dist,
    ...(await import("../packages/cli/src/runtime")),
    ...(await import("../packages/core/src/native")),
  };
}

it("installs a runtime bundle that matches the pinned digests, once", async () => {
  const f = fake();
  try {
    const run = await setup(f.dir);
    expect(run.nativeAvailable(run.dist)).toBe(false);
    const root = run.installRuntime(zip(files), run.dist);
    expect(read(join(root, "library.bin"))).toBe("more code");
    expect(run.nativeAvailable(run.dist)).toBe(true);
    // Already installed: the bundle is not even opened.
    expect(run.installRuntime(Buffer.from("junk"), run.dist)).toBe(root);
    // A truncated, altered or missing file is replaced.
    for (const damage of ["more", "MORE code", undefined]) {
      if (damage === undefined) rmSync(join(root, "library.bin"));
      else atomic(join(root, "library.bin"), damage);
      expect(run.nativeAvailable(run.dist)).toBe(damage === "MORE code");
      run.installRuntime(zip(files), run.dist);
      expect(read(join(root, "library.bin"))).toBe("more code");
    }
  } finally {
    f.cleanup();
  }
});

it("rejects altered, incomplete and extra files without leaving anything", async () => {
  const f = fake();
  try {
    const run = await setup(f.dir);
    for (const contents of [
      { ...files, "library.bin": "MORE code" },
      { ...files, "library.bin": "longer than pinned" },
      { "binding.node": files["binding.node"] },
      { ...files, "extra.dll": "x" },
      { ...files, "../escape": "x" },
    ])
      expect(() => run.installRuntime(zip(contents), run.dist)).toThrow(
        /runtime bundle|does not match/i,
      );
    expect(run.nativeAvailable(run.dist)).toBe(false);
    const cache = join(f.dir, ".skillpick/runtime");
    expect(existsSync(cache) ? readdirSync(cache) : []).toEqual([]);
  } finally {
    f.cleanup();
  }
});

it("uses packaged libraries, and the portable runtime on other platforms", async () => {
  const f = fake();
  try {
    const run = await setup(f.dir);
    atomic(join(run.dist, "ort", target, "binding.node.gz"), "x");
    expect(run.nativeAvailable(run.dist)).toBe(true);
    atomic(join(run.dist, "ort/files.json"), "{}");
    expect(run.nativeAvailable(run.dist)).toBe(false);
    expect(() => run.installRuntime(zip(files), run.dist)).toThrow(
      /No native runtime/,
    );
  } finally {
    f.cleanup();
  }
});
