import assert from "node:assert/strict";
import { createHash } from "node:crypto";

export type Snapshot = { key: string; picks: string[] };
export type Decision = { key: string; accept: string[]; reason: string };
export type Question = { task: string; id: string };
export const key = (text: string) =>
  createHash("sha256")
    .update("public-review-v1/" + text)
    .digest("hex")
    .slice(0, 16);

export function sample(rows: (Question & { picks: string[] })[]) {
  const ordered = rows
    .slice()
    .sort((a, b) => key(a.task).localeCompare(key(b.task)));
  const misses = ordered.filter((r) => r.id !== r.picks[0]);
  const controls = ordered
    .filter((r) => r.id === r.picks[0])
    .slice(0, misses.length);
  return ordered
    .filter((r) => misses.includes(r) || controls.includes(r))
    .map((r) => ({ key: key(r.task), picks: r.picks }));
}

export function reviewCases(rows: Question[], snapshot: Snapshot[]) {
  const source = new Map(rows.map((r) => [key(r.task), r]));
  assert.equal(source.size, rows.length, "duplicate task");
  assert(
    snapshot.length &&
      new Set(snapshot.map((s) => s.key)).size === snapshot.length,
    "empty or duplicate snapshot",
  );
  return snapshot.map(({ key: k, picks }) => {
    const row = source.get(k);
    assert(row, "unknown case");
    assert(
      Array.isArray(picks) &&
        picks.length <= 3 &&
        new Set(picks).size === picks.length,
      "invalid picks",
    );
    const choices = [...new Set([row.id, ...picks])].sort((a, b) =>
      key(row.task + a).localeCompare(key(row.task + b)),
    );
    return { ...row, key: k, picks, choices };
  });
}

export function scoreReview(
  cases: ReturnType<typeof reviewCases>,
  decisions: Decision[],
) {
  const byKey = new Map(decisions.map((d) => [d.key, d]));
  assert(
    byKey.size === decisions.length && cases.length === decisions.length,
    "expected one decision per case",
  );
  let strictFirst = 0,
    strictThree = 0,
    acceptedFirst = 0,
    acceptedThree = 0,
    multiple = 0,
    disputed = 0;
  for (const c of cases) {
    const d = byKey.get(c.key);
    assert(
      d && typeof d.reason === "string" && d.reason.trim(),
      "missing review or reason",
    );
    const { accept } = d;
    assert(
      Array.isArray(accept) &&
        new Set(accept).size === accept.length &&
        accept.every((id) => c.choices.includes(id)),
      "invalid choice",
    );
    strictFirst += +(c.picks[0] === c.id);
    strictThree += +c.picks.includes(c.id);
    acceptedFirst += +accept.includes(c.picks[0]);
    acceptedThree += +c.picks.some((id) => accept.includes(id));
    multiple += +(accept.length > 1);
    disputed += +!accept.includes(c.id);
  }
  return {
    total: cases.length,
    strictFirst,
    strictThree,
    acceptedFirst,
    acceptedThree,
    multiple,
    disputed,
  };
}
