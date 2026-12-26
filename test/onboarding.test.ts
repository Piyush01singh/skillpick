import { execa } from "execa";
import { zipSync } from "fflate";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { expect, it, vi } from "vitest";
import { version } from "../package.json";
import { downloadFile, proxyHint } from "../packages/cli/src/download";
import { temporaryInstall } from "../packages/cli/src/temporary";
import { install } from "../packages/cli/src/adapters";
import { activate, activeRoot, verify } from "../packages/cli/src/update";
import { verifyReleaseSignature } from "../packages/cli/src/verify";
import { sha } from "../packages/core/src/router";
import { atomic, read, Store } from "../packages/core/src/store";
import { fake } from "./fixtures/home";

const model = "models/test/model.onnx";
function release(catalog: string, pad = 0, omit: string[] = []) {
  const files: Record<string, Buffer> = {
    "catalog.json": Buffer.from(catalog + " ".repeat(pad)),
    "bm25.json": Buffer.alloc(0),
    "vectors.f32": Buffer.alloc(0),
    [model]: Buffer.from("weights"),
  };
  const manifest = {
    version,
    schema: 1,
    files: Object.entries(files).map(([path, b]) => ({
      path,
      bytes: b.length,
      sha256: sha(b),
    })),
  };
  files["manifest.json"] = Buffer.from(JSON.stringify(manifest));
  files["manifest.sig"] = Buffer.of(1);
  for (const name of omit) delete files[name];
  return zipSync(files);
}
const trust = () => {};

it("stores no models in light mode and adds them from a full bundle later", () => {
  const f = fake();
  try {
    const state = join(f.dir, "state");
    const catalog = read(join(f.root, "catalog.json"));
    const bytes = () => join(activeRoot(state)!, model);
    // Light accepts both a light bundle and a full one.
    activate(release(catalog, 0, [model]), state, trust, { light: true });
    expect(existsSync(bytes())).toBe(false);
    activate(release(catalog), state, trust, { light: true });
    expect(existsSync(bytes())).toBe(false);
    activate(release(catalog), state, trust);
    expect(read(bytes())).toBe("weights");
    // Cached models satisfy the next release without downloading them again.
    activate(release(catalog, 1, [model]), state, trust);
    expect(read(bytes())).toBe("weights");
  } finally {
    f.cleanup();
  }
});

it("opens a light catalog without vectors and combines light and index bundles", () => {
  const f = fake();
  try {
    const state = join(f.dir, "state");
    const catalog = read(join(f.root, "catalog.json"));
    const vectors = () => join(activeRoot(state)!, "vectors.f32");
    activate(release(catalog, 0, [model, "vectors.f32"]), state, trust, {
      light: true,
    });
    expect(existsSync(vectors())).toBe(false);
    new Store(activeRoot(state)!);
    // A full update still refuses a bundle without them.
    expect(() =>
      activate(release(catalog, 0, ["vectors.f32"]), state, trust),
    ).toThrow("Incomplete release bundle: vectors.f32");
    activate(
      [
        release(catalog, 0, [model, "vectors.f32"]),
        release(catalog, 0, [model, "catalog.json"]),
        release(catalog, 0, ["catalog.json"]),
      ],
      state,
      trust,
    );
    expect(existsSync(vectors())).toBe(true);
    expect(read(join(activeRoot(state)!, model))).toBe("weights");
  } finally {
    f.cleanup();
  }
});

it("repairs damaged files when the same release is downloaded again", () => {
  const f = fake();
  try {
    const state = join(f.dir, "state");
    const catalog = read(join(f.root, "catalog.json"));
    activate(release(catalog), state, trust);
    const root = activeRoot(state)!;
    atomic(join(root, "bm25.json"), "damaged");
    rmSync(join(root, model));
    expect(() => new Store(root)).toThrow("Corrupt index");
    activate(release(catalog), state, trust);
    new Store(root);
    expect(read(join(root, model))).toBe("weights");
  } finally {
    f.cleanup();
  }
});

it("keeps the last good catalog when a bundle is incomplete or interrupted", () => {
  const f = fake();
  try {
    const state = join(f.dir, "state");
    const catalog = read(join(f.root, "catalog.json"));
    const good = activate(release(catalog, 0, [model]), state, trust, {
      light: true,
    });
    const leftover = join(state, "versions-abc123");
    mkdirSync(leftover);
    for (const omit of ["manifest.sig", "manifest.json", "catalog.json", model])
      expect(() => activate(release(catalog, 2, [omit]), state, trust)).toThrow(
        /Incomplete release bundle/,
      );
    const whole = release(catalog, 3);
    expect(() =>
      activate(whole.subarray(0, whole.length / 2), state, trust),
    ).toThrow();
    expect(read(join(state, "current"))).toBe(good);
    expect(existsSync(leftover)).toBe(false);
  } finally {
    f.cleanup();
  }
});

it("never activates an altered or foreign release over a good catalog", () => {
  const f = fake();
  try {
    const state = join(f.dir, "state");
    const catalog = read(join(f.root, "catalog.json"));
    const good = activate(release(catalog, 0, [model]), state, trust, {
      light: true,
    });
    const dir = "test/fixtures/signed-preview4/";
    const manifest = gunzipSync(readFileSync(dir + "manifest.json.gz"));
    const signature = readFileSync(dir + "manifest.sig");
    const published = (tag: string) => (temp: string) =>
      verifyReleaseSignature(
        readFileSync(join(temp, "manifest.json")),
        readFileSync(join(temp, "manifest.sig")),
        tag,
      );
    const real = (body: Buffer) =>
      zipSync({ "manifest.json": body, "manifest.sig": signature });
    // Unsigned data, a signature from another tag and an altered manifest.
    expect(() => activate(release(catalog, 1), state, verify)).toThrow(
      /verification failed/,
    );
    expect(() => activate(real(manifest), state, published("1.0.0"))).toThrow(
      /verification failed/,
    );
    const altered = Buffer.from(manifest);
    altered[altered.length - 2] ^= 1;
    expect(() =>
      activate(real(altered), state, published("1.0.0-preview.4")),
    ).toThrow(/verification failed/);
    // Authentic manifest, but the files it lists are missing.
    expect(() =>
      activate(real(manifest), state, published("1.0.0-preview.4")),
    ).toThrow(/Incomplete|Invalid|version/);
    expect(read(join(state, "current"))).toBe(good);
  } finally {
    f.cleanup();
  }
});

it("tries a task without connecting assistants, then uninstalls the cache", async () => {
  const f = fake();
  const run = (...args: string[]) =>
    execa(process.execPath, [resolve("dist/cli.js"), ...args], {
      env: f.env,
      cwd: f.dir,
      reject: false,
    });
  try {
    const human = await run("try", "keyword1");
    expect(human.stdout).toContain("item-1");
    expect(human.stdout).toContain("Mode: light");
    expect(human.stdout).toContain("already cached, no download");
    expect(human.stdout).toContain("skillpick@latest uninstall");
    expect(human.stdout).toContain("No assistant settings were changed.");
    const json = JSON.parse((await run("try", "keyword1", "--json")).stdout);
    expect(json).toMatchObject({
      engine: "keyword-only",
      assistantsChanged: false,
      catalog: { source: "cached", skills: 30 },
    });
    expect(json.results[0].name).toBe("item-1");
    expect(json.cache.bytes).toBeGreaterThan(0);
    expect(existsSync(join(f.home, "installed.json"))).toBe(false);
    // A search-only install has no ledger. Uninstall still removes its data.
    expect((await run("uninstall")).exitCode).toBe(0);
    expect(existsSync(join(f.home, "current"))).toBe(false);
    expect(existsSync(join(f.home, "versions"))).toBe(false);
  } finally {
    f.cleanup();
  }
}, 60000);

it("previews setup changes without writing and works from paths with spaces", async () => {
  const f = fake();
  const run = (...args: string[]) =>
    execa(process.execPath, [resolve("dist/cli.js"), ...args, "--json"], {
      env: f.env,
      cwd: f.dir,
      reject: false,
    });
  try {
    expect(f.dir).toContain(" ");
    const plan = JSON.parse(
      (await run("setup", "--dry-run", "--agent", "cursor")).stdout,
    );
    expect(plan.changed.some((p: string) => p.endsWith("mcp.json"))).toBe(true);
    expect(existsSync(join(f.home, "installed.json"))).toBe(false);
    expect(existsSync(join(f.dir, ".cursor"))).toBe(false);
    const first = await run("setup", "--light", "--agent", "cursor");
    expect(JSON.parse(first.stdout).nextSteps[0]).toContain("Restart cursor");
    const again = await run("setup", "--light", "--agent", "cursor");
    expect(JSON.parse(again.stdout).connection.changed).toEqual([]);
  } finally {
    f.cleanup();
  }
}, 60000);

it("recognizes temporary package runner paths only", () => {
  for (const path of [
    "C:\\Users\\a\\AppData\\Local\\npm-cache\\_npx\\1\\dist",
    "/home/a/.cache/pnpm/dlx/abc/node_modules/x/dist",
    "C:\\Users\\a\\AppData\\Local\\pnpm-cache\\dlx\\abc\\dist",
    "/tmp/xfs-1a/dlx-22/node_modules/x/dist",
    "/tmp/bunx-501-x@latest/node_modules/x/dist",
  ])
    expect(temporaryInstall(path), path).toBe(true);
  for (const path of [
    "/usr/local/lib/node_modules/x/dist",
    "/home/dlx/project/dist",
    "C:\\Users\\a b\\AppData\\Roaming\\npm\\node_modules\\x\\dist",
  ])
    expect(temporaryInstall(path), path).toBe(false);
});

it("aborts a stalled download and explains configured proxies", async () => {
  const get = vi
    .spyOn(globalThis, "fetch")
    .mockImplementation(async (_url, init) => {
      const signal = init!.signal!;
      return new Response(
        new ReadableStream({
          start(stream) {
            signal.addEventListener("abort", () => stream.error(signal.reason));
          },
        }),
      );
    });
  try {
    await expect(
      downloadFile("url", "test", 3, async () => {}, undefined, 20),
    ).rejects.toThrow(/3 attempts.*No data received/);
    expect(get).toHaveBeenCalledTimes(3);
  } finally {
    vi.restoreAllMocks();
  }
  expect(proxyHint({})).toBe("");
  expect(proxyHint({ HTTPS_PROXY: "http://p" })).toContain(
    "NODE_USE_ENV_PROXY",
  );
  expect(proxyHint({ HTTPS_PROXY: "http://p", NODE_USE_ENV_PROXY: "1" })).toBe(
    "",
  );
});

it("reuses an identical router installed by the Skills CLI", () => {
  const f = fake();
  try {
    const router = resolve("router-skill/SKILL.md");
    const shared = join(f.dir, ".agents/skills/skillpick-router");
    atomic(join(shared, "SKILL.md"), read(router));
    mkdirSync(join(f.dir, ".claude/skills"), { recursive: true });
    const link = join(f.dir, ".claude/skills/skillpick-router");
    symlinkSync(shared, link, "junction");
    const run = (remove: boolean) =>
      install(
        ["codex", "claude-code"],
        new Store(f.root),
        remove,
        false,
        f.dir,
        f.home,
        resolve("dist/server.js"),
        router,
      );
    expect(run(false).hints.join()).toContain("identical linked skill");
    run(true);
    // Neither the Skills CLI's file nor its link is removed or replaced.
    expect(read(join(shared, "SKILL.md"))).toBe(read(router));
    expect(lstatSync(link).isSymbolicLink()).toBe(true);
    atomic(join(shared, "SKILL.md"), "someone else's router");
    expect(() => run(false)).toThrow(/already exists|Linked/);
  } finally {
    f.cleanup();
  }
});

it("runs try and setup previews in process", async () => {
  const f = fake();
  vi.resetModules();
  vi.doMock("node:os", async () => ({
    ...(await vi.importActual("node:os")),
    homedir: () => f.dir,
  }));
  try {
    const { run } = await import("../packages/cli/src/cli");
    const output = vi.spyOn(console, "log").mockImplementation(() => {});
    await run(["try", "keyword1"]);
    expect(output.mock.calls.at(-1)?.[0]).toContain("item-1");
    await run(["--json", "try"]);
    expect(JSON.parse(output.mock.calls.at(-1)?.[0])).toMatchObject({
      query: "Test a login form with Playwright",
      nextSteps: expect.arrayContaining([
        "skillpick setup --light",
        "skillpick doctor",
      ]),
    });
    writeFileSync(join(f.home, "installed.json"), '{"codex":[]}');
    await run(["try", "keyword1"]);
    expect(output.mock.calls.at(-1)?.[0]).toContain("skillpick recommend");
    expect(output.mock.calls.at(-1)?.[0]).not.toContain("npm install -g");
    await run(["--json", "try", "keyword1"]);
    expect(JSON.parse(output.mock.calls.at(-1)?.[0]).assistantsChanged).toBe(
      false,
    );
    await run(["--json", "setup", "--dry-run"]);
    expect(JSON.parse(output.mock.calls.at(-1)?.[0]).needsCatalog).toBe(false);
  } finally {
    vi.doUnmock("node:os");
    vi.restoreAllMocks();
    vi.resetModules();
    f.cleanup();
  }
});
