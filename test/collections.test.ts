import { expect, it } from "vitest";
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  rmSync,
  writeFileSync,
  readFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import {
  addCollection,
  collectionNames,
  listCollections,
  removeCollection,
} from "../packages/cli/src/collections";
import { agents, catalogAgents } from "../packages/core/src/schema";
import { adapter } from "../packages/cli/src/adapters";
import { sha } from "../packages/core/src/router";

const real = resolve("collections");
const temp = () => mkdtempSync(join(tmpdir(), "skp col ü "));

it("ships five reviewable manifests with provenance", () => {
  const all = listCollections(real);
  expect(all.map((c) => c.name)).toEqual([...collectionNames]);
  for (const c of all) {
    expect(c.compatibility).toEqual([...catalogAgents]);
    expect(new Set(c.skills.map((s) => s.name)).size).toBe(c.skills.length);
    for (const s of c.skills) {
      expect(s.id.startsWith(s.repo + "/")).toBe(true);
      expect(s.url).toContain(s.commit);
      expect(s.files.some((f) => f.path === "SKILL.md")).toBe(true);
    }
  }
});

// Manifests with stand-in content, so every command path runs offline.
function fixture(dir: string) {
  const out = join(dir, "manifests");
  mkdirSync(out);
  const bodies = new Map<string, string>();
  for (const c of listCollections(real)) {
    for (const s of c.skills)
      for (const f of s.files) {
        const body = s.id + "/" + f.path;
        bodies.set(body, body);
        f.sha256 = sha(body);
        f.bytes = Buffer.byteLength(body);
      }
    writeFileSync(join(out, c.name + ".json"), JSON.stringify(c));
  }
  const fetch: typeof globalThis.fetch = (async (url: string | URL) => {
    const path = decodeURIComponent(new URL(url).pathname).slice(1).split("/");
    const all = listCollections(out).flatMap((c) => c.skills);
    for (const s of all)
      for (const f of s.files) {
        const rel = [
          s.repo,
          s.commit,
          ...(s.path === "." ? [] : [s.path]),
          f.upstream_path ?? f.path,
        ].join("/");
        if (rel === path.join("/")) return new Response(s.id + "/" + f.path);
      }
    return new Response("", { status: 404 });
  }) as typeof globalThis.fetch;
  return { out, fetch: fetch };
}

it("installs, updates and removes every collection from a clean home", async () => {
  const dir = temp();
  try {
    const { out, fetch } = fixture(dir);
    for (const name of collectionNames) {
      const base = join(dir, name),
        o = { base, state: join(base, ".skillpick"), dir: out, fetch };
      const first = await addCollection(name, ["claude-code", "codex"], o);
      expect(first.preserved).toEqual([]);
      expect(first.written.length).toBeGreaterThan(0);
      expect(
        (await addCollection(name, ["claude-code", "codex"], o)).written,
      ).toEqual([]);
      const [a, b] = first.skills.map((s) =>
        join(adapter("claude-code", base).skillsDir(), s, "SKILL.md"),
      );
      writeFileSync(a, "mine");
      expect(
        (await addCollection(name, ["claude-code"], o)).preserved.join(),
      ).toContain("edited");
      expect(readFileSync(a, "utf8")).toBe("mine");
      const result = removeCollection(name, ["claude-code", "codex"], o);
      expect(result.preserved).toEqual([a + " (edited)"]);
      expect(existsSync(b)).toBe(false);
      expect(existsSync(a)).toBe(true);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 60000);

it("keeps collection files while another assistant shares the folder", async () => {
  const dir = temp();
  try {
    const { out, fetch } = fixture(dir);
    const o = { base: dir, state: join(dir, ".skillpick"), dir: out, fetch };
    const main = join(
      adapter("zed", dir).skillsDir(),
      "security-review/SKILL.md",
    );
    expect(adapter("codex", dir).skillsDir()).toBe(
      adapter("zed", dir).skillsDir(),
    );
    await addCollection("saas", ["codex", "zed"], o);
    removeCollection("saas", ["codex"], o);
    expect(existsSync(main)).toBe(true);
    removeCollection("saas", ["zed"], o);
    expect(existsSync(main)).toBe(false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 60000);

it("keeps shared and foreign files and rejects altered content", async () => {
  const dir = temp();
  try {
    const { out, fetch } = fixture(dir);
    const o = { base: dir, state: join(dir, ".skillpick"), dir: out, fetch };
    const skills = adapter("codex", dir).skillsDir();
    mkdirSync(join(skills, "stripe-integration"), { recursive: true });
    writeFileSync(join(skills, "stripe-integration/SKILL.md"), "already here");
    const saas = await addCollection("saas", ["codex"], o);
    expect(saas.preserved.join()).toContain("another skill");
    await addCollection("production-readiness", ["codex"], o);
    removeCollection("saas", ["codex"], o);
    // security-review belongs to both collections.
    expect(existsSync(join(skills, "security-review/SKILL.md"))).toBe(true);
    expect(
      readFileSync(join(skills, "stripe-integration/SKILL.md"), "utf8"),
    ).toBe("already here");
    removeCollection("production-readiness", ["codex"], o);
    expect(existsSync(join(skills, "security-review"))).toBe(false);

    const bad = (async () =>
      new Response("tampered")) as unknown as typeof fetch;
    await expect(
      addCollection("mobile", ["cursor"], { ...o, fetch: bad }),
    ).rejects.toThrow("digest mismatch");
    expect(existsSync(adapter("cursor", dir).skillsDir())).toBe(false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 60000);

// Real pinned bytes, when an operator catalog build is available.
const build = process.env.SKILLPICK_CATALOG ?? resolve("catalog/build");
it.runIf(existsSync(join(build, "skills")))(
  "installs the real pinned content",
  async () => {
    const dir = temp();
    try {
      for (const name of collectionNames) {
        const o = {
          base: dir,
          state: join(dir, ".skillpick"),
          dir: real,
          catalog: build,
          fetch: (async () => {
            throw Error("offline");
          }) as typeof fetch,
        };
        expect((await addCollection(name, [...agents], o)).preserved).toEqual(
          [],
        );
      }
      for (const name of collectionNames)
        expect(
          removeCollection(name, [...agents], {
            base: dir,
            state: join(dir, ".skillpick"),
            dir: real,
          }).preserved,
        ).toEqual([]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  },
  120000,
);
