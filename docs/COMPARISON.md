# Skillpick, Vercel Skills and OpenSkills

Measured 22 December 2026. **Skillpick 1.0.0 was not published.** "Candidate"
means a tarball packed from this repository before the last routing changes,
with a local, unsigned build of the 1.0.0 catalog. The published Skillpick at
that date was `1.0.0-preview.4`, measured with its real catalog download.

The tools solve different problems. [Vercel Skills](https://github.com/vercel-labs/skills)
installs, updates and removes skills from any repository and searches the
[skills.sh](https://skills.sh/docs) directory. [OpenSkills](https://github.com/numman-ali/openskills)
installs skills and lists them in `AGENTS.md`; it has no search. Skillpick
searches a fixed catalog, plus your own skills, for a task.

## Short version

Measured advantages for the candidate, each the same in repeated runs:

1. **Task search works offline.** The repeated search succeeded 20 of 20 times
   without network; `skills find` 0 of 20. OpenSkills has no search.
2. **Private skills can be found by what they do.** 5 of 5 appeared in the top
   three; `skills find` found none, since it searches the public directory.
3. **A several-goal task typed as one sentence.** 18 of 27 goals covered,
   against 4 of 27 for `skills find` given the same sentence. This reverses when
   a person splits the task: see below.

Where the others win:

- **Install size.** Skills is about 1.1 MB and OpenSkills 3.5 MB downloaded;
  Skillpick is about 76 MB from npm, before its catalog.
- **Per-goal keyword search.** With one short query per goal, `skills find`
  covered 27 of 27 goals.
- **Speed of setup and listing.** 0.4 to 0.5 s against 1.5 s.
- **Reach.** Skills documents 78 assistants; Skillpick configures seven.
- **Choice.** Skills can install from any repository and shows install counts.
  Skillpick searches a snapshot of 1,200 skills.

No claim about token use, task success or time saved is made: none was measured.

## Method

[`scripts/compare.mjs`](../scripts/compare.mjs) runs every step with a new,
empty home folder, npm cache and project, a cleared environment and
`DISABLE_TELEMETRY=1`. Bytes are socket bytes of every Node process plus the git
traffic through a local counting proxy. "Offline" refuses non-local connections
inside Node and git. Tools are interleaved. Versions: `skills@1.12.1`,
`openskills@1.5.0`, `@piyush01singh/skillpick@1.0.0-preview.4` and the candidate.

Hardware: Intel i5-11300H, 8 threads, 16 GB, Windows 11, Node 22.16.0, one home
connection. `skills@1.12.1` asks for Node 22.20 or later; it ran on 22.16.0 with an
engine warning. The machine was shared: CPU load read 96% when the first pass began
and 8 to 19% later. Treat time differences under about 30% as noise.

```sh
pnpm install && pnpm build && npm pack
node scripts/compare.mjs --candidate piyush01singh-skillpick-1.0.0.tgz \
  --catalog catalog/build --out run.json --runs 5
```

It needs a copy of the built catalog, downloads about 1.5 GB at five runs and
takes about half an hour. Raw results: [run1](comparison/run1.json),
[run2](comparison/run2.json); [run3](comparison/run3.json) repeats only the
relevance section after the last routing changes.

## Clean global install

Median of 5.

| | Time | Downloaded | On disk |
| --- | ---: | ---: | ---: |
| skills | 10.1 s | 1.1 MB | 4.1 MB |
| openskills | 14.5 s | 3.5 MB | 1.8 MB |
| Skillpick preview.4 | 14.7 s | 76.4 MB | 94.5 MB |
| Skillpick candidate | 10.3 s* | 0.8 MB + 75.6 MB tarball* | 94.8 MB |

\* The candidate was installed from a local file, so its time leaves out the
75.6 MB download and is not comparable. Expect it to behave like preview.4.

## First useful result

From an empty npm cache, using `npx` style execution. Median of 3.

| | Task | Time | Downloaded |
| --- | --- | ---: | ---: |
| skills, sentence | "Test a login form with Playwright" | 3.5 s | 1.2 MB |
| skills, keyword | "playwright" | 3.8 s | 1.2 MB |
| Skillpick preview.4 (`update`, `search`) | the sentence | 30.2 s (n=2) | 133.8 MB |
| Skillpick candidate (`try`) | the sentence | 6.9 s** | 0.8 MB** |
| openskills (`install anthropics/skills`, `list`) | none, no search | 10.9 s | 7.5 MB |

- One of three preview.4 runs failed: the catalog download gave up after three
  attempts. It is excluded from the median.
- ** Not an end-to-end number. The candidate's catalog was already on disk and
  its tarball was local. A real first run would also download the 75.6 MB
  package and the light catalog (31.3 MB as built locally), about 108 MB in all.
- Result quality differs. For the sentence, `skills find` listed browser and
  email agent skills first; for the keyword it listed Playwright skills with
  high install counts. Skillpick returned `e2e-testing-patterns`.

## Repeat search after setup

Median of 10 per run, two runs.

| | Online | Offline success | Offline time | Network per search |
| --- | ---: | ---: | ---: | ---: |
| `skills find playwright` | 1.2 to 1.5 s | 0/10, 0/10 | fails | about 5 KB |
| Skillpick candidate `search` | 1.1 s | 10/10, 10/10 | 1.0 s | none |
| Skillpick preview.4 `search` | 1.0 to 1.1 s | 10/10, 10/10 | 1.0 to 1.1 s | none |
| `openskills list` (not a search) | 0.23 s | 10/10, 10/10 | 0.23 s | none |

## Multi-goal relevance

12 tasks holding 27 goals. A goal counts as covered when the name of a returned
skill matches a pattern fixed before the run (both are in the script). Only
names are judged, because `skills find` prints no description.

| How it was asked | Goals covered | Tasks fully covered |
| --- | ---: | ---: |
| Skillpick candidate, whole sentence, top 3 | 18/27 | 5/12 |
| Skillpick preview.4, whole sentence, top 3 | 18/27 | 5/12 |
| `skills find`, whole sentence, top 3 | 4/27 | 0/12 |
| `skills find`, whole sentence, all results | 4 and 5/27 | 0/12 |
| `skills find`, one short query per goal, top 3 each | 27/27 | 12/12 |

Read with care:

- The author of Skillpick's documentation wrote the tasks and patterns. This is
  not an independent evaluation, and 12 tasks is a small sample.
- The per-goal row is generous to `skills find`: each query is the goal's label,
  so matching names are likely. It also needs a person, or an agent, to split
  the task and make 2 or 3 requests.
- `skills find` is built for keywords, not sentences.
- The two tools search different catalogs.
- Name matching misses good answers, for example `pr-review-expert` for a
  security review.
- The candidate shows no gain over preview.4 here. A rerun of this section with
  the routing changes included gave the same totals
  ([run3](comparison/run3.json)).

## Private skills

Five skills written into the project's `.claude/skills`, then one task-style
query each, not naming the skill.

| | Listed after adding | Found by task |
| --- | ---: | ---: |
| Skillpick (`scan`, then `search`) | 5/5 | 5/5 in top 3 (four ranked first) |
| skills (`list`, `find`) | 5/5 | 0/5 |
| openskills | lists installed skills | no search |

All three can handle private skills: Skills and OpenSkills install them from
local paths or private repositories, and an assistant can read their
descriptions. The measured difference is only searching them by task. Skillpick's
private matching is by keyword, so wording that shares no words with a skill's
name or description will miss.

## Assistant setup

Connect Claude Code, Codex and Cursor from local files, offline. Median of 5,
two runs. **The results are not equivalent.**

| | Commands | Time | Network | What the assistants get |
| --- | ---: | ---: | --- | --- |
| Skillpick candidate `setup` | 1 | 1.5 s | none | MCP server in 3 configs, router and 8 guides, catalog search |
| skills `add` | 1 | 0.4 s | none | the added skill's files |
| openskills `install`, `sync` | 2 | 0.5 s | none | the skill's files and an `AGENTS.md` entry |

Skillpick's time excludes downloading a catalog, which had been copied in.

## Not measured

Token use, whether an assistant completes tasks better, macOS and Linux, other
networks, a published 1.0.0, and Skillpick inside Cursor, Copilot, Gemini CLI,
OpenCode or Antigravity.
