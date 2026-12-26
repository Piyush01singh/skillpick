// Development measurements for tuning the router. Reads only sets that may
// inform changes: reserved catalog slots 0 and 2, the public suites and the
// generated in-repo suites. It never opens benchmarks/frozen or the
// catalog-holdout slot, and its numbers are not accuracy claims.
//
// Usage: tsx benchmarks/dev.ts [--light] [slot0|slot2|composed|public|generated ...]
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { Store } from "../packages/core/src/store";
import { splitExamples } from "../packages/core/src/intents";
import { guideForBrief } from "../packages/core/src/brief";

type Row = {
  task: string;
  id?: string;
  name?: string;
  accept?: string[];
  goals?: string[][];
};
const jsonl = (name: string): Row[] =>
  readFileSync("benchmarks/" + name + ".jsonl", "utf8")
    .trim()
    .split(/\r?\n/)
    .map((line) => JSON.parse(line));
const store = new Store(resolve("catalog/build"), () => false);
const visible = store.visible();

function slot(n: 0 | 2): Row[] {
  const dir = "catalog/.work/evals/done/";
  const labels = new Map<string, string[]>();
  for (const f of readdirSync(dir).filter((f) => /^batch-\d{3}\.json$/.test(f)))
    for (const r of JSON.parse(readFileSync(dir + f, "utf8")).results)
      labels.set(r.id, r.should_trigger);
  return visible.map((s) => ({
    id: s.id,
    task: splitExamples(s.id, labels.get(s.id) ?? []).reserved[n],
  }));
}
// Requests composed from reserved prompts of unrelated skills, so each goal has
// one known answer and no phrasing is written by hand.
function composed(): Row[] {
  const rows = slot(2).map((x) => ({
    id: x.id!,
    task: x.task.replace(/[.?!]+$/, ""),
  }));
  const lower = (s: string) => s[0].toLowerCase() + s.slice(1);
  const out: Row[] = [];
  for (let i = 0; i < 240; i++) {
    const [a, b, c] = [0, 389, 778].map((k) => rows[(i * 7 + k) % rows.length]);
    out.push(
      i % 2
        ? {
            task: `${a.task}, then ${lower(b.task)}, and finally ${lower(c.task)}`,
            goals: [[a.id], [b.id], [c.id]],
          }
        : {
            task: `${a.task}. Then ${lower(b.task)}`,
            goals: [[a.id], [b.id]],
          },
    );
  }
  return out;
}
const groups: Record<string, () => Record<string, Row[]>> = {
  slot0: () => ({ slot0: slot(0) }),
  slot2: () => ({ slot2: slot(2) }),
  composed: () => ({
    pairs: composed().filter((x) => x.goals!.length === 2),
    triples: composed().filter((x) => x.goals!.length === 3),
  }),
  public: () => ({
    routing: jsonl("routing"),
    generalization: jsonl("generalization"),
    breadth: jsonl("breadth"),
  }),
  generated: () => ({
    positives: jsonl("independent/positives"),
    negatives: jsonl("independent/negatives"),
    website: jsonl("independent/website-suite"),
    multi: jsonl("independent/multi-intent"),
    typos: jsonl("independent/typos"),
  }),
};
const chosen = process.argv.slice(2).filter((x) => x in groups);
const light = process.argv.includes("--light");
const audit = process.argv.includes("--audit");
if (audit && (light || chosen.length !== 1 || chosen[0] !== "slot0"))
  throw Error("Use slot0 --audit with the hybrid router");
const { router, model } = await store.router(resolve("dist"), { light });
if (!light && !model) throw Error("Hybrid models required");
const pct = (a: number, b: number) => +((100 * a) / Math.max(1, b)).toFixed(2);
try {
  // A request can run several searches. Count a candidate in any of them.
  const pool = new Set<string>();
  const misses: { key: string; stage: string; expected: string; picked?: string }[] = [];
  if (audit) {
    if (!router.adaptive?.ranker) throw Error("Audit requires the learned ranker");
    router.adaptive.trace = (_, { list }) => {
      for (const { s } of list) pool.add(s.id);
    };
  }
  for (const group of chosen.length ? chosen : Object.keys(groups))
    for (const [name, rows] of Object.entries(groups[group]())) {
      let positives = 0,
        answered = 0,
        first = 0,
        three = 0,
        unrelated = 0,
        falseHits = 0,
        goals = 0,
        covered = 0,
        // Requests a hand-written brief rule matches, and how those fare.
        briefs = 0,
        briefFirst = 0,
        briefThree = 0;
      for (const x of rows) {
        if (audit) pool.clear();
        const { results } = await router.find(x.task);
        if (audit && x.id && results[0]?.id !== x.id) {
          const stage = results.some((r) => r.id === x.id)
            ? "alternative"
            : !pool.has(x.id)
              ? "absent"
              : results.length ? "hidden" : "abstained";
          misses.push({
            key: createHash("sha256").update("audit-v1/" + x.id).digest("hex"),
            stage,
            expected: x.id,
            picked: results[0]?.id,
          });
        }
        if (x.goals) {
          goals += x.goals.length;
          covered += x.goals.filter((g) =>
            results.some((r) => g.includes(r.name) || g.includes(r.id)),
          ).length;
          continue;
        }
        if (!x.id && !x.name && !x.accept?.length) {
          unrelated++;
          if (results.length) falseHits++;
          continue;
        }
        const ok = (r?: { id: string; name: string }) =>
          !!r &&
          (x.accept
            ? x.accept.includes(r.name)
            : x.id
              ? r.id === x.id
              : r.name === x.name);
        positives++;
        if (results.length) answered++;
        if (ok(results[0])) first++;
        if (results.some(ok)) three++;
        if (guideForBrief(visible, x.task.toLowerCase(), () => true)) {
          briefs++;
          if (ok(results[0])) briefFirst++;
          if (results.some(ok)) briefThree++;
        }
      }
      console.log(
        name.padEnd(15),
        JSON.stringify(
          goals
            ? { tasks: rows.length, goalCoverage: pct(covered, goals) }
            : {
                positives,
                precision: pct(first, answered),
                hit1: pct(first, positives),
                hit3: pct(three, positives),
                unrelated: falseHits + "/" + unrelated,
                brief: briefs + ": " + briefFirst + "/" + briefThree,
              },
        ),
      );
    }
  if (audit) {
    misses.sort((a, b) => a.key.localeCompare(b.key));
    console.log(JSON.stringify({ misses: misses.length, sample: misses.slice(0, 100) }));
  }
} finally {
  await model?.close();
}
