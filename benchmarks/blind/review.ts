import assert from "node:assert/strict";
import { createHash } from "node:crypto";

export type Case = {
  task: string;
  id?: string;
  choices: string[];
  picks: number[];
};
export type Vote = {
  preferred: string | null;
  accept: string[];
  reason: string;
};
export const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex");
const hash = (s: string) => digest("review-1/" + s);
export function order(rows: Case[], side: string) {
  return rows
    .map(({ task, choices }, index) => {
      assert(choices.length === 4 && new Set(choices).size === 4);
      return {
        index,
        task,
        key: hash(side + task),
        choices: choices
          .slice()
          .sort((a, b) =>
            hash(side + task + a).localeCompare(hash(side + task + b)),
          ),
      };
    })
    .sort((a, b) => a.key.localeCompare(b.key));
}

export function decode(rows: Case[], side: string, tsv: string) {
  const packet = order(rows, side);
  const votes = new Map<number, Vote>();
  for (const row of tsv.trimEnd().split(/\r?\n/)) {
    const cols = row.split("\t");
    assert.equal(cols.length, 4, "expected four columns");
    const [n, pref, set, reason] = cols;
    const item = packet[Number(n) - 1];
    assert(item && !votes.has(item.index), "unknown or repeated row " + n);
    assert(
      /^[0-4]$/.test(pref) &&
        /^(0|[1-4]{1,4})$/.test(set) &&
        new Set(set).size === set.length &&
        set.includes(pref) &&
        reason.trim(),
      "invalid judgment " + n,
    );
    votes.set(item.index, {
      preferred: pref === "0" ? null : item.choices[+pref - 1],
      accept:
        set === "0" ? [] : [...set].map((i) => item.choices[+i - 1]).sort(),
      reason,
    });
  }
  assert.equal(votes.size, rows.length, "missing decisions");
  return rows.map((_, i) => votes.get(i)!);
}
export function summarize(rows: Case[], a: Vote[], b: Vote[]) {
  assert(rows.length === a.length && a.length === b.length);
  const positive = rows.flatMap(({ id }, i) => (id ? [i] : []));
  const negative = rows.flatMap(({ id }, i) => (id ? [] : [i]));
  const picks = rows.map((r) => r.picks.map((i) => r.choices[i]));
  const both = a.map((v, i) =>
    v.accept.filter((id) => b[i].accept.includes(id)),
  );
  function score(accept: string[][]) {
    return {
      first: positive.filter((i) => accept[i].includes(picks[i][0])).length,
      three: positive.filter((i) =>
        picks[i].some((id) => accept[i].includes(id)),
      ).length,
      multiple: positive.filter((i) => accept[i].length > 1).length,
      originalAccepted: positive.filter((i) => accept[i].includes(rows[i].id!))
        .length,
      noFit: positive.filter((i) => !accept[i].length).length,
      negativeAccepted: negative.filter((i) => accept[i].length).length,
    };
  }
  const disagreement = positive.filter(
    (i) => JSON.stringify(a[i].accept) !== JSON.stringify(b[i].accept),
  );
  return {
    positives: positive.length,
    negatives: negative.length,
    strict: score(rows.map((r) => (r.id ? [r.id] : []))),
    negativePicks: negative.filter((i) => picks[i].length).length,
    A: score(a.map((v) => v.accept)),
    B: score(b.map((v) => v.accept)),
    intersection: score(both),
    preferredAgreement: positive.filter(
      (i) => a[i].preferred === b[i].preferred,
    ).length,
    exactSetAgreement: positive.length - disagreement.length,
    differentSets: disagreement.map((i) => i + 1),
    disputedTargets: positive
      .filter((i) => !both[i].includes(rows[i].id!))
      .map((i) => i + 1),
    recovered: positive
      .filter(
        (i) => picks[i][0] !== rows[i].id && both[i].includes(picks[i][0]),
      )
      .map((i) => i + 1),
  };
}
