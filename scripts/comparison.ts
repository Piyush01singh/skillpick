// The Vercel Skills comparison: one data file, used by the site and the docs.
//   pnpm compare:summary
// Reads docs/comparison/run*.json (written by scripts/compare.mjs), writes
// docs/comparison/summary.json, then refreshes the generated blocks in
// docs/COMPARISON.md and README.md. `pnpm site:build` reads summary.json only.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { agents } from "../packages/core/src/schema";
import { PUBLISHED_VERSION, STABLE_PUBLISHED } from "./site-config";

export interface Metric {
  value: number;
  unit: "bytes" | "ms" | "count";
  of?: number; // denominator, for "18 of 27"
  min?: number;
  max?: number;
  tool: string;
  date: string; // UTC day of the source run
  n: number; // sample size
  sample: string; // what n counts
  run: string; // file in docs/comparison
  calculated?: string; // set when a figure is a sum, not one measurement
}
export interface Summary {
  schema: 1;
  note: string;
  runs: string[];
  metrics: Record<string, Metric>;
}

// The documentation that every claim about Vercel Skills was read from.
export const DOCS = {
  version: "1.12.2",
  date: "22 December 2026",
  url: "https://github.com/vercel-labs/skills/blob/v1.12.2/",
};
const RUNS = "docs/comparison";

export function summarize(root = "."): Summary {
  const runs = readdirSync(join(root, RUNS))
    .filter((f) => /^run.*\.json$/.test(f))
    .map((file) => ({
      file,
      data: JSON.parse(readFileSync(join(root, RUNS, file), "utf8")),
    }))
    .sort((a, b) =>
      a.data.environment.date < b.data.environment.date ? 1 : -1,
    );
  const metrics: Record<string, Metric> = {};
  const used = new Set<string>();
  // Each section comes from the newest run that contains it.
  const section = (name: string) => {
    const run = runs.find((r) => r.data[name]);
    if (!run) throw Error(`No run in ${RUNS} has a "${name}" section`);
    used.add(run.file);
    const { environment } = run.data;
    const tool = (key: string) =>
      /candidate/i.test(key)
        ? `@piyush01singh/skillpick@${environment.candidateVersion ?? "1.0.0"} (local pack)`
        : /preview/i.test(key)
          ? environment.pins.preview
          : /^openskills/.test(key)
            ? environment.pins.openskills
            : environment.pins.skills;
    const add = (
      id: string,
      key: string,
      metric: Pick<Metric, "value" | "unit" | "n" | "sample"> & Partial<Metric>,
    ) => {
      if (!Number.isFinite(metric.value)) throw Error(`Missing value: ${id}`);
      metrics[id] = {
        ...metric,
        tool: tool(key),
        date: environment.date.slice(0, 10),
        run: run.file,
      };
    };
    return { data: run.data[name], environment, file: run.file, add };
  };
  const timed = (x: any, sample = "runs") => ({
    value: x.ms,
    unit: "ms" as const,
    min: x.minMs,
    max: x.maxMs,
    n: x.n,
    sample,
  });
  const bytes = (value: number, x: any, sample = "runs") => ({
    value,
    unit: "bytes" as const,
    n: x.n,
    sample,
  });

  const install = section("install");
  for (const [key, x] of Object.entries<any>(install.data)) {
    const tarball =
      key === "candidate" ? install.environment.candidateTarballBytes : 0;
    install.add(`install.${key}.ms`, key, timed(x));
    install.add(`install.${key}.disk`, key, bytes(x.diskBytes, x));
    install.add(`install.${key}.bytes`, key, {
      ...bytes(x.bytes + tarball, x),
      ...(tarball
        ? { calculated: "measured dependencies + package tarball" }
        : {}),
    });
  }

  const light = section("bundles");
  light.add("catalog.light", "candidate", {
    value: light.data.lightZipBytes,
    unit: "bytes",
    n: 1,
    sample: "local archive",
  });
  const first = section("first");
  for (const [key, x] of Object.entries<any>(first.data)) {
    if (key === "previewDownloadFailures") {
      first.add("first.previewFailures", "preview", {
        value: x.length,
        unit: "count",
        of: x.length + first.data.skillpickPreview4.n,
        n: x.length + first.data.skillpickPreview4.n,
        sample: "runs",
      });
      continue;
    }
    const seeded = key === "skillpickCandidateSeeded";
    first.add(`first.${key}.ms`, key, timed(x));
    first.add(`first.${key}.bytes`, key, {
      ...bytes(
        x.bytes +
          (seeded
            ? first.environment.candidateTarballBytes + light.data.lightZipBytes
            : 0),
        x,
      ),
      ...(seeded
        ? {
            calculated:
              "measured dependencies + package tarball + light catalog archive",
          }
        : {}),
    });
  }

  // What `setup` or `update` fetches when semantic search is included.
  const deps = install.data.candidate;
  light.add("semantic.bytes", "candidate", {
    ...bytes(
      deps.bytes +
        install.environment.candidateTarballBytes +
        light.data.offlineZipBytes +
        light.data.runtimeZipBytes,
      deps,
    ),
    calculated:
      "measured dependencies + package tarball + full catalog archive + native runtime for one platform",
  });

  const repeat = section("repeat");
  for (const [key, x] of Object.entries<any>(repeat.data))
    for (const mode of ["online", "offline"]) {
      const id = `repeat.${key}.${mode}`;
      repeat.add(id + ".ms", key, timed(x[mode], "searches"));
      repeat.add(id + ".bytes", key, bytes(x[mode].bytes, x[mode], "searches"));
      repeat.add(id + ".success", key, {
        value: x[mode].success,
        unit: "count",
        of: x[mode].n,
        n: x[mode].n,
        sample: "searches",
      });
    }

  const relevance = section("relevance");
  const { tasks, goals, modes } = relevance.data;
  for (const [key, x] of Object.entries<any>(modes)) {
    const base = { unit: "count" as const, n: tasks, sample: "tasks" };
    relevance.add(`relevance.${key}.goals`, key, {
      ...base,
      value: x.goalsCovered,
      of: goals,
    });
    relevance.add(`relevance.${key}.tasks`, key, {
      ...base,
      value: x.tasksFullyCovered,
      of: tasks,
    });
  }

  const own = section("private");
  const p = own.data;
  for (const [id, key, value] of [
    ["candidate.top3", "candidate", p.skillpickTop3],
    [
      "candidate.first",
      "candidate",
      p.rows.filter((r: any) => r.skillpickRank === 1).length,
    ],
    ["skills.top3", "skills", p.skillsFindTop3],
    ["skills.listed", "skills", p.skillsListShows],
  ])
    own.add(`private.${id}`, key, {
      value,
      unit: "count",
      of: p.queries,
      n: p.queries,
      sample: "private skills",
    });

  const setup = section("setup");
  for (const [key, x] of Object.entries<any>(setup.data)) {
    setup.add(`setup.${key}.ms`, key, timed(x));
    setup.add(`setup.${key}.commands`, key, {
      value: x.commands,
      unit: "count",
      n: x.n,
      sample: "runs",
    });
  }
  return {
    schema: 1,
    note: "Generated by pnpm compare:summary from the run files. Do not edit.",
    runs: [...used].sort(),
    metrics,
  };
}

export const readSummary = (root = "."): Summary =>
  JSON.parse(readFileSync(join(root, RUNS, "summary.json"), "utf8"));

// ---- Wording shared by the site and the docs. `code` marks commands. ----

export type Side = "Vercel Skills" | "Skillpick" | "Even" | "Depends";
export interface Row {
  id: string;
  label: string;
  skills: string;
  skillpick: string;
  ahead: Side;
  metrics: string[];
}

export function reader(summary: Summary) {
  const get = (id: string) => {
    const m = summary.metrics[id];
    if (!m) throw Error(`summary.json has no ${id}`);
    return m;
  };
  const size = (bytes: number) => {
    const mb = bytes / 1e6;
    return mb < 0.1
      ? `${Math.round(bytes / 1000)} KB`
      : `${mb.toFixed(mb < 99.95 ? 1 : 0)} MB`;
  };
  const time = (ms: number) => `${(ms / 1000).toFixed(ms < 995 ? 2 : 1)} s`;
  const show = (id: string) => {
    const m = get(id);
    if (m.unit === "bytes") return m.value ? size(m.value) : "none";
    if (m.unit === "ms") return time(m.value);
    return m.of === undefined ? String(m.value) : `${m.value} of ${m.of}`;
  };
  const range = (id: string) => {
    const m = get(id);
    return `${time(m.min!)} to ${time(m.max!)}`;
  };
  // Lower wins by default. Differences within `noise` are called even.
  const ahead = (
    skills: string,
    skillpick: string,
    { higher = false, noise = 0.1 } = {},
  ): Side => {
    const a = get(skills).value,
      b = get(skillpick).value;
    if (Math.abs(a - b) <= noise * Math.max(a, b)) return "Even";
    return a > b === higher ? "Vercel Skills" : "Skillpick";
  };
  return { get, show, range, ahead };
}

export function compareRows(summary: Summary): Row[] {
  const { show, ahead } = reader(summary);
  const row = (
    id: string,
    label: string,
    skills: string,
    skillpick: string,
    who: Side,
    metrics: string[] = [],
  ): Row => ({ id, label, skills, skillpick, ahead: who, metrics });
  const measured = (
    id: string,
    label: string,
    skills: string,
    skillpick: string,
    metrics: [string, string],
    options?: { higher?: boolean; noise?: number },
  ) => row(id, label, skills, skillpick, ahead(...metrics, options), metrics);
  const higher = { higher: true };
  const sentence = "relevance.candidate.goals";
  const keywordOnly = "relevance.candidateLight.goals";
  const install: [string, string] = [
    "install.skills.bytes",
    "install.candidate.bytes",
  ];
  const first: [string, string] = [
    "first.skillsSentence.bytes",
    "first.skillpickCandidateSeeded.bytes",
  ];
  const offline: [string, string] = [
    "repeat.skills.offline.success",
    "repeat.skillpickCandidate.offline.success",
  ];
  return [
    row(
      "purpose",
      "Purpose",
      "Installs skills into your assistants' folders, then updates and removes them",
      "Picks up to three skills for a task you describe, then loads the one you choose",
      "Depends",
    ),
    row(
      "discovery",
      "How you find a skill",
      "`skills find` searches the skills.sh directory on its server, matching sentences by meaning, or by GitHub owner or with a picker",
      "`skillpick search` ranks a catalog on your computer against a task description",
      "Depends",
    ),
    measured(
      "sentence",
      "Several goals typed as one sentence",
      `${show("relevance.skillsTask.goals")} goals covered`,
      `${show(sentence)} goals covered with semantic search, ${show(keywordOnly)} with the light download`,
      ["relevance.skillsTask.goals", keywordOnly],
      higher,
    ),
    measured(
      "keywords",
      "One short keyword search per goal",
      `${show("relevance.skillsPerGoal.goals")} goals covered`,
      `Not measured this way. One sentence covered ${show(sentence)}`,
      ["relevance.skillsPerGoal.goals", sentence],
      higher,
    ),
    measured(
      "offline",
      "Search works offline",
      `No: ${show(offline[0])} searches succeeded`,
      `Yes, once the catalog is downloaded: ${show(offline[1])} succeeded`,
      offline,
      higher,
    ),
    measured(
      "private",
      "Finding your private skills by task",
      `${show("private.skills.top3")} found, because the search covers the public directory. It can install and list private skills`,
      `${show("private.candidate.top3")} in the top three after \`skillpick scan\``,
      ["private.skills.top3", "private.candidate.top3"],
      higher,
    ),
    measured(
      "install",
      "Package download",
      show(install[0]),
      `${show(install[1])}. Searching also needs a catalog, see the next rows`,
      install,
    ),
    measured(
      "first",
      "Download up to the first search result",
      show(first[0]),
      `About ${show(first[1])} with \`try\` or \`--light\`, without the search models (calculated)`,
      first,
    ),
    measured(
      "semantic",
      "Download for the best search quality",
      `${show(first[0])}. Its search runs on skills.sh`,
      `About ${show("semantic.bytes")}, because the models run on your computer (calculated)`,
      [first[0], "semantic.bytes"],
    ),
    row(
      "assistants",
      "Assistants supported",
      "78 documented",
      `${agents.length} configured`,
      "Vercel Skills",
    ),
    row(
      "sources",
      "Where skills can come from",
      "Any Git repository you can reach, including private ones, plus web URLs, local folders and npm packages",
      "A fixed catalog of 1,200 skills, public GitHub repositories you import and local skill folders you scan",
      "Vercel Skills",
    ),
    row(
      "updates",
      "Keeping installed skills current",
      "`skills check` and `skills update`, and a lock file that restores the same set elsewhere",
      "The catalog updates as a whole. Import a repository again to update its skills",
      "Vercel Skills",
    ),
    row(
      "integrity",
      "Integrity checking",
      "Records a commit and content hash for project skills, can fail on a mismatch, and asks before installing a skill that skills.sh security audits flag",
      "Checks the catalog's release signature and each file's SHA-256 before use. Imports record the exact commit and get warnings from static rules, not audits",
      "Depends",
    ),
    row(
      "telemetry",
      "Usage telemetry by default",
      "On and anonymous. `DISABLE_TELEMETRY=1` turns it off, along with audit lookups",
      "Off unless you opt in",
      "Skillpick",
    ),
    row(
      "node",
      "Node.js version",
      "22.20 or later",
      "20 or later",
      "Skillpick",
    ),
    row(
      "commands",
      "Command equivalents",
      "`find`, `add`, `use`, `list`, `check`, `remove`",
      "`find`, `add`, `use`, `local`, `refresh`, `remove`. The command table explains each",
      "Depends",
    ),
  ];
}

export const COMMANDS: [string, string, string, string][] = [
  [
    "Search",
    "npx skills find playwright",
    'skillpick find --human "Test a login form with Playwright"',
    "`find` is another name for `search`. Skills searches skills.sh; Skillpick searches its local catalog and your scanned skills.",
  ],
  [
    "Add from GitHub",
    "npx skills add owner/repo --skill name",
    "skillpick add owner/repo --skill name",
    "`add` is another name for `import`. Skills writes to assistant folders. Skillpick keeps a copy for its own search, and only reads public GitHub repositories.",
  ],
  [
    "Read one skill",
    "npx skills use owner/repo@name",
    "skillpick use owner/repo/name",
    "Skillpick takes an ID from its search results, not any repository.",
  ],
  [
    "List your skills",
    "npx skills list",
    "skillpick local",
    "`skillpick list` is different: it shows this project's pinned and blocked skills.",
  ],
  [
    "Check for updates",
    "npx skills check",
    "skillpick refresh --check-imports",
    "Skillpick also rescans your local skill folders.",
  ],
  [
    "Update",
    "npx skills update",
    "skillpick add owner/repo",
    "Adding again updates the skills you chose before, shows what changed and asks first. `skillpick update` is different: it refreshes the public catalog.",
  ],
  [
    "Remove",
    "npx skills remove name",
    "skillpick remove name",
    "Skillpick removes only what it imported. Both also accept `owner/repo`.",
  ],
  [
    "Connect an assistant",
    "npx skills add owner/repo -a codex",
    "skillpick setup --agent codex",
    "Skills copies or links the skill's files. Skillpick adds its search as an MCP server.",
  ],
];
export const NO_EQUIVALENT =
  "Skillpick has no equivalent of `skills sync`, `skills config`, creating a skill with `skills init`, or restoring a lock file with `skills install`. `skillpick init` starts a file of project preferences and `skillpick install` connects assistants.";

export const RELEASE_NOTE = STABLE_PUBLISHED
  ? ""
  : `Skillpick 1.0.0 is not published yet. npm serves ${PUBLISHED_VERSION}, which has search, setup, \`use\` and \`update\` but not \`find\`, \`add\`, \`remove\`, \`local\`, \`scan\`, \`import\`, \`refresh\` or \`try\`.`;

// ---- Markdown blocks ----

const AHEAD: Record<Side, string> = {
  "Vercel Skills": "**Vercel Skills**",
  Skillpick: "**Skillpick**",
  Even: "Even",
  Depends: "Depends",
};
const markdown = (head: string[], rows: string[][], right: number[] = []) =>
  [head, head.map((_, i) => (right.includes(i) ? "---:" : "---")), ...rows]
    .map((r) => `| ${r.join(" | ")} |`)
    .join("\n");

export function markdownBlocks(summary: Summary): Record<string, string> {
  const { get, show, range } = reader(summary);
  const rows = compareRows(summary);
  const table = (list: Row[]) =>
    markdown(
      ["", "Vercel Skills", "Skillpick", "Ahead"],
      list.map((r) => [r.label, r.skills, r.skillpick, AHEAD[r.ahead]]),
    );
  const short = [
    "purpose",
    "sentence",
    "keywords",
    "offline",
    "private",
    "install",
    "assistants",
    "sources",
  ];
  // Where a table's numbers come from, taken from its metrics.
  const from = (...ids: string[]) => {
    const list = ids.map(get);
    const one = (values: string[]) => [...new Set(values)].join(", ");
    return (
      `Source: ${one(list.map((m) => `[${m.run.replace(".json", "")}](comparison/${m.run})`))}, ` +
      `${one(list.map((m) => m.date))} UTC, n = ${one(list.map((m) => `${m.n} ${m.sample}`))}.`
    );
  };
  const names: [string, string][] = [
    ["skills", "skills"],
    ["openskills", "openskills"],
    ["preview", "Skillpick preview.4"],
    ["candidate", "Skillpick candidate"],
  ];
  const firsts: [string, string, string][] = [
    ["skillsSentence", "skills, sentence", "`skills find` with the task"],
    ["skillsKeyword", "skills, keyword", "`skills find playwright`"],
    ["skillpickPreview4", "Skillpick preview.4", "`update`, then `search`"],
    [
      "skillpickCandidateSeeded",
      "Skillpick candidate",
      "`try`, catalog already on disk",
    ],
    [
      "openskillsFetchAndList",
      "openskills",
      "`install anthropics/skills`, then `list` (no search)",
    ],
  ];
  const repeats: [string, string][] = [
    ["skills", "`skills find playwright`"],
    ["skillpickCandidate", "Skillpick candidate `search`"],
    ["skillpickPreview4", "Skillpick preview.4 `search`"],
    ["openskillsList", "`openskills list` (not a search)"],
  ];
  const asked: [string, string][] = [
    ["candidate", "Skillpick candidate, whole sentence, top 3"],
    ["preview4", "Skillpick preview.4, whole sentence, top 3"],
    ["skillsTask", "`skills find`, whole sentence, top 3"],
    ["skillsTaskAll", "`skills find`, whole sentence, all results"],
    ["skillsPerGoal", "`skills find`, one short query per goal, top 3 each"],
  ];
  const setups: [string, string, string][] = [
    [
      "candidate",
      "Skillpick candidate `setup`",
      "MCP server in 3 configs, router and 8 guides, catalog search",
    ],
    ["skills", "skills `add`", "the added skill's files"],
    [
      "openskills",
      "openskills `install`, `sync`",
      "the skill's files and an `AGENTS.md` entry",
    ],
  ];
  const failures = get("first.previewFailures");
  return {
    status: RELEASE_NOTE ? `**${RELEASE_NOTE}**` : "",
    summary: table(rows),
    short: table(rows.filter((r) => short.includes(r.id))),
    commands:
      markdown(
        ["To", "Vercel Skills", "Skillpick", "Difference"],
        COMMANDS.map(([to, a, b, note]) => [
          to,
          "`" + a + "`",
          "`" + b + "`",
          note,
        ]),
      ) +
      "\n\n" +
      NO_EQUIVALENT,
    install:
      markdown(
        ["", "Time, median", "Range", "Downloaded", "On disk"],
        names.map(([key, name]) => {
          const id = `install.${key}`;
          const mark = key === "candidate" ? "\\*" : "";
          return [
            name,
            show(id + ".ms") + mark,
            range(id + ".ms"),
            show(id + ".bytes") + mark,
            show(id + ".disk"),
          ];
        }),
        [1, 2, 3, 4],
      ) +
      "\n\n" +
      from("install.skills.ms"),
    first:
      markdown(
        ["", "Steps", "Time, median", "Downloaded"],
        firsts.map(([key, name, steps]) => {
          const mark = get(`first.${key}.bytes`).calculated ? "\\*" : "";
          return [
            name,
            steps,
            `${show(`first.${key}.ms`)}${mark} (n=${get(`first.${key}.ms`).n})`,
            show(`first.${key}.bytes`) + mark,
          ];
        }),
        [2, 3],
      ) +
      (failures.value
        ? `\n\n${failures.value} of ${failures.of} preview.4 runs failed because the catalog download gave up. Failed runs are left out of the median.\n\n`
        : "\n\n") +
      from("first.skillsSentence.ms"),
    repeat:
      markdown(
        [
          "",
          "Online, median",
          "Offline success",
          "Offline, median",
          "Network per search",
        ],
        repeats.map(([key, name]) => {
          const id = `repeat.${key}`;
          return [
            name,
            show(id + ".online.ms"),
            show(id + ".offline.success"),
            get(id + ".offline.success").value
              ? show(id + ".offline.ms")
              : "fails",
            show(id + ".online.bytes"),
          ];
        }),
        [1, 2, 3, 4],
      ) +
      "\n\n" +
      from("repeat.skills.online.ms"),
    relevance:
      markdown(
        ["How it was asked", "Goals covered", "Tasks fully covered"],
        asked.map(([key, name]) => [
          name,
          show(`relevance.${key}.goals`),
          show(`relevance.${key}.tasks`),
        ]),
        [1, 2],
      ) +
      "\n\n" +
      from("relevance.candidate.goals"),
    private:
      markdown(
        ["", "Listed after adding", "Found by task, top 3"],
        [
          [
            "Skillpick (`scan`, then `search`)",
            "yes, by `scan`",
            `${show("private.candidate.top3")} (${get("private.candidate.first").value} ranked first)`,
          ],
          [
            "skills (`list`, `find`)",
            show("private.skills.listed"),
            show("private.skills.top3"),
          ],
          ["openskills", "lists installed skills", "no search"],
        ],
        [1, 2],
      ) +
      "\n\n" +
      from("private.candidate.top3"),
    setup:
      markdown(
        ["", "Commands", "Time, median", "What the assistants get"],
        setups.map(([key, name, result]) => [
          name,
          show(`setup.${key}.commands`),
          show(`setup.${key}.ms`),
          result,
        ]),
        [1, 2],
      ) +
      "\n\n" +
      from("setup.candidate.ms"),
  };
}

// Replace the text between <!-- comparison:NAME --> and <!-- /comparison -->.
export function fillBlocks(text: string, blocks: Record<string, string>) {
  return text.replace(
    /(<!-- comparison:(\w+) -->\n)[\s\S]*?(<!-- \/comparison -->)/g,
    (_, open: string, name: string, close: string) => {
      if (!(name in blocks)) throw Error(`Unknown comparison block: ${name}`);
      return `${open}\n${blocks[name] ? blocks[name] + "\n\n" : ""}${close}`;
    },
  );
}
export const DOC_FILES = ["docs/COMPARISON.md", "README.md"];

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const summary = summarize();
  writeFileSync(
    join(RUNS, "summary.json"),
    JSON.stringify(summary, null, 2) + "\n",
  );
  const blocks = markdownBlocks(summary);
  for (const file of DOC_FILES)
    writeFileSync(
      file,
      fillBlocks(readFileSync(file, "utf8").replace(/\r\n/g, "\n"), blocks),
    );
  console.log(
    `Summarized ${summary.runs.join(", ")} into ${Object.keys(summary.metrics).length} numbers.`,
  );
}
