import { isDeepStrictEqual } from "node:util";

// A tool call or a correct guide ID alone never counts as a completed report.
export function gradeReport(message: string, expected: Record<string, number>) {
  let value: unknown;
  try {
    value = JSON.parse(message.trim().replace(/^```(?:json)?\s*|\s*```$/g, ""));
  } catch {
    return { pass: false, valid: false, abstained: false };
  }
  const valid =
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.values(value).every(
      (n) => typeof n === "number" && Number.isFinite(n),
    );
  return {
    pass: valid && isDeepStrictEqual(value, expected),
    valid,
    abstained: valid && isDeepStrictEqual(value, {}),
  };
}
