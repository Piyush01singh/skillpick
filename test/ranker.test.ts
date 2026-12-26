import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  candidateFeatures,
  featurize,
  isDetailed,
  parseRanker,
  queryFeatures,
  rankCandidates,
  rankDetailed,
  type CandidateSignals,
} from "../packages/core/src/ranker";


const shipped = readFileSync("packages/core/ranker.json", "utf8");
const signal = (o: Partial<CandidateSignals>): CandidateSignals => ({
  score: 0.8,
  header: 0.6,
  dense: 0.6,
  first: 0.1,
  best: 0.1,
  intent: 0.6,
  support: 2,
  capability: 0,
  capWords: 0,
  name: 0,
  exact: 0,
  linked: false,
  ...o,
});

test("shipped ranker weights validate and use only known features", () => {
  const w = parseRanker(shipped);
  expect(w).toBeDefined();
  expect(w!.stage1.features).toEqual([...candidateFeatures]);
  expect(w!.stage1.query).toEqual([...queryFeatures]);
  expect(w!.answer).toBeGreaterThan(0);
  expect(w!.alternative).toBeLessThanOrEqual(w!.answer);
});

test("corrupt or incompatible ranker files are rejected, never trusted", () => {
  const w = JSON.parse(shipped);
  expect(parseRanker("not json")).toBeUndefined();
  expect(parseRanker("{}")).toBeUndefined();
  expect(parseRanker(JSON.stringify({ ...w, version: 1 }))).toBeUndefined();
  expect(parseRanker(JSON.stringify({ ...w, answer: 2 }))).toBeUndefined();
  expect(parseRanker(JSON.stringify({ ...w, suppress: 0 }))).toBeUndefined();
  const badFeature = structuredClone(w);
  badFeature.stage1.features[0] = "prompt_text";
  expect(parseRanker(JSON.stringify(badFeature))).toBeUndefined();
  const nan = structuredClone(w);
  nan.stage1.w1[0][0] = null;
  expect(parseRanker(JSON.stringify(nan))).toBeUndefined();
  const shape = structuredClone(w);
  shape.stage1.w1.pop();
  expect(parseRanker(JSON.stringify(shape))).toBeUndefined();
});

test("ranking is deterministic, normalized and prefers stronger evidence", () => {
  const w = parseRanker(shipped)!;
  const list = [
    signal({ intent: 0.55, dense: 0.55, score: 0.7 }),
    signal({ intent: 0.86, dense: 0.74, score: 1.3, support: 14, best: 0.4 }),
    signal({ intent: 0.6, dense: 0.58, score: 0.8 }),
  ];
  const a = rankCandidates(w, list, 6),
    b = rankCandidates(w, list, 6);
  expect(a).toEqual(b);
  expect(a[0][1]).toBe(1);
  const total = a.reduce((s, [p]) => s + p, 0);
  expect(total).toBeGreaterThan(0);
  expect(total).toBeLessThanOrEqual(1 + 1e-9);
});

test("featurize emits every declared feature as a finite number", () => {
  const { rows, query } = featurize([signal({}), signal({ support: 0 })], 0);
  for (const r of rows)
    for (const f of candidateFeatures) expect(Number.isFinite(r[f])).toBe(true);
  for (const f of queryFeatures) expect(Number.isFinite(query[f])).toBe(true);
});

test("only requests of twelve words or more use the detailed score", () => {
  expect(isDetailed("optimize slow postgres queries")).toBe(false);
  expect(isDetailed("a b c d e f g h i j k")).toBe(false);
  expect(isDetailed("a b c d e f g h i j k l")).toBe(true);
});

test("the detailed score weighs the retrieval signals together", () => {
  const { order, weak } = rankDetailed(
    [
      signal({ intent: 0.7 }),
      // Slightly further from the learned goal, but every other signal agrees.
      signal({ intent: 0.68, dense: 0.75, header: 0.7, support: 12, best: 0.4 }),
      signal({ intent: 0.5 }),
    ],
    9,
  );
  expect(order.map(([, i]) => i)).toEqual([1, 0, 2]);
  expect(order.reduce((sum, [p]) => sum + p, 0)).toBeCloseTo(1);
  expect(weak).toBe(false);
});

test("detailed ranking requires corroborating terms to reward capability coverage", () => {
  const broad = signal({ header: 0.7 });
  const specific = signal({ capability: 0.6, capWords: 2 });
  expect(rankDetailed([broad, specific], 8).order[0][1]).toBe(0);
  const matched = { ...specific, capWords: 3 };
  expect(rankDetailed([broad, matched], 8).order[0][1]).toBe(1);
  expect(rankDetailed([matched, broad], 8).order[0][1]).toBe(0);
});

test("capability coverage does not change the detailed abstention floor", () => {
  const far = signal({ intent: 0.67, capability: 1.5, capWords: 4 });
  expect(rankDetailed([far], 8).weak).toBe(true);
  expect(rankDetailed([signal({ intent: 0.75 })], 8).weak).toBe(false);
});

test("word vectors order close guides but cannot make a distant one count", () => {
  const near = signal({ intent: 0.7 });
  const { order } = rankDetailed([near, { ...near, meaning: 0.6 }], 9);
  expect(order[0][1]).toBe(1);
  const far = signal({ intent: 0.5, dense: 0.5, header: 0.45, support: 0, best: 0 });
  expect(rankDetailed([{ ...far, meaning: 1 }], 14).weak).toBe(true);
});

test("a detailed request with only distant guides is reported as weak", () => {
  const far = signal({ intent: 0.5, dense: 0.5, header: 0.45, support: 0, best: 0 });
  expect(rankDetailed([far, far], 14).weak).toBe(true);
  expect(rankDetailed([], 14)).toEqual({ weak: true, order: [] });
});
