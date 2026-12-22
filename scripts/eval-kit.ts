// Labelling kit for independent reviewers. Task text is never printed.
//
// tsx scripts/eval-kit.ts build <dir> [--catalog dir]
// tsx scripts/eval-kit.ts combine <answers dir> <private dir> [--catalog dir]
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { createHash } from "node:crypto";
import { join, relative, resolve } from "node:path";
import { strToU8, zipSync } from "fflate";
import { z } from "zod";
import { Store } from "../packages/core/src/store";
import type { SkillRecord } from "../packages/core/src/schema";
import { validateSets } from "../benchmarks/metrics";
import { seenTasks, validateEval, type Row } from "./validate-eval";

export const areas = [
  "Websites, apps and design (frontend, mobile, accessibility)",
  "Backend and data (APIs, databases, payments, data analysis)",
  "Testing, security and operations (debugging, CI, Docker, cloud)",
  "Writing, planning and AI (docs, product, marketing, AI features)",
];
// Four reviewers give 168 and 56, a margin over the 150 and 50 required.
export const need = { positives: 42, negatives: 14 };

const digest = (skills: SkillRecord[]) =>
  createHash("sha256")
    .update(
      skills
        .map((s) => s.id + "\t" + s.family)
        .sort()
        .join("\n"),
    )
    .digest("hex");

export function page(skills: SkillRecord[]) {
  const data = {
    skills: skills
      .map(({ id, name, family, description }) => ({
        id,
        name,
        family,
        description,
      }))
      .sort((a, b) => (a.name + a.id < b.name + b.id ? -1 : 1)),
    areas,
    need,
    catalog: digest(skills),
  };
  return readFileSync("scripts/eval-kit/page.html", "utf8").replace(
    "__DATA__",
    () => JSON.stringify(data).replace(/</g, "\\u003c"),
  );
}

export const start = `HOW TO USE THIS

1. Unzip this folder and open label-tasks.html in Chrome, Edge or Firefox.
   It works offline.
2. Enter your name and choose the area number you were given.
3. Write ${need.positives} tasks that one skill in the list should handle, and pick that skill.
4. Write ${need.negatives} tasks that no skill in the list should handle.
5. Click "Download my answers" and send the file back privately.
   Do not post it in a public place or a shared channel.

RULES

- Write what you would really type to a coding assistant.
- Do not run Skillpick, open its website or read its code until you are done.
- Do not use an AI tool to write tasks or choose skills.
- Do not share tasks with the other reviewers.
- No customer names, passwords or private code.

Your work is saved in the browser as you go. Use the same browser each time, and
download your answers now and then as a backup.
`;

const answers = z.object({
  kit: z.literal(1),
  catalog: z.string(),
  reviewer: z.string().trim().min(1),
  area: z.number(),
  positives: z.array(
    z.object({ task: z.string(), id: z.string(), family: z.string() }),
  ),
  negatives: z.array(z.object({ task: z.string() })),
});

export function combine(
  files: { name: string; text: string }[],
  skills: SkillRecord[],
  seen: string[],
  training: Buffer,
) {
  const golden: Row[] = [],
    negatives: Row[] = [],
    problems: string[] = [],
    summary: Record<string, unknown>[] = [];
  const people = new Set<string>();
  for (const { name, text } of files) {
    let parsed;
    try {
      parsed = answers.safeParse(JSON.parse(text));
    } catch {
      parsed = undefined;
    }
    if (!parsed?.success) {
      problems.push(name + " is not an answers file from the labelling page");
      continue;
    }
    const a = parsed.data,
      who = a.reviewer.toLowerCase();
    if (people.has(who))
      problems.push(name + " is a second file from the same reviewer");
    people.add(who);
    if (a.catalog !== digest(skills))
      problems.push(name + " was made with a different catalog");
    for (const [i, value] of a.positives.entries())
      golden.push({ file: name + " task", line: i + 1, value });
    for (const [i, value] of a.negatives.entries())
      negatives.push({ file: name + " no-skill task", line: i + 1, value });
    summary.push({
      file: name,
      area: a.area + 1,
      positives: a.positives.length,
      negatives: a.negatives.length,
      skills: new Set(a.positives.map((x) => x.id)).size,
    });
  }
  problems.push(
    ...validateEval(golden, negatives, seen, training).map((p) =>
      p.replace(/ line (\d+)/g, " $1"),
    ),
  );
  if (!problems.length)
    try {
      validateSets(
        skills,
        golden.map((r) => r.value),
        negatives.map((r) => r.value),
      );
    } catch (e: any) {
      problems.push(e.message);
    }
  const lines = (rows: Row[]) =>
    rows.map((r) => JSON.stringify(r.value) + "\n").join("");
  return {
    golden: lines(golden),
    negatives: lines(negatives),
    problems,
    summary,
  };
}

function main() {
  const [command, from, to] = process.argv.slice(2);
  const i = process.argv.indexOf("--catalog");
  const skills = new Store(
    resolve(i < 0 ? "catalog/build" : process.argv[i + 1]),
    () => false,
  ).visible();
  if (command === "build" && from) {
    mkdirSync(from, { recursive: true });
    const html = page(skills);
    writeFileSync(join(from, "label-tasks.html"), html);
    writeFileSync(join(from, "START-HERE.txt"), start);
    writeFileSync(
      join(from, "skillpick-labelling.zip"),
      zipSync({
        "skillpick-labelling/label-tasks.html": strToU8(html),
        "skillpick-labelling/START-HERE.txt": strToU8(start),
      }),
    );
    console.log({ skills: skills.length, out: resolve(from) });
    return;
  }
  if (command === "combine" && from && to) {
    if (!/^\.\.|^[a-z]:/i.test(relative(resolve("."), resolve(to))))
      throw Error("Choose a private folder outside the repository");
    const files = readdirSync(from)
      .filter((f) => f.endsWith(".json"))
      .sort()
      .map((name) => ({ name, text: readFileSync(join(from, name), "utf8") }));
    const out = combine(
      files,
      skills,
      seenTasks(),
      readFileSync("benchmarks/training.bin"),
    );
    console.table(out.summary);
    if (out.problems.length) {
      for (const p of out.problems) console.error(p);
      console.error(
        "Nothing was written. Ask each reviewer to replace the listed tasks.",
      );
      process.exitCode = 1;
      return;
    }
    const target = [join(to, "golden.jsonl"), join(to, "negatives.jsonl")];
    if (target.some((f) => existsSync(f)))
      throw Error("An evaluation set already exists in " + to);
    mkdirSync(to, { recursive: true });
    writeFileSync(target[0], out.golden, { mode: 0o600 });
    writeFileSync(target[1], out.negatives, { mode: 0o600 });
    console.log("Written to " + resolve(to));
    return;
  }
  throw Error(
    "Usage: eval-kit.ts build <dir> | combine <answers dir> <private dir>",
  );
}
if (/[\\/]eval-kit\.ts$/.test(process.argv[1] ?? "")) main();
