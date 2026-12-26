import { expect, test } from "vitest";
import {
  decode,
  order,
  summarize,
  type Case,
} from "../benchmarks/blind/review";
const rows: Case[] = [
  {
    task: "primary",
    choices: ["gold", "second", "third", "last"],
    id: "gold",
    picks: [1, 0],
  },
  { task: "negative", choices: ["one", "two", "three", "four"], picks: [] },
];
test("reviewer positions resolve to IDs before agreement and scoring", () => {
  function ballot(side: string, alternate: boolean) {
    const text = order(rows, side)
      .map(({ index, choices }, i) => {
        if (index === 1)
          return [i + 1, 0, 0, "none fits this request"].join("\t");
        const first = choices.indexOf("gold") + 1;
        const second = choices.indexOf("second") + 1;
        return [
          i + 1,
          first,
          alternate ? String(first) + second : first,
          "fits the primary use",
        ].join("\t");
      })
      .reverse()
      .join("\r\n");
    return decode(rows, side, text);
  }
  const a = ballot("A", true),
    b = ballot("B", false);
  const score = summarize(rows, a, b);
  expect(score.strict).toMatchObject({ first: 0, three: 1 });
  expect(score.A.first).toBe(1);
  expect(score.intersection.first).toBe(0);
  expect(score.preferredAgreement).toBe(1);
  expect(score.exactSetAgreement).toBe(0);
  expect(score.differentSets).toEqual([1]);
  expect(score.negativePicks).toBe(0);
});
test("rejects partial, repeated, contradictory and malformed ballots", () => {
  for (const line of [
    "1\t1\t1\treason",
    "2\t1\t2\treason",
    "2\t0\t1\treason",
    "2\t4\t44\treason",
    "2\t0\t0\t",
    "2\t5\t5\treason",
    "",
  ]) {
    expect(() => decode(rows, "B", "1\t2\t2\treason\n" + line)).toThrow();
  }
});
