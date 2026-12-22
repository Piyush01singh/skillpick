// Merging of brief rules, ranked matches and goals. The ranker's answers are
// stubbed, and the prompts were written for these tests.
import { expect, it } from "vitest";
import { AdaptiveIndex } from "../packages/core/src/adaptive";
import { Router } from "../packages/core/src/router";
import { fixtures } from "./fixtures/catalog";

const names = [
  "frontend-design",
  "winery-tours",
  "zebra-guide",
  "yak-guide",
  "ibex-guide",
  "lynx-guide",
];
const skills = names.map((name, i) => ({
  ...fixtures[0],
  id: "test/skills/" + name,
  name,
  family: name,
  description: name.replace("-", " ") + " helper",
  triggers: [],
  conflicts_with: [],
  supersedes: [],
  next: [],
  pairs_with: [],
  chunk_ids: [String(i)],
}));
const chunks = skills.map((s) => ({ id: s.id, text: s.description }));
type Answer = { picks: [string, number][]; certainty: number };

function setup(answer: (q: string) => Answer) {
  const v = new Float32Array(384);
  v[0] = 1;
  const vectors = new Float32Array(384 * chunks.length);
  for (let i = 0; i < chunks.length; i++) vectors[i * 384] = 1;
  const index = new AdaptiveIndex(skills, chunks);
  index.rerank = async (q) => {
    const { picks, certainty } = answer(q);
    return Object.assign(
      new Map(picks.map(([name, p]) => ["test/skills/" + name, p] as const)),
      { certainty },
    );
  };
  const model = {
    embed: async () => v,
    rank: async () => 0,
    close: async () => {},
  };
  return new Router(
    skills,
    undefined,
    model,
    vectors,
    undefined,
    undefined,
    undefined,
    20,
    index,
  );
}
const found = async (router: Router, task: string) =>
  (await router.find(task)).results.map((x) => x.name);

it("fills the slots a brief rule leaves open", async () => {
  const router = setup(() => ({
    picks: [
      ["winery-tours", 0.9],
      ["yak-guide", 0.85],
      ["zebra-guide", 0.8],
    ],
    certainty: 0.4,
  }));
  const reply = await router.find("build a website for our vineyard");
  expect(reply.results.map((x) => x.name)).toEqual([
    "frontend-design",
    "winery-tours",
    "yak-guide",
  ]);
  expect(reply.results.map((x) => x.order)).toEqual([1, 2, 3]);
  const confidence = reply.results.map((x) => x.confidence);
  expect(confidence).toEqual([...confidence].sort((a, b) => b - a));
  expect(reply).not.toHaveProperty("certainty");
});

it("lets a specific guide lead a brief rule only when the ranker is sure", async () => {
  const at = (certainty: number) =>
    setup(() => ({ picks: [["winery-tours", 0.9]], certainty }));
  const task = "build a website for our vineyard";
  expect(await found(at(0.95), task)).toEqual([
    "winery-tours",
    "frontend-design",
  ]);
  expect(await found(at(0.8), task)).toEqual([
    "frontend-design",
    "winery-tours",
  ]);
});

it("still answers a brief when ranking finds nothing", async () => {
  const router = setup(() => ({ picks: [], certainty: 0 }));
  expect(await found(router, "build a website for our vineyard")).toEqual([
    "frontend-design",
  ]);
});

it("keeps the surest goals when a request has more parts than slots", async () => {
  const router = setup((q) => {
    const hit = (
      [
        ["zebra", 0.9],
        ["yak", 0.2],
        ["ibex", 0.8],
        ["lynx", 0.7],
      ] as const
    ).filter(([word]) => q.includes(word));
    // The whole request has no single answer, only its parts do.
    return hit.length === 1
      ? { picks: [[hit[0][0] + "-guide", 0.9]], certainty: hit[0][1] }
      : { picks: [], certainty: 0 };
  });
  const reply = await router.find(
    "review the zebra enclosure, then audit the yak barn, then write the ibex plan, finally monitor the lynx trail",
  );
  expect(reply.results.map((x) => x.name)).toEqual([
    "zebra-guide",
    "ibex-guide",
    "lynx-guide",
  ]);
  expect(reply.uncovered).toEqual(["audit the yak barn"]);
});

it("lets a specific guide lead a brief rule sooner in a detailed request", async () => {
  const at = (certainty: number) =>
    setup(() => ({ picks: [["winery-tours", 0.9]], certainty }));
  const task =
    "build a website for our vineyard where guests pick a tasting date and pay a deposit";
  expect((await found(at(0.6), task))[0]).toBe("winery-tours");
  expect((await found(at(0.3), task))[0]).toBe("frontend-design");
});

const pair = (whole: number) =>
  setup((q) => {
    const zebra = q.includes("zebra"),
      yak = q.includes("yak");
    if (zebra && yak) return { picks: [["ibex-guide", 0.7]], certainty: whole };
    return zebra
      ? { picks: [["zebra-guide", 0.9]], certainty: 0.8 }
      : { picks: [["yak-guide", 0.9]], certainty: 0.8 };
  });

it("leads with the whole request's guide when prose only looks like two goals", async () => {
  const task =
    "the zebra enclosure floods whenever it rains hard at night and fix whatever keeps the yak barn drains from clearing properly";
  expect((await found(pair(0.7), task))[0]).toBe("ibex-guide");
  expect((await found(pair(0.2), task))[0]).toBe("zebra-guide");
});

it("keeps the requested order when the wording lists steps", async () => {
  const task =
    "review the zebra enclosure drains before the winter rain, then audit the yak barn heating and lights";
  expect(await found(pair(0.7), task)).toEqual([
    "zebra-guide",
    "yak-guide",
    "ibex-guide",
  ]);
});
