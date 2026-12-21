import { it, expect } from "vitest";
import {
  parseRows,
  seenTasks,
  validateEval,
} from "../scripts/validate-eval";
import { fingerprintCorpus } from "../benchmarks/independence";
import {
  decodeSecret,
  encodeSecret,
  limit,
} from "../scripts/eval-secrets";

// Placeholder strings exercise the checks. They are not evaluation examples.
const word = (n: number) => "z" + n.toString(36) + "q";
const rows = (file: string, count: number, from: number, labels = false) =>
  parseRows(
    file,
    Array.from({ length: count }, (_, i) =>
      JSON.stringify({
        task: [1, 2, 3, 4, 5].map((k) => word((from + i) * 10 + k)).join(" "),
        ...(labels ? { id: "x/y/z", family: "z" } : {}),
      }),
    ).join("\n"),
  );
const training = fingerprintCorpus(["training sentinel"]);

it("accepts complete distinct sets and rejects short or repeated ones", () => {
  const g = rows("g", 150, 0, true),
    n = rows("n", 50, 1000);
  expect(validateEval(g, n, [], training)).toEqual([]);
  expect(validateEval(g.slice(1), n.slice(1), [], training)).toHaveLength(2);
  const task = g[0].value.task as string;
  const problems = (seen: string[], t = training, extra = n) =>
    validateEval(g, extra, seen, t).join("\n");
  expect(problems([task.toUpperCase() + "!"])).toMatch(/Repeats a committed/);
  expect(problems([task + " extra"])).toMatch(/Near copy/);
  expect(problems([], fingerprintCorpus([task]))).toMatch(/training data/);
  const copy = { ...n[0], value: { task } };
  expect(problems([], training, [copy, ...n.slice(1)])).toMatch(
    /Duplicate of g line 1/,
  );
  // Task text must never reach logs.
  expect(problems([task])).not.toContain(task);
});
it("reports the line of malformed or unlabelled records", () => {
  expect(() => parseRows("g", '{"task":"a"}\n{')).toThrow(/g line 2/);
  expect(
    validateEval(rows("g", 150, 0), rows("n", 50, 1000), [], training)[0],
  ).toMatch(/Invalid record at g line 1: id, family/);
});
it("covers public and frozen prompts but not the private files", () => {
  expect(seenTasks().length).toBeGreaterThan(1500);
});
it("round trips compressed and plain secrets", () => {
  const text = '{"task":"a"}\n'.repeat(5000);
  expect(text.length).toBeGreaterThan(limit);
  const value = encodeSecret(text);
  expect(value.length).toBeLessThan(limit);
  expect(decodeSecret(value)).toBe(text);
  expect(decodeSecret('{"task":"a"}')).toBe('{"task":"a"}\n');
});
