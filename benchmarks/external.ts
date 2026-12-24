// Tasks written by an outside project. SkillRet (arXiv 2605.05726, Apache-2.0,
// huggingface.co/datasets/ThakiCloud/SKILLRET) labels requests against public
// skills. external.jsonl holds each of its single-skill requests whose skill is
// also in this catalog. Skillpick's authors wrote neither tasks nor labels, and
// no training script may read them.
//
// The tasks are model-written. The label is one exact ID, so a close guide from
// another repository counts as a miss; `byName` accepts the same name.
//
// Usage: tsx benchmarks/external.ts [--light]
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Store } from "../packages/core/src/store";

const rows = readFileSync("benchmarks/external.jsonl", "utf8")
  .trim()
  .split(/\r?\n/)
  .map((l) => JSON.parse(l) as { task: string; id: string; name: string });
const store = new Store(resolve("catalog/build"), () => false);
const light = process.argv.includes("--light");
const loaded = await store.router(resolve("dist"), { light });
if (!light) assert.ok(loaded.model, "Hybrid runtime required");
let answered = 0,
  first = 0,
  three = 0,
  byName = 0;
try {
  for (const x of rows) {
    const { results } = await loaded.router.find(x.task);
    if (results.length) answered++;
    if (results[0]?.id === x.id) first++;
    if (results.some((r) => r.id === x.id)) three++;
    if (results.some((r) => r.name === x.name)) byName++;
  }
  const pct = (n: number, of = rows.length) => +((100 * n) / of).toFixed(2);
  console.log(
    JSON.stringify({
      tasks: rows.length,
      skills: new Set(rows.map((x) => x.id)).size,
      answered: pct(answered),
      hit1: pct(first),
      precision: pct(first, Math.max(1, answered)),
      hit3: pct(three),
      byName: pct(byName),
    }),
  );
} finally {
  await loaded.model?.close();
}
