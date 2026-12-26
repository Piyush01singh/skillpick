// Offline experiment only. Never exports trained weights or reads slot 1 as a query.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { Store } from "../packages/core/src/store";
import { normalizeQuery } from "../packages/core/src/evidence";
import { splitExamples } from "../packages/core/src/intents";
import {
  isDetailed,
  rankDetailed,
  type CandidateSignals,
} from "../packages/core/src/ranker";
import {
  assertUnseen,
  checkTrainingOverlap,
  fingerprintCorpus,
} from "./independence";

const store = new Store(resolve("catalog/build"), () => false);
const skills = store.visible();
const dir = "catalog/.work/evals/done/";
const labels = new Map<string, string[]>();
for (const f of readdirSync(dir)
  .sort()
  .filter((x) => /^batch-\d{3}\.json$/.test(x)))
  for (const row of JSON.parse(readFileSync(dir + f, "utf8")).results) {
    assert(!labels.has(row.id));
    labels.set(row.id, row.should_trigger);
  }

// Group transitive shared names and families before drawing prompts.
const parent = new Map<string, string>();
function root(x: string): string {
  const p = parent.get(x);
  return p ? root(p) : x;
}
for (const s of skills) {
  const a = root("family/" + s.family),
    b = root("name/" + s.name);
  if (a !== b) parent.set(a < b ? b : a, a < b ? a : b);
}
const hold = new Set(
  skills
    .filter(
      (s) =>
        createHash("sha256")
          .update("pair-v1/" + root("family/" + s.family))
          .digest()[0] < 85,
    )
    .map((s) => s.id),
);
const rows = skills
  .map((s) => {
    const slot = hold.has(s.id) ? 2 : 0;
    return {
      id: s.id,
      slot,
      task: normalizeQuery(
        splitExamples(s.id, labels.get(s.id) ?? []).reserved[
          slot
        ].toLowerCase(),
      ),
    };
  })
  .filter((r) => isDetailed(r.task));
const train = rows.filter((r) => !r.slot),
  validation = rows.filter((r) => r.slot);
assert(train.length && validation.length);
assertUnseen(fingerprintCorpus(train.map((r) => r.task)), validation);
checkTrainingOverlap(rows);

const features = (c: CandidateSignals, n: number) => [
  c.intent,
  c.header,
  c.dense,
  c.best,
  c.first,
  c.support / Math.sqrt(Math.max(1, n)),
  c.capability,
  c.capWords,
  c.meaning ?? 0,
  c.name,
  c.exact,
];
const dot = (x: number[], y: number[]) =>
  x.reduce((s, v, i) => s + v * y[i], 0);
// Logistic loss on oriented winner-minus-rival pairs, RMS scaled using train only.
function fit(pairs: number[][]) {
  assert(pairs.length);
  const scale = pairs[0].map(
    (_, i) =>
      Math.sqrt(pairs.reduce((s, x) => s + x[i] ** 2, 0) / pairs.length) || 1,
  );
  const xs = pairs.map((x) => x.map((v, i) => v / scale[i]));
  let w = scale.map(() => 0);
  for (let epoch = 0; epoch < 200; epoch++) {
    const gradient = w.map((v) => -0.01 * v);
    for (const x of xs) {
      const p = 1 / (1 + Math.exp(dot(x, w))) / xs.length;
      for (let i = 0; i < w.length; i++) gradient[i] += p * x[i];
    }
    w = w.map((v, i) => v + 0.2 * gradient[i]);
  }
  return w.map((v, i) => v / scale[i]);
}
const bytes = readFileSync("catalog/build/vectors.f32");
const vectors = new Float32Array(
  bytes.buffer,
  bytes.byteOffset,
  bytes.byteLength / 4,
);
const { router, model } = await store.router(resolve("dist"));
const index = router.adaptive;
assert(index && model && index.lexicon);
async function candidates(task: string) {
  const { list, terms } = index!.candidates(
    task,
    await model!.embed(task),
    vectors,
    skills,
  );
  return rankDetailed(
    list.map((c) => c.signals),
    terms,
  ).order.map(([, i]) => ({
    id: list[i].s.id,
    x: features(list[i].signals, terms),
  }));
}
try {
  const pairs: number[][] = [];
  for (const { task, id } of train) {
    const list = await candidates(task);
    const target = list.find((c) => c.id === id);
    if (!target) continue;
    for (const rival of list
      .filter((c) => c.id !== id && !hold.has(c.id))
      .slice(0, 5))
      pairs.push(target.x.map((v, i) => v - rival.x[i]));
  }
  const weights = fit(pairs);
  let retrieved = 0,
    wins = 0,
    losses = 0;
  const base = { first: 0, three: 0 },
    pair = { first: 0, three: 0 };
  for (const { task, id } of validation) {
    const list = await candidates(task);
    const sorted = list
      .slice()
      .sort((a, b) => dot(b.x, weights) - dot(a.x, weights));
    retrieved += +list.some((c) => c.id === id);
    for (const [order, score] of [
      [list, base],
      [sorted, pair],
    ] as const) {
      score.first += +(order[0]?.id === id);
      score.three += +order.slice(0, 3).some((c) => c.id === id);
    }
    wins += +(list[0]?.id !== id && sorted[0]?.id === id);
    losses += +(list[0]?.id === id && sorted[0]?.id !== id);
  }
  console.log({
    train: train.length,
    pairs: pairs.length,
    validation: validation.length,
    retrieved,
    base,
    pair,
    wins,
    losses,
  });
} finally {
  await model.close();
}
