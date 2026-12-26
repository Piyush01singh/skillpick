// Offline local-library evaluation. Provide the two pinned SkillRet test files.
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { sha } from "../packages/core/src/router";
import {
  rankLocal,
  withLocal,
  type LocalSkill,
} from "../packages/core/src/local";
import { Store, lexicon } from "../packages/core/src/store";
import { checkTrainingOverlap } from "./independence";
const split = process.argv[2];
assert(split === "dev" || split === "eval", "Supply dev or eval");
const folder = "catalog/.work/skillret";
const words = lexicon(resolve("dist"));
assert(words);
function read<T>(file: string, hash: string): T[] {
  const raw = readFileSync(join(folder, file));
  assert.equal(sha(raw), hash, "unexpected " + file);
  return raw
    .toString()
    .trim()
    .split(/\r?\n/)
    .map((line) => JSON.parse(line));
}
const store = new Store(resolve("catalog/build"), () => false);
const catalog = store.data.skills;
const known = new Set(catalog.map((s) => s.name.toLowerCase()));
const bucket = (repo: string) =>
  parseInt(sha("skillpick-local-v1/" + repo.toLowerCase()).slice(0, 8), 16) % 2
    ? "dev"
    : "eval";
const rawSkills = read<{
  name: string;
  id: string;
  description: string;
  repo: string;
  major: string;
}>(
  "skills.jsonl",
  "1960453e422e4ba01977197580934ca3c02b2ac302dfa9c0d074707d961b7c81",
);
const skills = rawSkills
  .filter(
    (s) =>
      s.name &&
      s.description &&
      !known.has(s.name.toLowerCase()) &&
      bucket(s.repo) === split,
  )
  .map(
    (s) =>
      ({
        id: "local/project/" + s.id,
        name: s.name,
        description: s.description.slice(0, 1024),
        major: s.major,
        scope: "project",
        triggers: [],
        dir: "",
        agents: [],
        license: "",
        hasScripts: false,
        files: [],
      }) satisfies LocalSkill & { major: string },
  );
const byId = new Map(skills.map((s) => [s.id, s]));
const rawQueries = read<{ query: string; skill_ids: string[] }>(
  "queries.jsonl",
  "4d07a35f40e597f8468c6dab480c95a1f9b40ecbde80274081ba2e7c643d0f6d",
);
const signature = (q: string) => q.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const devIDs = new Set(
  rawSkills.filter((s) => bucket(s.repo) === "dev").map((s) => s.id),
);
const seen = new Set(
  rawQueries
    .filter((q) => q.skill_ids.some((id) => devIDs.has(id)))
    .map((q) => signature(q.query)),
);
const queries = rawQueries
  .filter((q) => split === "dev" || !seen.has(signature(q.query)))
  .filter(
    (q) =>
      q.skill_ids.length === 1 && byId.has("local/project/" + q.skill_ids[0]),
  );
checkTrainingOverlap(queries.map((q) => ({ task: q.query })));

const kind = process.argv.includes("--mixed") ? "mixed" : "local";
const baseline = process.argv.includes("--save");
const path = join(folder, split + "-" + kind + ".json");
assert(baseline || existsSync(path), "Run the baseline with --save first");
const controls = readFileSync("benchmarks/everyday.jsonl", "utf8")
  .trim()
  .split(/\r?\n/)
  .map((line) => JSON.parse(line).task as string);
let offered = 0;
const durations: number[] = [];
const output: { full: string[]; short: string[]; mixed: string[] } = {
  full: [],
  short: [],
  mixed: [],
};
const fingerprint = sha(JSON.stringify(queries));
const run = kind === "mixed" ? await store.router(resolve("dist")) : undefined;
if (run) assert(run.model);
try {
  for (const {
    query,
    skill_ids: [id],
  } of queries) {
    const target = byId.get("local/project/" + id)!;
    const library = new Map([[target.name, target]]);
    let seed = parseInt(sha("library/" + id).slice(0, 8), 16);
    for (let n = 0; library.size < 30; n++) {
      assert(n < 10000);
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const s = skills[seed % skills.length];
      if ((n >= 100 || s.major === target.major) && !library.has(s.name))
        library.set(s.name, s);
    }
    const items = [...library.values()].sort((x, y) =>
      x.id.localeCompare(y.id),
    );
    // One unrelated prompt per library for the first 300 requests.
    if (output.full.length < controls.length)
      offered += +!!rankLocal(controls[output.full.length], items, {}, words)
        .length;
    for (const [q, r] of [
      [query, output.full],
      [query.split(/\s+/).slice(0, 7).join(" "), output.short],
    ] as const) {
      const start = performance.now();
      const hits = rankLocal(q, items, {}, words);
      if (r === output.full) durations.push(performance.now() - start);
      r.push(
        grade(
          hits.map((x) => x.s.id),
          target.id,
        ),
      );
    }
    if (run) {
      const reply = await run.router.find(query);
      const merged = withLocal(reply, query, {}, items, words);
      output.mixed.push(
        grade(
          merged.results.map((r) => r.id),
          target.id,
        ),
      );
      if (output.mixed.length % 100 === 0)
        console.error(output.mixed.length, queries.length);
    }
  }
} finally {
  await run?.model?.close();
}
function grade(ids: string[], id: string) {
  return ids.length === 0
    ? "empty"
    : ids[0] === id
      ? "first"
      : ids.includes(id)
        ? "alternative"
        : "miss";
}
if (baseline) writeFileSync(path, JSON.stringify({ fingerprint, output }));
const before = JSON.parse(readFileSync(path, "utf8"));
assert.equal(before.fingerprint, fingerprint);
function metrics(values: string[]) {
  return {
    first: values.filter((x) => x === "first").length,
    three: values.filter((x) => x === "first" || x === "alternative").length,
    answered: values.filter((x) => x !== "empty").length,
  };
}
// Resample whole targets because phrasings for one guide share a library.
function interval(prev: string[], next: string[]) {
  const groups = new Map<string, { n: number; delta: number }>();
  for (const [
    i,
    {
      skill_ids: [id],
    },
  ] of queries.entries()) {
    const group = groups.get(id) ?? { n: 0, delta: 0 };
    group.n++;
    group.delta += +(next[i] === "first") - +(prev[i] === "first");
    groups.set(id, group);
  }
  const units = [...groups.values()];
  let seed = 731;
  const estimates = Array.from({ length: 2000 }, () => {
    let delta = 0,
      n = 0;
    for (let i = 0; i < units.length; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const unit = units[Math.floor((seed / 2 ** 32) * units.length)];
      n += unit.n;
      delta += unit.delta;
    }
    return (100 * delta) / n;
  }).sort((a, b) => a - b);
  return {
    targets: units.length,
    points95: [estimates[49], estimates[1949]].map((x) => +x.toFixed(2)),
  };
}
durations.sort((a, b) => a - b);
console.log({
  split,
  skills: skills.length,
  requests: queries.length,
  controls: Math.min(queries.length, controls.length),
  offered,
  fullLocalMs: {
    median: +durations[Math.floor(durations.length / 2)].toFixed(3),
    p95: +durations[Math.ceil(durations.length * 0.95) - 1].toFixed(3),
  },
});
for (const [name, values] of Object.entries(output)) {
  if (!values.length) continue;
  const prev: string[] = before.output[name];
  assert.equal(prev.length, values.length);
  console.log({
    name,
    before: metrics(prev),
    after: metrics(values),
    ...interval(prev, values),
    wins: values.filter((v, i) => v === "first" && prev[i] !== "first").length,
    losses: values.filter((v, i) => v !== "first" && prev[i] === "first")
      .length,
  });
}
