import { expect, it, vi } from "vitest";
import { existsSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { execa } from "execa";
import { fake } from "./fixtures/home";
import {
  formatRecommendations,
  pythonSignals,
  recommend,
  stackQueries,
} from "../packages/cli/src/local-commands";

it("recognizes direct Python requirements without reading includes or emitting private strings", async () => {
  const f = fake();
  try {
    const state = join(f.dir, "empty");
    const prepare = vi.fn(async () => {});
    await recommend(f.dir, state, prepare);
    expect(prepare).not.toHaveBeenCalled();
    writeFileSync(
      join(f.dir, "requirements.txt"),
      "# django\n-r other.txt\nFastAPI[standard]>=0.10\npytest-cov==3\n--index-url https://private.example",
    );
    writeFileSync(join(f.dir, "other.txt"), "django");
    writeFileSync(
      join(f.dir, "pyproject.toml"),
      '[project]\ndependencies=["fastapi"]\n[dependency-groups]\ntest=["pytest>=8"]',
    );
    const report = await recommend(f.dir, state, prepare);
    expect(prepare).toHaveBeenCalledOnce();
    expect(report.signals).toEqual(["pytest", "fastapi"]);
    expect(JSON.stringify(report)).not.toContain("private.example");
    writeFileSync(
      join(f.dir, "requirements.txt"),
      "django\n" + " ".repeat(262144),
    );
    writeFileSync(join(f.dir, "pyproject.toml"), "[broken");
    expect(pythonSignals(f.dir)).toEqual([]);
  } finally {
    f.cleanup();
  }
});

it("deduplicates Prisma and avoids assuming PostgreSQL from the ORM alone", () => {
  const hints = stackQueries(["prisma", "@prisma/client", "drizzle-orm"]);
  expect(hints.map((h) => h.signal)).toEqual(["prisma", "drizzle-orm"]);
  expect(hints[0].query).toContain("Prisma");
  expect(hints[1].query).toContain("Drizzle");
});

it("retains link and script warnings and strips terminal control characters", () => {
  const result = formatRecommendations({
    project: "fixture",
    signals: ["next"],
    collections: [],
    recommendations: [
      {
        id: "example/one",
        name: "\u001b[31mexample",
        signal: "next",
        why: "matches",
        confidence: 0.8,
        linkOnly: true,
        hasScripts: true,
        warning: "check\nsource",
      },
    ],
  });
  expect(result).toContain("Opening may contact GitHub");
  expect(result).toContain("Contains scripts");
  expect(result).toContain("Warning: check source");
  expect(result).not.toContain("\u001b");
});

it("reuses a cached catalog and lets JSON override the human preview", async () => {
  const f = fake();
  try {
    writeFileSync(
      join(f.dir, "package.json"),
      '{"dependencies":{"@prisma/client":"1"}}',
    );
    const run = (...args: string[]) =>
      execa(process.execPath, [resolve("dist/cli.js"), "recommend", ...args], {
        cwd: f.dir,
        env: f.env,
      });
    const preview = await run("--human", "--download");
    expect(preview.stdout).toContain("Detected: @prisma/client");
    expect(preview.stderr).not.toContain("Downloading");
    for (const args of [[], ["--human", "--json"]])
      expect(JSON.parse((await run(...args)).stdout).signals).toEqual([
        "@prisma/client",
      ]);
    expect(existsSync(join(f.dir, ".skillpick.lock"))).toBe(false);
    expect(existsSync(join(f.home, "installed.json"))).toBe(false);
  } finally {
    f.cleanup();
  }
});
