// Collects the training text for packages/core/lexicon.bin into one folder.
//
//   tsx scripts/lexicon/data.ts <folder>
//
// <folder> must already hold two public downloads, both free:
//   skillret/{skills,queries}/{train,test}.jsonl
//     huggingface.co/datasets/ThakiCloud/SKILLRET, Apache-2.0
//   dolly.jsonl
//     huggingface.co/datasets/databricks/databricks-dolly-15k, CC BY-SA 3.0,
//     used only as examples of requests no skill fits
//
// Requests whose skill is also in this catalog are left out: they are the test
// in benchmarks/external.jsonl. So are the everyday questions in
// benchmarks/everyday.jsonl and the reserved catalog prompts, except
// slots 0 and 2, which are written separately for fitting and checking.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { profileKey, splitExamples } from "../../packages/core/src/intents";
import { Store } from "../../packages/core/src/store";
import { linked } from "../../packages/core/src/tiers";

const root = resolve(process.argv[2] ?? "");
if (!process.argv[2]) throw Error("usage: <folder>");
const lines = (path: string) =>
  readFileSync(path, "utf8")
    .trim()
    .split(/\r?\n/)
    .map((l) => JSON.parse(l));
const { skills } = new Store(resolve("catalog/build"), () => false).data;
const chunks: { text: string }[] = JSON.parse(
  readFileSync("catalog/build/chunks.json", "utf8"),
);
const labels = new Map<string, string[]>();
const done = "catalog/.work/evals/done/";
for (const f of readdirSync(done).filter((f) => /^batch-\d{3}\.json$/.test(f)))
  for (const row of JSON.parse(readFileSync(done + f, "utf8")).results)
    labels.set(row.id, row.should_trigger);

const key = (repo: string, name: string) => (repo + "/" + name).toLowerCase();
const ours = new Set(skills.map((s) => key(s.source.repo, s.name)));
const described = new Set(
  skills.map((s) => key(s.name, s.description.trim().slice(0, 80))),
);
const external = new Set(
  lines("benchmarks/external.jsonl").map((x) => x.source as string),
);
const out: Record<string, unknown> = {
  catalog: skills.map((s) => {
    const { train, reserved } = splitExamples(s.id, labels.get(s.id) ?? []);
    return {
      head: s.name.replaceAll("-", " ") + ". " + s.description,
      body: linked(s)
        ? ""
        : s.chunk_ids
            .slice(1, 5)
            .map((i) => chunks[Number(i)].text)
            .join("\n"),
      train,
      slot0: reserved[0],
      slot2: reserved[2],
    };
  }),
};
for (const split of ["train", "test"]) {
  const index = new Map<string, number>();
  const list: { head: string; body: string }[] = [];
  for (const s of lines(join(root, "skillret/skills", split + ".jsonl"))) {
    if (
      ours.has(key(s.repo, s.name)) ||
      described.has(key(s.name, s.description.trim().slice(0, 80)))
    )
      continue;
    index.set(s.id, list.length);
    list.push({
      head: s.name.replaceAll("-", " ") + ". " + s.description,
      body: s.skill_md.replace(/^---[\s\S]*?\n---\n/, "").slice(0, 2500),
    });
  }
  const queries = lines(join(root, "skillret/queries", split + ".jsonl"))
    .filter(
      (q) =>
        !external.has(q.id) && q.skill_ids.every((i: string) => index.has(i)),
    )
    .map((q) => ({
      text: q.query,
      skills: q.skill_ids.map((i: string) => index.get(i)),
    }));
  out[split] = { skills: list, queries };
  console.log(split, list.length, "skills", queries.length, "requests");
}
// Everyday questions. Anything that mentions software, writing or business work
// is dropped, because a skill might really fit it.
const work =
  /\b(code|python|java|javascript|sql|software|program|api|database|website|web page|app|algorithm|html|css|linux|server|cloud|aws|git|docker|kubernetes|data|excel|spreadsheet|machine learning|model|ai|email|blog|marketing|resume|design|product|startup|business plan|presentation|seo|test|security|essay|story|write|draft|summar|extract)\b/i;
const tested = new Set(
  lines("benchmarks/everyday.jsonl").map((x) => x.task as string),
);
out.unrelated = lines(join(root, "dolly.jsonl"))
  .filter(
    (x) =>
      !["summarization", "information_extraction"].includes(x.category) &&
      !work.test(x.instruction),
  )
  .map((x) => x.instruction.trim())
  .filter((t: string) => t.length > 12 && t.length < 400 && !tested.has(t));
console.log("unrelated", (out.unrelated as string[]).length);
writeFileSync(join(root, "lexicon-data.json"), JSON.stringify(out));
// Binds each stored vector to the exact skill text it was computed from.
writeFileSync(
  join(root, "lexicon-keys.txt"),
  skills.map((s) => profileKey(s)).join("\n"),
);
