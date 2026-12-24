import { checkTrainingOverlap } from "./independence";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { z } from "zod";
import { Store } from "../packages/core/src/store";

// Several publishers may offer the same guide. Score this suite by acceptable
// public names, independently of the strict ID-based routing evaluation.
const store = new Store(resolve("catalog/build"), () => false);
const names = new Set(store.visible().map((s) => s.name));
const row = z.object({
  task: z.string().trim().min(1),
  accept: z.array(
    z.string().refine((name) => names.has(name), "Unknown guide"),
  ),
});
const rows = readFileSync("benchmarks/breadth.jsonl", "utf8")
  .trim()
  .split(/\r?\n/)
  .map((line) => row.parse(JSON.parse(line)));
assert.equal(new Set(rows.map((x) => x.task.toLowerCase())).size, rows.length);
checkTrainingOverlap(rows);
const positives = rows.filter((x) => x.accept.length).length;
const negatives = rows.length - positives;
assert.ok(positives >= 20 && negatives >= 10);
const { router, model } = await store.router(resolve("dist"));
const light = await store.router(resolve("dist"), { light: true });
assert.ok(model, "The breadth check needs the local models");
try {
  for (const r of [router, light.router]) {
    const hybrid = r === router;
    let first = 0,
      three = 0,
      falseHits = 0;
    for (const { task, accept } of rows) {
      const reply = await r.find(task);
      assert.equal(reply.engine, hybrid ? "hybrid" : "keyword-only");
      const picks = reply.results.map((x) => x.name);
      if (accept.length) {
        first += Number(accept.includes(picks[0]));
        three += Number(picks.some((n) => accept.includes(n)));
      } else falseHits += Number(picks.length > 0);
      if (accept.length ? !accept.includes(picks[0]) : picks.length)
        console.log({ task, accept, picks });
    }
    console.log({ hybrid, first, three, positives, falseHits, negatives });
    if (
      first / positives < 0.9 ||
      three / positives < 0.95 ||
      falseHits > 0
    )
      process.exitCode = 1;
  }
} finally {
  await model.close();
}
