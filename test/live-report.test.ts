import { expect, test } from "vitest";
import { gradeReport } from "../benchmarks/outcomes/grade-live";

test("live success requires the exact output independently of key order", () => {
  const expected = { north: 4, south: 10 };
  expect(gradeReport('{"south":10,"north":4}', expected).pass).toBe(true);
  expect(
    gradeReport('```json\n{"north":4,"south":10}\n```', expected).pass,
  ).toBe(true);
  expect(gradeReport("{}", expected)).toEqual({
    pass: false,
    valid: true,
    abstained: true,
  });
  expect(gradeReport('{"north":4,"south":9}', expected)).toEqual({
    pass: false,
    valid: true,
    abstained: false,
  });
  for (const invalid of [
    '{"north":"4"}',
    '{"value":1e999}',
    "null",
    "not JSON",
    "[]",
  ])
    expect(gradeReport(invalid, expected)).toEqual({
      pass: false,
      valid: false,
      abstained: false,
    });
});
