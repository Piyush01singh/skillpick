// Fits how light search mixes its three signals, and when it stays silent.
//
//   tsx scripts/lexicon/fit.ts <folder>
//
// Fits on reserved catalog slot 0 and public everyday questions, then reports on
// slot 2, which took no part. Copy the printed numbers into `light` in
// packages/core/src/lexicon.ts.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { normalizeQuery } from "../../packages/core/src/evidence";
import { Lexicon, LightIndex } from "../../packages/core/src/lexicon";
import { index, options } from "../../packages/core/src/router";
import { Store } from "../../packages/core/src/store";
import { Vocabulary } from "../../packages/core/src/vocabulary";

const folder = process.argv[2];
if (!folder) throw Error("usage: <folder>");
const store = new Store(resolve("catalog/build"), () => false);
const all = store.data.skills,
  skills = store.visible();
const place = new Map(skills.map((s, i) => [s.id, i]));
const data = JSON.parse(
  readFileSync(join(folder, "lexicon-data.json"), "utf8"),
);
const light = new LightIndex(
  new Lexicon(readFileSync("packages/core/lexicon.bin")),
  skills,
  new Vocabulary(readFileSync("packages/core/vocabulary.bin"), all),
  index(all),
  options.tokenize,
);
type Row = {
  signals: ReturnType<LightIndex["signals"]>;
  x: Float64Array;
  gold: number;
};
const read = (task: string, gold = -1): Row => {
  const signals = light.signals(normalizeQuery(task.toLowerCase()), skills);
  const { list } = signals;
  const x = new Float64Array(3 * list.length);
  list.forEach((s, i) => {
    x[3 * i] = s.meaning;
    x[3 * i + 1] = s.vocabulary;
    x[3 * i + 2] = s.keyword;
  });
  return { signals, x, gold };
};
const slot = (name: "slot0" | "slot2") =>
  all.flatMap((s, i) =>
    place.has(s.id) ? [read(data.catalog[i][name], place.get(s.id))] : [],
  );
const fitting = slot("slot0"),
  checking = slot("slot2");
// People also type a few words. Shorten a share of both kinds the same way.
const short = (t: string, i: number) =>
  t
    .replace(/[.?!]+$/, "")
    .split(/\s+/)
    .slice(0, 3 + (i % 5))
    .join(" ");
const questions: string[] = data.unrelated.filter(
  (_: string, i: number) => i % 5 === 0,
);
const everyday = questions.map((t) => read(t));
const briefBad = questions.map((t, i) => read(short(t, i)));
const briefGood = all.flatMap((s, i) =>
  place.has(s.id) ? [read(short(data.catalog[i].slot0, i))] : [],
);

const w = [16, 0.9, 0.05];
const unitOf = [10, 1, 0.1];
const scores = (r: Row) =>
  Array.from(
    { length: r.x.length / 3 },
    (_, i) => w[0] * r.x[3 * i] + w[1] * r.x[3 * i + 1] + w[2] * r.x[3 * i + 2],
  );
for (let step = 0; step < 400; step++) {
  const g = [0, 0, 0];
  for (const r of fitting) {
    const s = scores(r),
      top = Math.max(...s),
      e = s.map((v) => Math.exp(v - top)),
      total = e.reduce((a, b) => a + b, 0);
    for (let k = 0; k < 3; k++) {
      let mean = 0;
      for (let i = 0; i < e.length; i++)
        mean += (e[i] / total) * r.x[3 * i + k];
      g[k] += (r.x[3 * r.gold + k] - mean) / fitting.length;
    }
  }
  for (let k = 0; k < 3; k++) w[k] += 0.5 * unitOf[k] ** 2 * g[k];
}
w[2] = Math.max(0, w[2]);
console.log(
  "weights",
  w.map((x) => +x.toFixed(4)),
);

const mix = { meaning: w[0], vocabulary: w[1], keyword: w[2] };
const FLOOR = 0.34;
const close = (r: Row) => LightIndex.evidence(r.signals, mix).closest >= FLOOR;
const summary = (r: Row) => LightIndex.evidence(r.signals, mix).facts;
const good = [...fitting, ...briefGood].filter(close).map(summary),
  bad = [...everyday, ...briefBad].filter(close).map(summary);
const rows = [...good, ...bad];
const facts = rows[0].map((_, k) => k);
const mean = facts.map((k) => rows.reduce((n, r) => n + r[k], 0) / rows.length);
const sd = facts.map((k) =>
  Math.sqrt(rows.reduce((n, r) => n + (r[k] - mean[k]) ** 2, 0) / rows.length),
);
const v = facts.map(() => 0);
let offset = 0;
const logit = (r: number[]) =>
  offset + facts.reduce((n, k) => n + (v[k] * (r[k] - mean[k])) / sd[k], 0);
for (let step = 0; step < 6000; step++) {
  const g = facts.map(() => 0);
  let g0 = 0;
  for (const [list, y] of [
    [good, 1],
    [bad, 0],
  ] as const)
    for (const r of list) {
      const d = (y - 1 / (1 + Math.exp(-logit(r)))) / (2 * list.length);
      for (const k of facts) g[k] += (d * (r[k] - mean[k])) / sd[k];
      g0 += d;
    }
  for (const k of facts) v[k] += 1.5 * g[k];
  offset += 1.5 * g0;
}
const raw = facts.map((k) => v[k] / sd[k]);
const bias = offset - raw.reduce((n, x, k) => n + x * mean[k], 0);
const rank = (r: Row) => {
  const s = scores(r);
  return s.filter((x) => x > s[r.gold]).length;
};
const share = (n: number, of: number) => ((100 * n) / of).toFixed(1);
console.log(
  "gate",
  raw.map((x) => +x.toFixed(4)),
  "bias",
  bias.toFixed(3),
);
const limits = bad.map(logit).sort((a, b) => b - a);
const asked = everyday.length + briefBad.length;
for (const pass of [0.01, 0.02, 0.03, 0.05, 0.08]) {
  const at = limits[Math.floor(pass * asked)];
  const kept = checking.filter((r) => close(r) && logit(summary(r)) > at);
  console.log(
    `everyday questions answered ${100 * pass}%: bias ${(bias - at).toFixed(3)}, slot 2 answered`,
    share(kept.length, checking.length),
    "first",
    share(kept.filter((r) => rank(r) < 1).length, checking.length),
    "top three",
    share(kept.filter((r) => rank(r) < 3).length, checking.length),
  );
}
