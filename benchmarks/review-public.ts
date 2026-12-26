// Public review only. No changes to routing.jsonl or release gates.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { Store } from "../packages/core/src/store";
import {
  sample,
  reviewCases,
  scoreReview,
  type Question,
  type Decision,
  type Snapshot,
} from "./review";

function read<T>(path: string): T[] {
  return readFileSync(path, "utf8")
    .trim()
    .split(/\r?\n/)
    .map((line) => JSON.parse(line));
}
const positives = read<Question>("benchmarks/routing.jsonl").filter(
  (r) => r.id,
);
const snapshot = read<Snapshot>("benchmarks/review-snapshot.jsonl");
const cases = reviewCases(positives, snapshot);
const [mode, ...paths] = process.argv.slice(2);
if (mode === "packet" || mode === "verify") {
  const store = new Store(resolve("catalog/build"), () => false);
  const known = new Map(store.visible().map((s) => [s.id, s]));
  for (const c of cases)
    for (const id of c.choices) assert(known.has(id), "guide unavailable");
  if (mode === "packet") {
    for (const { key, task, choices } of cases) {
      console.log(
        JSON.stringify({
          key,
          task,
          choices: choices.map((id) => {
            const { name, description } = known.get(id)!;
            return { id, name, description };
          }),
          accept: [],
          reason: "",
        }),
      );
    }
  } else {
    const { model, router } = await store.router(resolve("dist"));
    assert(model && router.adaptive?.ranker);
    try {
      const rows = [];
      for (const q of positives)
        rows.push({
          ...q,
          picks: (await router.find(q.task)).results.map((x) => x.id),
        });
      assert.deepEqual(sample(rows), snapshot);
      console.log("Reproduced", cases.length, "cases");
    } finally {
      await model.close();
    }
  }
} else if (mode === "score" && paths.length <= 2) {
  const reviews = (paths.length ? paths : ["benchmarks/review-self.jsonl"]).map(
    (path) => {
      const decisions = read<Decision>(path);
      console.log(JSON.stringify({ path, ...scoreReview(cases, decisions) }));
      return new Map(decisions.map((d) => [d.key, d.accept.slice().sort()]));
    },
  );
  if (reviews.length === 2) {
    const disagreements = cases
      .filter(
        (c) =>
          JSON.stringify(reviews[0].get(c.key)) !==
          JSON.stringify(reviews[1].get(c.key)),
      )
      .map((c) => c.key);
    console.log(
      JSON.stringify({
        exactSetAgreement: cases.length - disagreements.length,
        total: cases.length,
        disagreements,
      }),
    );
  }
} else throw Error("Use packet | verify | score [review.jsonl [other.jsonl]]");
