import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { sha } from "../packages/core/src/router";
import { atomic } from "../packages/core/src/store";
import { fake } from "./fixtures/home";

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetModules();
  vi.doUnmock("../packages/cli/src/update");
});

// Stable channel: which release asset is requested.
async function stable(root: string | undefined, missing: string[]) {
  const requested: string[] = [];
  const activate = vi.fn().mockReturnValue("id");
  vi.resetModules();
  vi.doMock("../packages/cli/src/update", async () => ({
    ...(await vi.importActual("../packages/cli/src/update")),
    preview: false,
    activate,
    activeRoot: () => root,
  }));
  const manifest = {
    files: [
      { path: "models/a", bytes: 1, sha256: sha("a") },
      { path: "vectors.f32", bytes: 1, sha256: sha("v") },
    ],
  };
  vi.spyOn(globalThis, "fetch").mockImplementation(async (url) => {
    const name = String(url).split("/").pop()!;
    requested.push(name);
    if (missing.includes(name)) return new Response(null, { status: 404 });
    return new Response(JSON.stringify(manifest));
  });
  vi.spyOn(console, "error").mockImplementation(() => {});
  const catalog = await import("../packages/cli/src/catalog");
  return { requested, activate, catalog };
}

it("downloads light.zip in light mode and falls back only when it is absent", async () => {
  let run = await stable(undefined, []);
  await run.catalog.onlineCatalog(true);
  expect(run.requested).toEqual(["light.zip"]);
  expect(run.activate.mock.calls[0][3]).toEqual({ light: true });
  run = await stable(undefined, ["light.zip"]);
  await run.catalog.onlineCatalog(true);
  expect(run.requested).toEqual(["light.zip", "offline.zip"]);
  run = await stable(undefined, []);
  await run.catalog.onlineCatalog();
  expect(run.requested).toEqual(["offline.zip"]);
});

it("does not download models that are already cached", async () => {
  const f = fake();
  try {
    atomic(join(f.root, "models/a"), "a");
    // Cached models with new vectors need the index, not the weights.
    let run = await stable(f.root, []);
    await run.catalog.onlineCatalog();
    expect(run.requested).toEqual(["manifest.json", "light.zip", "index.zip"]);
    expect(run.activate.mock.calls[0][0]).toHaveLength(2);
    atomic(join(f.root, "vectors.f32"), "v");
    run = await stable(f.root, []);
    await run.catalog.onlineCatalog();
    expect(run.requested).toEqual(["manifest.json", "light.zip"]);
    atomic(join(f.root, "models/a"), "b");
    run = await stable(f.root, []);
    await run.catalog.onlineCatalog();
    expect(run.requested).toEqual(["manifest.json", "offline.zip"]);
  } finally {
    f.cleanup();
  }
});

it("adds only missing models and keeps keyword search when that fails", async () => {
  const f = fake();
  try {
    const run = await stable(f.root, ["offline.zip", "manifest.json"]);
    await run.catalog.addModels(f.root);
    expect(run.requested).toEqual([]);
    atomic(
      join(f.root, "manifest.json"),
      JSON.stringify({
        files: [{ path: "models/a", bytes: 1, sha256: sha("a") }],
      }),
    );
    await run.catalog.addModels(f.root);
    expect(run.requested).toEqual(["manifest.json"]);
    expect(run.activate).not.toHaveBeenCalled();
  } finally {
    f.cleanup();
  }
});
