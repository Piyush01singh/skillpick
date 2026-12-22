# Skillpick and Vercel Skills

[Vercel Skills](https://github.com/vercel-labs/skills), run as `npx skills`,
installs skills from repositories into your assistants and keeps them updated.
Skillpick helps you or your assistant choose a skill for a task. You can
[use both](#use-both).

<!-- comparison:status -->

**Skillpick 1.0.0 is not published yet. npm serves 1.0.0-preview.4, which has search, setup, `use` and `update` but not `find`, `add`, `remove`, `local`, `scan`, `import`, `refresh` or `try`.**

<!-- /comparison -->

## Summary

<!-- comparison:summary -->

|  | Vercel Skills | Skillpick | Ahead |
| --- | --- | --- | --- |
| Purpose | Installs skills into your assistants' folders, then updates and removes them | Picks up to three skills for a task you describe, then loads the one you choose | Depends |
| How you find a skill | `skills find` searches the skills.sh directory by keyword or GitHub owner, or with a picker | `skillpick search` ranks a catalog on your computer against a task description | Depends |
| Several goals typed as one sentence | 4 of 27 goals covered | 18 of 27 goals covered | **Skillpick** |
| One short keyword search per goal | 27 of 27 goals covered | Not measured this way. One sentence covered 18 of 27 | **Vercel Skills** |
| Search works offline | No: 0 of 10 searches succeeded | Yes, once the catalog is downloaded: 10 of 10 succeeded | **Skillpick** |
| Finding your private skills by task | 0 of 5 found, because the search covers the public directory. It can install and list private skills | 5 of 5 in the top three after `skillpick scan` | **Skillpick** |
| Install size (download) | 1.1 MB | 76.5 MB | **Vercel Skills** |
| Download up to the first search result | 1.2 MB | About 108 MB, catalog included (calculated) | **Vercel Skills** |
| Assistants supported | 78 documented | 17 configured | **Vercel Skills** |
| Where skills can come from | Any Git repository you can reach, including private ones, plus web URLs, local folders and npm packages | A fixed catalog of 1,200 skills, public GitHub repositories you import and local skill folders you scan | **Vercel Skills** |
| Keeping installed skills current | `skills check` and `skills update`, and a lock file that restores the same set elsewhere | The catalog updates as a whole. Import a repository again to update its skills | **Vercel Skills** |
| Integrity checking | Records a commit and content hash for project skills, can fail on a mismatch, and shows skills.sh audit results for public GitHub sources | Checks the catalog's release signature and each file's SHA-256 before use. Imports record the exact commit | Depends |
| Usage telemetry by default | On and anonymous. `DISABLE_TELEMETRY=1` turns it off, along with audit lookups | Off unless you opt in | **Skillpick** |
| Node.js version | 22.20 or later | 20 or later | **Skillpick** |
| Command equivalents | `find`, `add`, `use`, `list`, `check`, `remove` | `find`, `add`, `use`, `local`, `refresh`, `remove`. The command table explains each | Depends |

<!-- /comparison -->

"Depends" means the tools do different things and neither is simply better.
Figures come from a small test written by Skillpick's own author, so read
[the limits](#limits) before relying on them. Statements about Vercel Skills
without a figure come from its
[1.12.2 documentation](https://github.com/vercel-labs/skills/blob/v1.12.2/README.md),
read on 22 December 2026.

No claim is made about token use, task success or time saved. None was measured.

## Commands

<!-- comparison:commands -->

| To | Vercel Skills | Skillpick | Difference |
| --- | --- | --- | --- |
| Search | `npx skills find playwright` | `skillpick find --human "Test a login form with Playwright"` | `find` is another name for `search`. Skills searches skills.sh; Skillpick searches its local catalog and your scanned skills. |
| Add from GitHub | `npx skills add owner/repo --skill name` | `skillpick add owner/repo --skill name` | `add` is another name for `import`. Skills writes to assistant folders. Skillpick keeps a copy for its own search, and only reads public GitHub repositories. |
| Read one skill | `npx skills use owner/repo@name` | `skillpick use owner/repo/name` | Skillpick takes an ID from its search results, not any repository. |
| List your skills | `npx skills list` | `skillpick local` | `skillpick list` is different: it shows this project's pinned and blocked skills. |
| Check for updates | `npx skills check` | `skillpick refresh --check-imports` | Skillpick also rescans your local skill folders. |
| Update | `npx skills update` | `skillpick add owner/repo` | Adding again shows what changed and asks first. `skillpick update` is different: it refreshes the public catalog. |
| Remove | `npx skills remove name` | `skillpick remove name` | Skillpick removes only what it imported. Both also accept `owner/repo`. |
| Connect an assistant | `npx skills add owner/repo -a codex` | `skillpick setup --agent codex` | Skills copies or links the skill's files. Skillpick adds its search as an MCP server. |

Skillpick has no equivalent of `skills sync`, `skills config`, creating a skill with `skills init`, or restoring a lock file with `skills install`. `skillpick init` starts a file of project preferences and `skillpick install` connects assistants.

<!-- /comparison -->

Sources: the Skills
[command reference](https://github.com/vercel-labs/skills/blob/v1.12.2/docs/commands.md)
and `skillpick --help`.

## Use both

Choose with Skillpick, install with Skills. A public result shows the skill's
name, and its ID starts with the repository, which is what Skills asks for.
Skills installs the repository's current version, which can be newer than the
catalog's.

```sh
skillpick search --human "Write a failing test first, then implement the feature"
npx skills add addyosmani/agent-skills --skill test-driven-development
```

Install with Skills, then let Skillpick search what you have. `scan` reads the
folders that Skills writes to.

```sh
npx skills add owner/repo
skillpick scan
skillpick search --human "describe a task that one of them covers"
```

## Method

[`scripts/compare.mjs`](../scripts/compare.mjs) runs every step with a new,
empty home folder, npm cache and project, a cleared environment and
`DISABLE_TELEMETRY=1`. Bytes are socket bytes of every Node process plus the git
traffic through a local counting proxy. "Offline" refuses non-local connections
inside Node and git. Tools are interleaved. Treat time differences under about
30% as noise.

"Candidate" is a package built from this repository and installed from a local
file, with a local, unsigned build of its catalog. "preview.4" is the published
`1.0.0-preview.4` with its real catalog download.
[OpenSkills](https://github.com/numman-ali/openskills), which installs skills and
lists them in `AGENTS.md`, was measured alongside. Each run file records the
exact versions, date and hardware.

An asterisk marks a figure that is not one end-to-end measurement:

- **Candidate download** adds the package file, and for the first result the
  light catalog archive, to the measured bytes.
- **Candidate time** leaves those downloads out, so it is not comparable with
  the other times.

### Clean global install

<!-- comparison:install -->

|  | Time, median | Range | Downloaded | On disk |
| --- | ---: | ---: | ---: | ---: |
| skills | 10.1 s | 4.4 s to 11.2 s | 1.1 MB | 4.1 MB |
| openskills | 14.5 s | 9.0 s to 17.4 s | 3.5 MB | 1.8 MB |
| Skillpick preview.4 | 14.7 s | 10.8 s to 15.7 s | 76.4 MB | 94.5 MB |
| Skillpick candidate | 10.3 s\* | 6.0 s to 14.7 s | 76.5 MB\* | 94.8 MB |

Source: [run1](comparison/run1.json), 2026-12-21 UTC, n = 5 runs.

<!-- /comparison -->

### First useful result

From an empty npm cache, using `npx` style execution. The task was "Test a login
form with Playwright".

<!-- comparison:first -->

|  | Steps | Time, median | Downloaded |
| --- | --- | ---: | ---: |
| skills, sentence | `skills find` with the task | 3.5 s (n=3) | 1.2 MB |
| skills, keyword | `skills find playwright` | 3.8 s (n=3) | 1.2 MB |
| Skillpick preview.4 | `update`, then `search` | 30.2 s (n=2) | 134 MB |
| Skillpick candidate | `try`, catalog already on disk | 6.9 s\* (n=3) | 108 MB\* |
| openskills | `install anthropics/skills`, then `list` (no search) | 10.9 s (n=3) | 7.5 MB |

1 of 3 preview.4 runs failed because the catalog download gave up. Failed runs are left out of the median.

Source: [run1](comparison/run1.json), 2026-12-21 UTC, n = 3 runs.

<!-- /comparison -->

The tools also differ in what they return. For the top names of each run, see
`first.*.samples[].top` in the raw file.

### Repeat search after setup

<!-- comparison:repeat -->

|  | Online, median | Offline success | Offline, median | Network per search |
| --- | ---: | ---: | ---: | ---: |
| `skills find playwright` | 1.2 s | 0 of 10 | fails | 5 KB |
| Skillpick candidate `search` | 1.1 s | 10 of 10 | 1.0 s | none |
| Skillpick preview.4 `search` | 1.0 s | 10 of 10 | 1.0 s | none |
| `openskills list` (not a search) | 0.23 s | 10 of 10 | 0.23 s | none |

Source: [run2](comparison/run2.json), 2026-12-21 UTC, n = 10 searches.

<!-- /comparison -->

### Several goals in one task

A goal counts as covered when the name of a returned skill matches a pattern
fixed before the first run. Tasks and patterns are in the script. Only names are
judged, because `skills find` prints no description.

<!-- comparison:relevance -->

| How it was asked | Goals covered | Tasks fully covered |
| --- | ---: | ---: |
| Skillpick candidate, whole sentence, top 3 | 18 of 27 | 5 of 12 |
| Skillpick preview.4, whole sentence, top 3 | 18 of 27 | 5 of 12 |
| `skills find`, whole sentence, top 3 | 4 of 27 | 0 of 12 |
| `skills find`, whole sentence, all results | 4 of 27 | 0 of 12 |
| `skills find`, one short query per goal, top 3 each | 27 of 27 | 12 of 12 |

Source: [run3](comparison/run3.json), 2026-12-21 UTC, n = 12 tasks.

<!-- /comparison -->

### Private skills

Skills written into the project's `.claude/skills`, then one task-style query
each, not naming the skill.

<!-- comparison:private -->

|  | Listed after adding | Found by task, top 3 |
| --- | ---: | ---: |
| Skillpick (`scan`, then `search`) | yes, by `scan` | 5 of 5 (4 ranked first) |
| skills (`list`, `find`) | 5 of 5 | 0 of 5 |
| openskills | lists installed skills | no search |

Source: [run1](comparison/run1.json), 2026-12-21 UTC, n = 5 private skills.

<!-- /comparison -->

All three can handle private skills: Skills and OpenSkills install them from
local paths or private repositories, and an assistant can read their
descriptions. The measured difference is only searching them by task. Skillpick's
private matching is by keyword, so wording that shares no words with a skill's
name or description will miss.

### Assistant setup

Connect Claude Code, Codex and Cursor from local files, offline. **The results
are not equivalent**, so the times are not a contest. Skillpick's time excludes
downloading a catalog, which had been copied in.

<!-- comparison:setup -->

|  | Commands | Time, median | What the assistants get |
| --- | ---: | ---: | --- |
| Skillpick candidate `setup` | 1 | 1.5 s | MCP server in 3 configs, router and 8 guides, catalog search |
| skills `add` | 1 | 0.38 s | the added skill's files |
| openskills `install`, `sync` | 2 | 0.48 s | the skill's files and an `AGENTS.md` entry |

Source: [run2](comparison/run2.json), 2026-12-21 UTC, n = 5 runs.

<!-- /comparison -->

## Limits

- The author of Skillpick's documentation wrote the tasks and patterns. This is
  not an independent evaluation, and the number of tasks is small.
- The per-goal row is generous to `skills find`: each query is the goal's label,
  so matching names are likely. It also needs a person, or an agent, to split
  the task and make several requests. Skillpick was not measured that way.
- `skills find` is built for keywords, not sentences.
- The two tools search different catalogs.
- Name matching misses good answers, for example `pr-review-expert` for a
  security review.
- For runs 1 to 3, the machine was shared: CPU load read 96% when the first pass
  began and 8 to 19% later. `skills@1.12.1` asks for Node 22.20 or later and ran
  on 22.16.0 with an engine warning.
- Not measured: token use, whether an assistant completes tasks better, macOS
  and Linux, other networks, a published 1.0.0, and Skillpick inside Cursor,
  Copilot, Gemini CLI, OpenCode or Antigravity.

## Run it again

```sh
pnpm install && pnpm build && npm pack
node scripts/compare.mjs --candidate piyush01singh-skillpick-1.0.0.tgz \
  --catalog catalog/build --out docs/comparison/run4.json --runs 5
pnpm compare:summary
pnpm site:build
```

The measurement needs a copy of the built catalog, downloads about 1.5 GB at
five runs and takes about half an hour. `compare:summary` takes each section from
the newest run that contains it, writes
[`summary.json`](comparison/summary.json) and refreshes the tables here and in
the README. `site:build` updates the website from the same file. Raw runs:
[run1](comparison/run1.json), [run2](comparison/run2.json) and
[run3](comparison/run3.json), which repeats only the relevance section after a
routing change.
