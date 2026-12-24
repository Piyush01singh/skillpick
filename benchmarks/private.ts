// Finds private skills among 30 on one machine. The libraries are made from the
// test split of SkillRet (Apache-2.0, huggingface.co/datasets/ThakiCloud/SKILLRET),
// whose skills are in neither this catalog nor any training data here. Public
// tasks and everyday questions show how often a private skill gets in the way.
//
// Needs lexicon-data.json from scripts/lexicon/data.ts and the SkillRet files it
// names, so it is a development check, not part of CI.
//
// Usage: tsx benchmarks/private.ts <folder>
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  rankLocal,
  withLocal,
  type LocalSkill,
} from "../packages/core/src/local";
import { Store, lexicon } from "../packages/core/src/store";

const folder = process.argv[2];
if (!folder) throw Error("usage: <folder>");
const lines = (path: string) =>
  readFileSync(path, "utf8")
    .trim()
    .split(/\r?\n/)
    .map((l) => JSON.parse(l));
const data = JSON.parse(
  readFileSync(join(folder, "lexicon-data.json"), "utf8"),
);
const names = new Map(
  lines(join(folder, "skillret/skills/test.jsonl")).map((s) => [
    s.name.replaceAll("-", " ") + ". " + s.description,
    s,
  ]),
);
const words = lexicon(resolve("dist"));
if (!words) throw Error("Run pnpm build first");
const store = new Store(resolve("catalog/build"), () => false);
const { router } = await store.router(resolve("dist"), { light: true });
const queries = data.test.queries.filter((q: any) => q.skills.length === 1);
const publicTasks: string[] = data.catalog.map((c: any) => c.slot2);
const everyday = lines("benchmarks/everyday.jsonl").map(
  (x) => x.task as string,
);
let seed = 7;
const pick = (n: number) =>
  Math.floor(
    ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * n,
  ) % n;
const make = (i: number): LocalSkill => {
  const s: any = names.get(data.test.skills[i].head);
  return {
    id: "local/user/" + i,
    name: s.name,
    description: s.description,
    triggers: [],
    scope: "user",
    dir: "",
    agents: [],
    license: "",
    hasScripts: false,
    files: [],
  };
};
// Short public requests, and the first words of the private ones.
const shortTasks = lines("benchmarks/routing.jsonl")
  .filter((x) => x.id)
  .map((x) => x.task as string);
const clip = (t: string) => t.split(/\s+/).slice(0, 7).join(" ");
const count = {
  short: 0,
  asked: 0,
  public: 0,
  everyday: 0,
};
const zero = () => ({
  first: 0,
  shortThree: 0,
  onShort: 0,
  three: 0,
  ledReply: 0,
  onPublic: 0,
  ledPublic: 0,
  onEveryday: 0,
});
const result = { keywords: zero(), meaning: zero() };
const modes = [
  ["keywords", undefined],
  ["meaning", words],
] as const;
for (let round = 0; round < 60; round++) {
  const asked = Array.from({ length: 10 }, () => queries[pick(queries.length)]);
  const ids = new Set<number>(asked.map((q) => q.skills[0]));
  while (ids.size < 30) ids.add(pick(data.test.skills.length));
  const library = [...ids].map(make);
  for (const q of asked) {
    count.asked++;
    const found = await router.find(q.text);
    for (const [mode, w] of modes) {
      const own = rankLocal(q.text, library, {}, w).map((x) => x.s.id);
      const id = "local/user/" + q.skills[0];
      result[mode].first += Number(own[0] === id);
      result[mode].three += Number(own.includes(id));
      result[mode].shortThree += Number(
        rankLocal(clip(q.text), library, {}, w).some((x) => x.s.id === id),
      );
      result[mode].ledReply += Number(
        withLocal(found, q.text, {}, library, w).results[0]?.id === id,
      );
    }
  }
  for (let i = 0; i < 20; i++) {
    const task = publicTasks[pick(publicTasks.length)];
    count.public++;
    const found = await router.find(task);
    for (const [mode, w] of modes) {
      result[mode].onPublic += Number(
        rankLocal(task, library, {}, w).length > 0,
      );
      result[mode].ledPublic += Number(
        !!found.results.length &&
          withLocal(found, task, {}, library, w).results[0].id !==
            found.results[0].id,
      );
    }
  }
  for (let i = 0; i < 20; i++) {
    const task = shortTasks[pick(shortTasks.length)];
    count.short++;
    for (const [mode, w] of modes)
      result[mode].onShort += Number(
        rankLocal(task, library, {}, w).length > 0,
      );
  }
  for (let i = 0; i < 10; i++) {
    const task = everyday[pick(everyday.length)];
    count.everyday++;
    for (const [mode, w] of modes)
      result[mode].onEveryday += Number(
        rankLocal(task, library, {}, w).length > 0,
      );
  }
}
const pct = (n: number, of: number) => +((100 * n) / of).toFixed(1);
for (const [mode, r] of Object.entries(result))
  console.log(
    mode,
    JSON.stringify({
      first: pct(r.first, count.asked),
      three: pct(r.three, count.asked),
      firstSevenWordsThree: pct(r.shortThree, count.asked),
      shownOnShortPublicTasks: pct(r.onShort, count.short),
      leadsReply: pct(r.ledReply, count.asked),
      shownOnPublicTasks: pct(r.onPublic, count.public),
      leadsPublicTasks: pct(r.ledPublic, count.public),
      shownOnEveryday: pct(r.onEveryday, count.everyday),
    }),
  );
