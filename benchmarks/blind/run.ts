import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { Store } from "../../packages/core/src/store";
import { digest, order, decode, summarize, type Case } from "./review";
const dir = "benchmarks/blind/";
function frozen(path: string, checksum: string) {
  const data = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  assert.equal(digest(data), checksum, "changed snapshot input " + path);
  return data;
}
const source = frozen(
  "benchmarks/routing.jsonl",
  "2ab77eb7bf09762cb545ebe3cec1aa4277f3232be90a9d2883f4a8fa9a5f335e",
)
  .trim()
  .split("\n");
const snapshot = frozen(
  dir + "snapshot.jsonl",
  "36f23f81b0d932d42b441f0c07700c2d330886ed4d20cbe916ffd82a397eb09a",
)
  .trim()
  .split("\n");
assert.equal(source.length, snapshot.length);
const rows: Case[] = source.map((s, i) => ({
  ...JSON.parse(s),
  ...JSON.parse(snapshot[i]),
}));
for (const row of rows) {
  assert(!row.id || row.choices.includes(row.id));
  assert(
    row.picks.length <= 3 &&
      new Set(row.picks).size === row.picks.length &&
      row.picks.every((n) => Number.isInteger(n) && n >= 0 && n < 4),
  );
}
const mode = process.argv[2] ?? "score";
if (mode === "score") {
  const paths = process.argv.slice(3);
  assert(paths.length === 0 || paths.length === 2);
  const a = paths.length
    ? readFileSync(paths[0], "utf8")
    : frozen(
        dir + "A.tsv",
        "ce38dae362e216adcd6b4a6bca929ebc9f38b026c290b9cc1c5ad51e8bb035d7",
      );
  const b = paths.length
    ? readFileSync(paths[1], "utf8")
    : frozen(
        dir + "B.tsv",
        "1b9c0fd720b26faf0488da99f2ca4d4861992a009c00f87644c316521a41ebff",
      );
  console.log(
    JSON.stringify(
      summarize(rows, decode(rows, "A", a), decode(rows, "B", b)),
      null,
      2,
    ),
  );
} else if (mode === "packet" || mode === "verify") {
  const store = new Store(resolve("catalog/build"), () => false);
  const guides = new Map(store.visible().map((s) => [s.id, s]));
  const target = "catalog/.work/blind/";
  mkdirSync(target, { recursive: true });
  const hashes = {
    A: "97b71482b11d8bcb106770c3acf89ddccd9533482e408d0113b48e33a6c87c02",
    B: "ff17669152f9f67539a41ba956150189fa86d1008f64f8a1f7d6c91096f167f8",
  };
  for (const side of ["A", "B"] as const) {
    const text =
      order(rows, side)
        .map(({ task, choices }, i) =>
          JSON.stringify([
            i + 1,
            task,
            ...choices.map((id) => {
              const s = guides.get(id)!;
              return s.name + " — " + s.description;
            }),
          ]),
        )
        .join("\n") + "\n";
    assert.equal(digest(text), hashes[side], "packet drift");
    if (mode === "packet") writeFileSync(target + side + ".jsonl", text);
  }
  if (mode === "verify") {
    const { router, model } = await store.router(resolve("dist"));
    assert(model && router.adaptive?.ranker);
    try {
      for (const r of rows)
        assert.deepEqual(
          (await router.find(r.task)).results.map((x) => x.id),
          r.picks.map((i) => r.choices[i]),
        );
    } finally {
      await model.close();
    }
  }
  console.log(mode, rows.length, "cases");
} else throw Error("Use packet | verify | score [A.tsv B.tsv]");
