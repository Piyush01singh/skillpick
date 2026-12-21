// Check an independently authored evaluation set before it is used as a gate.
// Reports counts and line numbers only; task text is never printed.
//
// tsx scripts/validate-eval.ts [--golden f] [--negatives f] [--catalog dir] [--encode dir]
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { z } from "zod";
import { Store } from "../packages/core/src/store";
import { assertUnseen, fingerprintCorpus } from "../benchmarks/independence";
import { validateSets } from "../benchmarks/metrics";
import { encodeSecret, limit } from "./eval-secrets";

export const minimum = { positives: 150, negatives: 50 };
const record = z.object({ task: z.string().trim().min(1) });
const labelled = record.extend({
  id: z.string().trim().min(1),
  family: z.string().trim().min(1),
});
export type Row = { file: string; line: number; value: any };

export function parseRows(file: string, text: string) {
  return text.split(/\r?\n/).flatMap((raw, i): Row[] => {
    if (!raw.trim()) return [];
    try {
      return [{ file, line: i + 1, value: JSON.parse(raw) }];
    } catch {
      throw Error("Malformed JSON at " + file + " line " + (i + 1));
    }
  });
}

/** Every committed prompt the implementation could have seen. */
export function seenTasks(root = "benchmarks") {
  const dirs = [root, join(root, "independent")];
  const frozen = join(root, "frozen");
  if (existsSync(frozen))
    dirs.push(...readdirSync(frozen).map((v) => join(frozen, v)));
  return dirs.flatMap((dir) =>
    !existsSync(dir)
      ? []
      : readdirSync(dir)
          .filter(
            (f) =>
              f.endsWith(".jsonl") &&
              !(dir === root && /^(golden|negatives)\.jsonl$/.test(f)),
          )
          .flatMap((f) =>
            parseRows(join(dir, f), readFileSync(join(dir, f), "utf8")),
          )
          .map((r) => r.value.task)
          .filter((t): t is string => typeof t === "string"),
  );
}

const words = (s: string) =>
  new Set(
    s
      .normalize("NFKC")
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? [],
  );
const same = (a: string) => fingerprintCorpus([a]).toString("hex");

export function validateEval(
  golden: Row[],
  negatives: Row[],
  seen: string[],
  training: Buffer,
) {
  const problems: string[] = [];
  const at = (r: Row) => r.file + " line " + r.line;
  if (golden.length < minimum.positives)
    problems.push(
      "Need " + minimum.positives + " positives, found " + golden.length,
    );
  if (negatives.length < minimum.negatives)
    problems.push(
      "Need " + minimum.negatives + " negatives, found " + negatives.length,
    );
  const known = new Set(seen.map(same));
  const knownWords = seen.map(words);
  const own = new Map<string, Row>();
  for (const [rows, schema] of [
    [golden, labelled],
    [negatives, record],
  ] as const)
    for (const r of rows) {
      const parsed = schema.safeParse(r.value);
      if (!parsed.success) {
        problems.push(
          "Invalid record at " +
            at(r) +
            ": " +
            parsed.error.issues.map((i) => i.path.join(".")).join(", "),
        );
        continue;
      }
      const task = parsed.data.task,
        key = same(task),
        first = own.get(key);
      if (first) problems.push("Duplicate of " + at(first) + " at " + at(r));
      own.set(key, r);
      if (known.has(key))
        problems.push("Repeats a committed public or frozen prompt: " + at(r));
      else {
        const a = words(task);
        if (
          a.size >= 5 &&
          knownWords.some((b) => {
            let shared = 0;
            for (const w of a) if (b.has(w)) shared++;
            return shared / (a.size + b.size - shared) >= 0.8;
          })
        )
          problems.push("Near copy of a committed prompt: " + at(r));
      }
      try {
        assertUnseen(training, [{ task }]);
      } catch {
        problems.push("Repeats training data: " + at(r));
      }
    }
  return problems;
}

function main() {
  const option = (name: string, fallback = "") => {
    const i = process.argv.indexOf("--" + name);
    return i < 0 ? fallback : process.argv[i + 1];
  };
  const files = [
    option("golden", "benchmarks/golden.jsonl"),
    option("negatives", "benchmarks/negatives.jsonl"),
  ];
  const [golden, negatives] = files.map((f) =>
    parseRows(f, readFileSync(f, "utf8")),
  );
  const problems = validateEval(
    golden,
    negatives,
    seenTasks(),
    readFileSync("benchmarks/training.bin"),
  );
  const catalog = option("catalog");
  if (catalog && !problems.length) {
    const skills = new Store(resolve(catalog), () => false).visible();
    try {
      validateSets(
        skills,
        golden.map((r) => r.value),
        negatives.map((r) => r.value),
      );
    } catch (e: any) {
      problems.push(e.message);
    }
  }
  console.log({
    positives: golden.length,
    negatives: negatives.length,
    labelsChecked: !!catalog && !problems.length,
    problems: problems.length,
  });
  for (const p of problems.slice(0, 50)) console.error(p);
  if (problems.length) {
    process.exitCode = 1;
    return;
  }
  const out = option("encode");
  if (!out) return;
  mkdirSync(out, { recursive: true });
  for (const [i, name] of ["GOLDEN_JSONL", "NEGATIVES_JSONL"].entries()) {
    const value = encodeSecret(readFileSync(files[i], "utf8"));
    if (Buffer.byteLength(value) > limit)
      throw Error(name + " exceeds the 48 KB secret limit even compressed");
    writeFileSync(join(out, name), value, { mode: 0o600 });
    console.log(name, Buffer.byteLength(value), "bytes of", limit);
  }
}
if (/[\\/]validate-eval\.ts$/.test(process.argv[1] ?? "")) main();
