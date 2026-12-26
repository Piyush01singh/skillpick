import { expect, test } from "vitest";
import {
  guides,
  tasks,
  unrelated,
  records,
} from "../benchmarks/outcomes/fixtures";
import {
  aggregate,
  choose,
  parseRecipe,
  verify,
  type Recipe,
} from "../benchmarks/outcomes/worker";

test("each task distinguishes the supplied recipe from all 23 alternatives", () => {
  const variants: Recipe[] = [];
  for (const group of ["region", "method", "channel"] as const)
    for (const measure of ["amount", "count"] as const)
      for (const include of ["all", "refund", "pending", "paid"] as const)
        variants.push({ group, measure, include });
  expect(variants).toHaveLength(24);
  const prompts = [...tasks.flatMap((t) => t.prompts), ...unrelated];
  expect(new Set(prompts).size).toBe(42);
  for (const { reference, columns, expected, extended } of tasks) {
    const [, , group, measure, include] = guides.find(
      (g) => g[0] === reference,
    )!;
    const passing = variants.filter((spec) =>
      verify(spec, columns, expected, extended),
    );
    expect(passing).toEqual([{ group, measure, include }]);
  }
});
test("selection uses only headers and can still choose a wrong filter", () => {
  const task = tasks.find((t) => t.reference === "regional-backlog")!;
  const wrong = {
    group: "region",
    measure: "count",
    include: "refund",
  } as const;
  expect(aggregate(records, wrong)).toEqual(task.expected);
  const selected = choose(task.columns, [
    undefined,
    { ...wrong, group: "method" },
    wrong,
    { ...wrong, include: "pending" },
  ]);
  expect(selected).toEqual(wrong);
  expect(verify(selected, task.columns, task.expected, task.extended)).toBe(
    false,
  );
  expect(choose(task.columns, []).include).toBe("all");
});
test("loaded instructions must match the report data format", () => {
  expect(parseRecipe("No report instructions")).toBeUndefined();
  expect(() => parseRecipe("Report spec {}")).toThrow();
  const valid = { group: "region", measure: "amount", include: "paid" };
  expect(parseRecipe("Report spec " + JSON.stringify(valid))).toEqual(valid);
  expect(() =>
    parseRecipe(
      "Report spec " + JSON.stringify({ ...valid, command: "unrecognized" }),
    ),
  ).toThrow();
});
