// Development examples for request understanding. They were written for these
// tests and must stay separate from the evaluation sets in benchmarks/.
import { describe, expect, it } from "vitest";
import {
  decompose,
  isVague,
  plainLanguage,
} from "../packages/core/src/decompose";
import { EvidenceIndex } from "../packages/core/src/evidence";
import { Router } from "../packages/core/src/router";
import { fit } from "../packages/server/src/server";
import { fixtures as f } from "./fixtures/catalog";

describe("goal decomposition", () => {
  it("splits sentences and sequencing words", () => {
    expect(
      decompose(
        "add dark mode to my portfolio. then check the contrast. finally publish it",
      ).parts,
    ).toEqual([
      "add dark mode to my portfolio",
      "check the contrast",
      "publish it",
    ]);
  });
  it("splits lists of actions", () => {
    expect(
      decompose("write tests for the parser, review the diff, finally publish")
        .parts,
    ).toEqual(["write tests for the parser", "review the diff", "publish"]);
  });
  it("separates integrations listed for a website", () => {
    const out = decompose(
      "i want a site for my yoga studio with billing and google analytics",
    );
    expect(out.parts).toEqual([
      "i want a site for my yoga studio",
      "billing",
      "google analytics",
    ]);
    expect(out.listed).toBe(true);
  });
  it("keeps a single request exactly as written", () => {
    for (const q of [
      "create and update records in the admin api",
      "add drag and drop to the kanban board",
      "i need help. build a parser",
      "compare next.js and remix?",
    ])
      expect(decompose(q).parts).toEqual([q]);
  });
});

it("reads an English name that Chinese, Japanese or Korean text runs into", async () => {
  const skills = [{ ...f[0], name: "nuxt", description: "nuxt" }];
  expect(
    (await new Router(skills).find("Nuxtで直してほしい")).results[0]?.name,
  ).toBe("nuxt");
  const seen: string[] = [];
  const v = new Float32Array(384).fill(1);
  const hybrid = new Router(
    skills,
    undefined,
    {
      embed: async (text) => (seen.push(text), v),
      rank: async () => 1,
      close: async () => {},
    },
    v,
  );
  for (const q of [
    "帮我修一下nuxt的问题",
    "nuxt에서 useFetch를 고쳐줘",
    "fix the nuxt app",
  ])
    await hybrid.find(q);
  expect(seen).toEqual([
    "帮我修一下 nuxt 的问题",
    "nuxt 에서 usefetch 를 고쳐줘",
    "fix the nuxt app",
  ]);
});

it("recognizes requests without a subject", () => {
  for (const q of ["fix it", "make it better", "please help with my project"])
    expect(isVague(q)).toBe(true);
  for (const q of ["make it faster", "review pr", "修复网站", "fix login"])
    expect(isVague(q)).toBe(false);
});

it("adds technical terms to everyday phrasing and keeps the words", () => {
  for (const [said, meant] of [
    ["let people pay for classes", "payment"],
    ["nobody finds my florist page on google", "seo"],
    ["the menu should look good on phones", "responsive"],
    ["how do i put my game online", "deploy"],
    ["the gallery takes forever to load", "performance"],
    ["members should be able to log in", "authentication"],
  ]) {
    const out = plainLanguage(said);
    expect(out.startsWith(said)).toBe(true);
    expect(out).toContain(meant);
  }
  expect(plainLanguage("rename a variable")).toBe("rename a variable");
});

describe("exclusions", () => {
  const skills = ["tdd", "test-authoring", "refactor", "site-builder"].map(
    (name, i) => ({ ...f[i], name, description: name.replaceAll("-", " ") }),
  );
  const index = new EvidenceIndex(skills);
  it("honours articles and alternative wording", () => {
    for (const q of [
      "refactor checkout, skip the tests",
      "refactor checkout, no need for tests",
      "refactor checkout, don't need any tests",
      "refactor checkout but leave out tests",
    ]) {
      const out = index.exclusions(q);
      expect([...out.ids]).toContain(skills[1].id);
      expect([...out.ids]).not.toContain(skills[2].id);
      expect(out.text).not.toMatch(/\btests\b/);
    }
  });
  it("does not exclude the thing being worked on", () => {
    const out = index.exclusions("i don't want the site to feel slow");
    expect(out.ids.size).toBe(0);
    expect(out.text).toContain("site");
  });
});

it("drops repeated fields before any result to fit the reply", () => {
  const reply = {
    results: [1, 2, 3].map((i) => ({
      id: "o/r/" + i,
      source: "o".repeat(120),
    })),
    uncovered: ["g".repeat(60)],
  };
  const out = fit(reply, (text) => text.length);
  expect(out.results).toHaveLength(3);
  expect(out.results[0]).not.toHaveProperty("source");
  expect(reply.results[0].source).toBeDefined();
});

describe("router replies", () => {
  it("tries technical vocabulary only when the request finds nothing", async () => {
    const seo = {
      ...f[1],
      name: "seo-audit",
      description: "seo search engine ranking audit",
    };
    const router = new Router([f[0], seo]);
    const said = "nobody finds my florist page on google";
    expect((await router.find(said)).results[0]?.id).toBe(seo.id);
    // A match for the words as written is never replaced.
    const literal = {
      ...f[2],
      name: "florist-google-page",
      description: "nobody finds florist google page",
    };
    const both = new Router([literal, seo]);
    expect((await both.find(said)).results[0]?.id).toBe(literal.id);
  });
  it("names the source and the goals nothing covers", async () => {
    const reply = await new Router(f).find("keyword1 and then qqqzzz vvvxxx");
    expect(reply.results[0]).toMatchObject({
      id: f[1].id,
      source: "test/repo",
    });
    expect(reply.uncovered).toEqual(["qqqzzz vvvxxx"]);
  });
  it("omits uncovered when every goal has a match", async () => {
    const reply = await new Router(f).find("keyword1 and then keyword2");
    expect(reply.results).toHaveLength(2);
    expect(reply.uncovered).toBeUndefined();
  });
  it("asks for detail instead of guessing", async () => {
    const reply = await new Router(f).find("make it better");
    expect(reply.results).toEqual([]);
    expect(reply.tip).toMatch(/what you are working on/i);
  });
  it("never returns the same guide name twice", async () => {
    const twin = { ...f[1], name: f[0].name, description: f[0].description };
    const reply = await new Router([f[0], twin]).find("fixture");
    expect(reply.results).toHaveLength(1);
  });
});
