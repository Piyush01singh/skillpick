import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { records, extra, type RecordRow } from "./fixtures";
const recipe = z
  .object({
    group: z.enum(["region", "method", "channel"]),
    measure: z.enum(["count", "amount"]),
    include: z.enum(["all", "paid", "pending", "refund"]),
  })
  .strict();
export type Recipe = z.infer<typeof recipe>;
export function parseRecipe(body: string) {
  const line = body.split(/\r?\n/).find((x) => x.startsWith("Report spec "));
  if (!line) return;
  return recipe.parse(JSON.parse(line.slice("Report spec ".length)));
}
export function generic(columns: readonly string[]) {
  return recipe.parse({
    group: columns[0],
    measure: columns[1],
    include: "all",
  });
}
export function aggregate(rows: readonly RecordRow[], spec: Recipe) {
  const totals = new Map<string, number>();
  const field = { region: 0, method: 1, channel: 2 } as const;
  for (const row of rows) {
    if (spec.include !== "all" && spec.include !== row[3]) continue;
    const key = row[field[spec.group]];
    totals.set(
      key,
      (totals.get(key) ?? 0) + (spec.measure === "count" ? 1 : row[4]),
    );
  }
  return Object.fromEntries(totals);
}
// Selection sees only the public output schema. No target, data or expected totals.
export function compatible(columns: readonly string[], spec: Recipe) {
  return spec.group === columns[0] && spec.measure === columns[1];
}
export function choose(
  columns: readonly string[],
  options: (Recipe | undefined)[],
) {
  return options.find((s) => s && compatible(columns, s)) ?? generic(columns);
}
export function verify(
  spec: Recipe,
  columns: readonly string[],
  expected: Record<string, number>,
  extended: Record<string, number>,
) {
  if (spec.group !== columns[0] || spec.measure !== columns[1]) return false;
  return (
    isDeepStrictEqual(aggregate(records, spec), expected) &&
    isDeepStrictEqual(aggregate([...records, ...extra], spec), extended) &&
    isDeepStrictEqual(aggregate(records.slice().reverse(), spec), expected) &&
    isDeepStrictEqual(
      aggregate([...records, ...records], spec),
      Object.fromEntries(Object.entries(expected).map(([k, v]) => [k, 2 * v])),
    )
  );
}
