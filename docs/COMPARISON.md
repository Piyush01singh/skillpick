# Skillpick and Vercel Skills

[Vercel Skills](https://github.com/vercel-labs/skills), run as `npx skills`,
installs skills from repositories into your assistants and keeps them updated.
Skillpick helps you or your assistant choose a skill for a task. You can
[use both](#use-both).

<!-- comparison:status -->

<!-- /comparison -->

## Summary

<!-- comparison:summary -->

|  | Vercel Skills | Skillpick | Ahead |
| --- | --- | --- | --- |
| Purpose | Installs skills into your assistants' folders, then updates and removes them | Picks up to three skills for a task you describe, then loads the one you choose | Depends |
| How you find a skill | `skills find` searches the skills.sh directory on its server, matching sentences by meaning, or by GitHub owner or with a picker | `skillpick search` ranks a catalog on your computer against a task description | Depends |
| Several goals typed as one sentence | 4 of 27 goals covered | 20 of 27 goals covered with semantic search, 18 of 27 with the light download | **Skillpick** |
| One short keyword search per goal | 27 of 27 goals covered | Not measured this way. One sentence covered 20 of 27 | **Vercel Skills** |
| Search works offline | No: 0 of 10 searches succeeded | Yes, once the catalog is downloaded: 10 of 10 succeeded | **Skillpick** |
| Finding your private skills by task | 0 of 5 found, because the search covers the public directory. It can install and list private skills | 5 of 5 in the top three after `skillpick scan` | **Skillpick** |
| Package download | 1.2 MB | 10.3 MB. Searching also needs a catalog, see the next rows | **Vercel Skills** |
| Download up to the first search result | 1.2 MB | About 26.7 MB with `try` or `--light`, without the search models (calculated) | **Vercel Skills** |
| Download for the best search quality | 1.2 MB. Its search runs on skills.sh | About 89.8 MB, because the models run on your computer (calculated) | **Vercel Skills** |
| Assistants supported | 78 documented | 17 configured | **Vercel Skills** |
| Where skills can come from | Any Git repository you can reach, including private ones, plus web URLs, local folders and npm packages | A fixed catalog of 1,200 skills, public GitHub repositories you import and local skill folders you scan | **Vercel Skills** |
| Keeping installed skills current | `skills check` and `skills update`, and a lock file that restores the same set elsewhere | The catalog updates as a whole. Import a repository again to update its skills | **Vercel Skills** |
| Integrity checking | Records a commit and content hash for project skills, can fail on a mismatch, and asks before installing a skill that skills.sh security audits flag | Checks the catalog's release signature and each file's SHA-256 before use. Imports record the exact commit and get warnings from static rules, not audits | Depends |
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
| Update | `npx skills update` | `skillpick add owner/repo` | Adding again updates the skills you chose before, shows what changed and asks first. `skillpick update` is different: it refreshes the public catalog. |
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

## Do you need either?

Not always. Assistants already choose among the skills you have installed. Claude
Code puts every skill's name in front of the model, and
[starts dropping descriptions](https://code.claude.com/docs/en/skills) when the
list passes 1% of the context window. With a handful of skills you know well,
install them and stop there.

Research on whether skills help points both ways:

- [SkillsBench](https://arxiv.org/abs/2602.12670) measured pass rates rising from
  33.9% to 50.5% with hand-picked skills. A later
  [audit](https://arxiv.org/abs/2611.33943) lowered the average gain slightly and
  still found it real.
- When agents had to find skills themselves among 34,000,
  [the gain shrank](https://arxiv.org/abs/2604.04323), in the hardest settings
  to almost nothing.

So the choice of skill matters, and a wrong one is not free. Neither study tested
Skillpick or Vercel Skills.

## Where the skills come from

An assistant acts on a skill's text, so its source matters. In December 2026
[malicious copies of popular skills](https://vercel.com/kb/bulletin/security-bulletin-malicious-agent-skills-listed-on-skills-sh)
reached the Hot and Trending lists on skills.sh. Vercel removed one group of
sources and was still investigating others when this page was written. Compare the
owner and repository before you install.

Skillpick's catalog is a fixed list of 43 GitHub repositories, each pinned to one
commit and covered by the release signature. New repositories cannot add
themselves, and a later change to a listed one does not reach you until the
catalog is rebuilt. That is a smaller target, not a guarantee: the skills are
checked by static rules, not audited by a person. `skillpick add` accepts any
public repository, so the same care applies there.

## Other skill routers

These tools also choose a skill for a task. The rows come from their READMEs, read
on 25 December 2026. None was installed or measured here, so this says what each
is for, not which one picks better.

| | Skillpick | [SkillRoute](https://github.com/jestatsio/skillroute) | [skill-router](https://github.com/hussi9/skill-router) | [SkillRouter](https://github.com/zhengyanzhao1997/SkillRouter) |
| --- | --- | --- | --- | --- |
| What it searches | A signed catalog of 1,200 skills, plus your own | Your own skill folders, after you index them | The skills installed in Claude Code | A research pool of about 80,000 skills |
| When it acts | When the assistant calls it over MCP, or from the command line | The same | On every prompt, through Claude Code hooks, before the first action | From evaluation scripts |
| How it ranks | Word vectors and keywords, plus two small local models in full mode | Several backends, by default local tokens in one SQLite file | Local index. With an API key, a hosted model chooses | Two local models with 0.6 billion parameters each |
| Prompt leaves the computer | No | No with the default backend | Only if you set an API key | No |
| Needs | Node.js 20 | Node.js 20 and uv, or Python 3.11 | Claude Code and Python 3 | Python and room for both models |
| Install as a plugin | Claude Code, Codex | Claude Code, Codex | Claude Code | No |
| Better than Skillpick at | | Showing evidence for each match, asking a question when unsure, a visual map | Acting without being asked, and making the assistant follow the choice | Very large collections |

Choose Skillpick when you want skills you do not have yet, or one search across
many assistants. If you only use Claude Code and want routing on every prompt,
skill-router does that and Skillpick does not.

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
| skills | 3.2 s | 2.6 s to 3.6 s | 1.2 MB | 4.1 MB |
| openskills | 8.5 s | 6.4 s to 9.8 s | 3.4 MB | 1.8 MB |
| Skillpick preview.4 | 5.5 s | 5.0 s to 8.7 s | 76.4 MB | 94.5 MB |
| Skillpick candidate | 3.5 s\* | 3.0 s to 4.2 s | 10.3 MB\* | 29.0 MB |

Source: [run5](comparison/run5.json), 2026-12-25 UTC, n = 5 runs.

<!-- /comparison -->

### First useful result

From an empty npm cache, using `npx` style execution. The task was "Test a login
form with Playwright".

<!-- comparison:first -->

|  | Steps | Time, median | Downloaded |
| --- | --- | ---: | ---: |
| skills, sentence | `skills find` with the task | 4.2 s (n=5) | 1.2 MB |
| skills, keyword | `skills find playwright` | 4.7 s (n=5) | 1.2 MB |
| Skillpick preview.4 | `update`, then `search` | 26.5 s (n=5) | 134 MB |
| Skillpick candidate | `try`, catalog already on disk | 5.2 s\* (n=5) | 26.7 MB\* |
| openskills | `install anthropics/skills`, then `list` (no search) | 13.7 s (n=5) | 7.7 MB |

Source: [run5](comparison/run5.json), 2026-12-25 UTC, n = 5 runs.

<!-- /comparison -->

The tools also differ in what they return. For the top names of each run, see
`first.*.samples[].top` in the raw file.

### Repeat search after setup

<!-- comparison:repeat -->

|  | Online, median | Offline success | Offline, median | Network per search |
| --- | ---: | ---: | ---: | ---: |
| `skills find playwright` | 1.4 s | 0 of 10 | fails | 5 KB |
| Skillpick candidate `search` | 1.3 s | 10 of 10 | 1.3 s | none |
| Skillpick preview.4 `search` | 1.2 s | 10 of 10 | 1.2 s | none |
| `openskills list` (not a search) | 0.26 s | 10 of 10 | 0.27 s | none |

Source: [run5](comparison/run5.json), 2026-12-25 UTC, n = 10 searches.

<!-- /comparison -->

### Several goals in one task

A goal counts as covered when the name of a returned skill matches a pattern
fixed before the first run. Tasks and patterns are in the script. Only names are
judged, because `skills find` prints no description.

<!-- comparison:relevance -->

| How it was asked | Goals covered | Tasks fully covered |
| --- | ---: | ---: |
| Skillpick candidate, whole sentence, top 3 | 20 of 27 | 6 of 12 |
| Skillpick preview.4, whole sentence, top 3 | 18 of 27 | 5 of 12 |
| `skills find`, whole sentence, top 3 | 4 of 27 | 0 of 12 |
| `skills find`, whole sentence, all results | 4 of 27 | 0 of 12 |
| `skills find`, one short query per goal, top 3 each | 27 of 27 | 12 of 12 |

Source: [run5](comparison/run5.json), 2026-12-25 UTC, n = 12 tasks.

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

Source: [run5](comparison/run5.json), 2026-12-25 UTC, n = 5 private skills.

<!-- /comparison -->

All three can handle private skills: Skills and OpenSkills install them from
local paths or private repositories, and an assistant can read their
descriptions. The measured difference is only searching them by task.

### Assistant setup

Connect Claude Code, Codex and Cursor from local files, offline. **The results
are not equivalent**, so the times are not a contest. Skillpick's time excludes
downloading a catalog, which had been copied in.

<!-- comparison:setup -->

|  | Commands | Time, median | What the assistants get |
| --- | ---: | ---: | --- |
| Skillpick candidate `setup` | 1 | 1.8 s | MCP server in 3 configs, router and 8 guides, catalog search |
| skills `add` | 1 | 0.53 s | the added skill's files |
| openskills `install`, `sync` | 2 | 0.63 s | the skill's files and an `AGENTS.md` entry |

Source: [run5](comparison/run5.json), 2026-12-25 UTC, n = 5 runs.

<!-- /comparison -->

## Limits

- The author of Skillpick's documentation wrote the tasks and patterns. This is
  not an independent evaluation, and the number of tasks is small.
- The per-goal row is generous to `skills find`: each query is the goal's label,
  so matching names are likely. It also needs a person, or an agent, to split
  the task and make several requests. Skillpick was not measured that way.
- `skills find` also matches sentences by meaning on the skills.sh server. The
  sentence row is what it returned for these tasks on the date measured.
- The two tools search different catalogs.
- Name matching misses good answers, for example `pr-review-expert` for a
  security review.
- The machine was shared with other work, so times vary: see the ranges in the
  run files. `skills` asks for Node 22.20 or later and ran on 22.16.0 with an
  engine warning.
- Not measured: token use, whether an assistant completes tasks better, macOS
  and Linux, other networks, a published 1.0.0, and Skillpick inside Cursor,
  Copilot, Gemini CLI, OpenCode or Antigravity.

## Run it again

```sh
pnpm install && pnpm build && npm pack
node scripts/compare.mjs --candidate piyush01singh-skillpick-1.0.0.tgz \
  --catalog catalog/build --out docs/comparison/run6.json --runs 5
pnpm compare:summary
pnpm site:build
```

The measurement needs a copy of the built catalog, downloads about 1.5 GB at
five runs and takes about half an hour. `compare:summary` takes each section from
the newest run that contains it, writes
[`summary.json`](comparison/summary.json) and refreshes the tables here and in
the README. `site:build` updates the website from the same file. Raw runs:
[run1](comparison/run1.json), [run2](comparison/run2.json),
[run3](comparison/run3.json) (relevance only), [run4](comparison/run4.json), and
[run5](comparison/run5.json), the current one, which measures searching by meaning
in light mode. A little other work ran on the machine during run5, so prefer its
counts to its times.
