import { expect, test } from "vitest";
import { key, reviewCases, scoreReview, sample } from "../benchmarks/review";

const rows = [
  { task: "first", id: "a", picks: ["b", "a"] },
  { task: "second", id: "b", picks: ["b"] },
  { task: "third", id: "c", picks: ["c"] },
];

test("review selection is deterministic and balances misses with controls", () => {
  const selected = sample(rows);
  expect(sample(rows.slice().reverse())).toEqual(selected);
  expect(selected).toHaveLength(2);
  expect(selected).toContainEqual({ key: key("first"), picks: ["b", "a"] });
  expect(
    reviewCases(rows, selected)
      .find((c) => c.id === "a")
      ?.choices.sort(),
  ).toEqual(["a", "b"]);
});

const cases = reviewCases(rows, [{ key: key("first"), picks: ["b", "a"] }]);
const decision = {
  key: key("first"),
  accept: ["a", "b"],
  reason: "Both scopes apply.",
};
test("review scores never replace the strict label, even when disputed", () => {
  expect(scoreReview(cases, [decision])).toEqual({
    total: 1,
    strictFirst: 0,
    strictThree: 1,
    acceptedFirst: 1,
    acceptedThree: 1,
    multiple: 1,
    disputed: 0,
  });
  expect(scoreReview(cases, [{ ...decision, accept: [] }])).toMatchObject({
    strictFirst: 0,
    strictThree: 1,
    acceptedThree: 0,
    disputed: 1,
  });
});
test("review rejects incomplete, duplicated, out-of-pool or unexplained judgments", () => {
  for (const bad of [
    [],
    [decision, decision],
    [{ ...decision, accept: ["b", "b"] }],
    [{ ...decision, key: "other" }],
    [{ ...decision, accept: ["c"] }],
    [{ ...decision, reason: " " }],
  ]) {
    expect(() => scoreReview(cases, bad)).toThrow();
  }
  expect(() =>
    reviewCases(rows, [{ key: key("first"), picks: ["b", "b"] }]),
  ).toThrow();
  expect(() => reviewCases(rows, [{ key: "other", picks: [] }])).toThrow();
});
