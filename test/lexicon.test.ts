import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { Lexicon, LightIndex, dot } from "../packages/core/src/lexicon";
import { Router, index, options } from "../packages/core/src/router";
import { Vocabulary, encodeVocabulary } from "../packages/core/src/vocabulary";
import type { SkillRecord } from "../packages/core/src/schema";
import { fixtures } from "./fixtures/catalog";

const file = readFileSync("packages/core/lexicon.bin");
const lexicon = new Lexicon(file);
const skill = (name: string, description: string): SkillRecord => ({
  ...fixtures[0],
  id: "test/repo/" + name,
  name,
  description,
  family: name,
  triggers: [],
  anti_triggers: [],
  next: [],
  pairs_with: [],
  conflicts_with: [],
  supersedes: [],
});
const real = [
  skill(
    "ledger-reconciliation",
    "Match bank statements against accounting records and find missing payments.",
  ),
  skill(
    "query-tuning",
    "Optimize slow PostgreSQL queries with indexes and execution plans.",
  ),
  skill(
    "screen-reader-audit",
    "Check web pages for accessibility problems with assistive technology.",
  ),
  skill(
    "container-hardening",
    "Reduce the attack surface of Docker images and running containers.",
  ),
];
// Unrelated entries give words the rarity they have in the full catalog.
const skills = [...real, ...fixtures];
const prompts = [
  ["reconcile invoices with bank payments"],
  ["speed up a slow database query", "postgres query takes forever"],
  ["is my site usable with a screen reader", "accessibility check"],
  ["lock down our docker containers", "secure container image"],
];
const bm = index(skills);
const light = new LightIndex(
  lexicon,
  skills,
  new Vocabulary(
    encodeVocabulary(
      skills,
      skills.map((_, i) => prompts[i] ?? []),
    ),
    skills,
  ),
  bm,
  options.tokenize,
);
const router = new Router(
  skills,
  bm,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  light,
);
const plain = new Router(skills);

it("splits text like the tokenizer its vectors came from", () => {
  const same = (a: string, b: string) =>
    expect(lexicon.tokenize(a)).toEqual(lexicon.tokenize(b));
  same("Café  RÉSUMÉ", "cafe resume");
  same("don't", "don ' t");
  expect(lexicon.tokenize("postgresql").length).toBeGreaterThan(1);
  expect(lexicon.tokenize("")).toEqual([]);
  expect(lexicon.tokenize("x".repeat(101))).toEqual([]);
  expect(lexicon.tokenize("word ".repeat(900))).toHaveLength(200);
});

it("places texts with one meaning together and never returns bad numbers", () => {
  const near = dot(
    lexicon.embed("make my website usable for blind people"),
    lexicon.skill(skills[2]),
  );
  const far = dot(
    lexicon.embed("make my website usable for blind people"),
    lexicon.skill(skills[0]),
  );
  expect(near).toBeGreaterThan(far + 0.1);
  expect([...lexicon.embed("")].every((x) => x === 0)).toBe(true);
});

it("finds a guide that keywords miss", async () => {
  const task = "which customer payments never arrived in our bank account";
  expect((await plain.find(task)).results).toEqual([]);
  const { results, engine } = await router.find(task);
  expect(results[0]?.name).toBe("ledger-reconciliation");
  expect(engine).toBe("keyword-only");
});

it("stays silent on everyday questions", async () => {
  for (const task of [
    "Who was the first person to climb Mount Everest?",
    "Suggest a name for my pet rabbit",
    "How do I fold a fitted sheet",
    "zzxqj qqwv",
  ])
    expect((await router.find(task)).results, task).toEqual([]);
});

it("lets a guide the request names lead", async () => {
  const { results } = await router.find("best practices for container hardening");
  expect(results[0].name).toBe("container-hardening");
});

it("still honours blocked guides and exclusions", async () => {
  const task = "find slow postgresql queries and speed them up";
  expect((await router.find(task)).results[0].name).toBe("query-tuning");
  const blocked = await router.find(task, {
    blocked: ["test/repo/query-tuning"],
  });
  expect(blocked.results.map((x) => x.name)).not.toContain("query-tuning");
});

it("refuses a damaged file", () => {
  expect(() => new Lexicon(Buffer.from("nope"))).toThrow("Invalid lexicon");
  expect(() => new Lexicon(file.subarray(0, file.length - 1))).toThrow(
    "Invalid lexicon",
  );
});
