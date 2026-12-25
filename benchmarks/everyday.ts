// How often Skillpick answers a question no skill is for, such as "Who gave the
// United Nations the land in New York". The right reply is no match.
//
// everyday.jsonl holds 300 questions that people wrote for databricks-dolly-15k
// (CC BY-SA 3.0, huggingface.co/datasets/databricks/databricks-dolly-15k),
// drawn by hash after dropping any that mention software, writing or business.
// No training script may read them.
//
// Usage: tsx benchmarks/everyday.ts [--light] [--list]
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Store } from "../packages/core/src/store";

const tasks = readFileSync("benchmarks/everyday.jsonl", "utf8")
  .trim()
  .split(/\r?\n/)
  .map((l) => JSON.parse(l).task as string);
const light = process.argv.includes("--light");
const store = new Store(resolve("catalog/build"), () => false);
const { router, model } = await store.router(resolve("dist"), { light });
if (!light) assert.ok(model, "Hybrid runtime required");
let answered = 0;
try {
  for (const task of tasks) {
    const { results } = await router.find(task);
    if (!results.length) continue;
    answered++;
    if (process.argv.includes("--list"))
      console.log(results[0].confidence, results[0].name, "|", task);
  }
  console.log(
    JSON.stringify({
      tasks: tasks.length,
      answered,
      percent: +((100 * answered) / tasks.length).toFixed(1),
    }),
  );
} finally {
  await model?.close();
}
