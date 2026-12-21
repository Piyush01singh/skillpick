import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createIndex, search } from "../site/search.js";
import { buildIndex, type CatalogSkill } from "../scripts/site-index";
import { REDISTRIBUTABLE } from "../scripts/site-config";

const data = JSON.parse(readFileSync("site/search-index.json", "utf8"));
const index = createIndex(data);
const names = (query: string) =>
  search(index, query).results.map((r) => r.name);

describe("browser search over the committed index", () => {
  it.each([
    ["Test a login form with Playwright", "e2e-testing"],
    ["Add Stripe payments to my checkout", "stripe-integration"],
    ["speed up a slow postgres query", "postgres-patterns"],
    ["containerize my service with Docker", "docker-patterns"],
    ["make my landing page accessible", "accessibility-compliance"],
    ["set up CI with GitHub Actions", "github-actions-templates"],
    ["migrate a database with zero downtime", "database-migration"],
    ["Android screen in Jetpack Compose", "mobile-android-design"],
  ])("finds a skill for %s", (query, expected) => {
    expect(names(query)).toContain(expected);
  });

  it.each([
    "how do I bake sourdough bread",
    "book a flight to Tokyo",
    "what is the meaning of life",
    "write a love poem for my partner",
    "my cat keeps meowing at night",
    "weather tomorrow",
    "asdfgh qwerty",
    "the and of",
    "",
    "🙂🙂",
  ])("abstains on %j", (query) => {
    expect(names(query)).toEqual([]);
  });

  it("covers several goals with at most three picks and lists the rest", () => {
    const found = search(
      index,
      "add Stripe payments, set up GitHub Actions and knit a scarf",
    );
    expect(found.results.length).toBeLessThanOrEqual(3);
    expect(found.results.map((r) => r.name)).toEqual(
      expect.arrayContaining(["stripe-integration"]),
    );
    expect(found.uncovered.join()).toContain("knit");
  });

  it("honours exclusions", () => {
    const found = search(index, "React state management without Redux");
    expect(found.excluded).toEqual(["redux"]);
    for (const result of found.results)
      expect(result.description.toLowerCase()).not.toContain("redux");
  });

  it("survives hostile input", () => {
    for (const query of [
      "__proto__",
      "constructor",
      '<script>alert("x")</script>',
      "x".repeat(20000),
      "((((( *.+? [",
    ])
      expect(() => search(index, query)).not.toThrow();
  });

  it("answers quickly", () => {
    const start = performance.now();
    for (let i = 0; i < 100; i++) search(index, "test a React form");
    expect((performance.now() - start) / 100).toBeLessThan(50);
  });

  it("rejects an index of another shape", () => {
    expect(() => createIndex({ schema: 2 })).toThrow();
  });
});

describe("index contents", () => {
  it("only lists redistributable licenses with a pinned source", () => {
    for (const row of data.skills) {
      expect(REDISTRIBUTABLE).toContain(row[5]);
      const [repo, commit] = data.repos[row[3]];
      expect(repo).toMatch(/^[\w.-]+\/[\w.-]+$/);
      expect(commit).toMatch(/^[0-9a-f]{40}$/);
    }
    expect(data.skills.length).toBeGreaterThan(500);
    expect(data.skills.length).toBeLessThanOrEqual(data.catalog);
  });

  it("stays compact", () => {
    expect(readFileSync("site/search-index.json").length).toBeLessThan(600_000);
  });

  it("drops link-only, unlicensed and disabled skills", () => {
    const skill = (over: Partial<CatalogSkill>): CatalogSkill => ({
      id: "o/r/" + over.name,
      name: "n",
      description: "Does a thing",
      tier: "standard",
      license: "MIT",
      category: "popular",
      has_scripts: false,
      source: { repo: "o/r", path: "p", commit: "a".repeat(40) },
      ...over,
    });
    const built = buildIndex([
      skill({ name: "kept" }),
      skill({ name: "linked", link_only: true }),
      skill({ name: "tier", tier: "link-only" }),
      skill({ name: "pack", tier: "pack:security-research" }),
      skill({ name: "unknown", license: "Unknown" }),
      skill({ name: "kept", id: "o/r/kept-0123456789ab" }),
    ]);
    expect(built.skills.map((row) => row[1])).toEqual(["kept"]);
  });

  it("keeps typed text in the page", () => {
    const source = ["site/playground.js", "site/search.js"]
      .map((file) => readFileSync(file, "utf8"))
      .join();
    expect(source).not.toMatch(
      /sendBeacon|XMLHttpRequest|WebSocket|localStorage|sessionStorage|history\.|location\.(href|search|hash)|document\.cookie/,
    );
    expect([...source.matchAll(/fetch\(([^)]*)\)/g)].map((m) => m[1])).toEqual([
      '"search-index.json"',
    ]);
  });
});
