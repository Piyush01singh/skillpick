# Private skills, recommendations and collections

Skillpick can route your own skills next to the public catalog. Skill content
is read and stored on this machine only. Nothing is executed during discovery
or import, and local skill ids, names and content are never put in telemetry.

## Scan

```sh
skillpick scan            # record this project's and your user skills
skillpick scan --dry-run  # show what would be recorded
skillpick refresh         # rescan and report added, changed and removed
skillpick scan --clear    # forget discovered skills (imports remain)
skillpick local           # list your own skills that search can use here
```

Scanning is opt-in: search ignores local skills until you run it. The registry
is `~/.skillpick/local.json`.

| Scope | Folders |
| --- | --- |
| Project | `.agents/skills`, `.claude/skills`, `.codex/skills`, `.gemini/skills`, `.opencode/skills`, `.cursor/skills`, `.github/skills`, `.devin/skills`, `.cline/skills`, `.kiro/skills`, `.qwen/skills`, `.warp/skills`, `.junie/skills`, `.factory/skills`, `.kilo/skills` |
| User | `~/.agents/skills`, `~/.claude/skills`, `~/.codex/skills`, `~/.gemini/config/skills`, `~/.gemini/antigravity/skills`, `~/.gemini/skills`, `~/.config/opencode/skills`, `~/.cursor/skills`, `~/.copilot/skills`, `~/.config/devin/skills` (Windows: `%APPDATA%\devin\skills`), `~/.cline/skills`, `~/.kiro/skills`, `~/.config/amp/skills`, `~/.qwen/skills`, `~/.warp/skills`, `~/.junie/skills`, `~/.factory/skills`, `~/.kilo/skills`, `~/.config/agents/skills` |

`CLAUDE_CONFIG_DIR`, `CODEX_HOME` and `XDG_CONFIG_HOME` are honored. Skills
installed by the [Skills CLI](https://github.com/vercel-labs/skills) are found
through `.agents/skills` and its links, and their source is read from
`skills-lock.json` or `~/.agents/.skill-lock.json`.

- The project is the nearest folder with `.git`, `.skillpick.lock` or
  `skills-lock.json`. One project's skills are never offered in another.
- A link is followed only into a known skill folder (or, for a project, inside
  that project). To trust another location, such as a dotfiles repository, use
  `skillpick scan --allow-root <path>`.
- Links inside a skill folder are ignored. Limits are 200 files and 10 MB per
  skill, with `SKILL.md` up to 200 KB.
- Skills that Skillpick itself installed are not listed twice.
- When names collide, project wins over import, and import over user. Different
  content under one name is reported as a conflict.
- If a file changes after a scan, loading it fails until you run
  `skillpick refresh`.

## Search and load

`skillpick search` and the MCP tools `find_skills`, `load_skill` and
`read_skill_file` include private skills. Ids start with `local/`, and results
carry `origin`. A private skill appears only on a clear match; otherwise the
public reply is unchanged. `skillpick off <name>` excludes a skill in the
current project and `skillpick pin <name>` prefers it. For `use`, `pin` and
`off`, a name that also exists in the public catalog refers to the public
skill; use the `local/...` id for yours.

Private skills are found by meaning as well as by shared words, in both light and
full mode. The comparison runs on your computer from each skill's name and
description. It does not read the skill's body, so a clear description helps. In
[a test with 30 private skills](../benchmarks/ROUTING.md#private-skills) the right
one came first for 81% of requests, up from 62% with keywords alone.

## Import

```sh
skillpick import owner/repository --dry-run          # review only
skillpick import owner/repository                    # review, then confirm
skillpick import owner/repository@v1.2.0 --skill release-notes --yes
skillpick remove release-notes                       # one skill, by name or ID
skillpick remove owner/repository                    # everything from there
```

`skillpick add` is the same command as `import`, and `rm` the same as `remove`.
Import stores a copy for Skillpick's search and MCP tools. It does not write to
an assistant's skill folder; the [Skills CLI](https://github.com/vercel-labs/skills)
does that. `import owner/repository --remove` also still works.

Import downloads one archive of a public GitHub repository and records the
commit it came from, the source URL and the license. The review lists each
skill, its license and any scripts. Without a terminal, `--yes` is required.
Skills without a recognized license are skipped unless you pass
`--allow-unknown-license`. Running import again updates only the skills you
chose before and lists new ones under `available`; add `--skill <name>` or `--all`
to import those. It shows what changed and asks
again before replacing it. `skillpick refresh --check-imports` compares
imports with upstream without changing them.

## Warnings

`scan` and `import` read a skill's text with static rules and record what
stands out, such as a command that downloads and runs code, hidden characters,
instructions to ignore rules, or a bundled `node_modules` folder (which is never
read or imported). The warnings appear in the import review, in search results
and when the skill is loaded.

A warning is not proof of harm, and no warning does not mean a skill is safe.
Security guides often warn because they quote attacks. Read a skill before you
trust it. Run `skillpick refresh` to check skills recorded by an older version,
and import again to check old imports.

## Recommend

The new flags below require a release containing this change. With the
1.1.1 package, use plain `skillpick recommend`. For a source checkout,
populate a matching cache using the published CLI's `try` command first.
Unreleased builds reject downloads signed for a different revision.

`skillpick recommend` reads manifest files in the project (for example
`package.json`, `go.mod` or `Dockerfile`), then suggests public and private
skills and matching collections. The default output is JSON and the
default search works offline with your cached catalog and scanned guides.

```sh
skillpick recommend --human --download
skillpick recommend --json
```

The first command only downloads a verified light catalog when a supported
signal exists and no catalog is active. It leaves assistant settings alone.
Omit `--download` to prevent downloads. Run from the repository root.
Detection uses root files, not a recursive scan of workspace packages.
It considers up to eight matching technology categories and returns up to
six distinct guides. Dependencies suggest possible tasks, not proof of intent.

For example, a Next.js project using `@prisma/client` can get separate
App Router and Prisma guides. For Python the preview also checks direct
FastAPI, Django and pytest requirements in `requirements.txt`, and arrays
under `project.dependencies` and `dependency-groups` in `pyproject.toml`.
It skips linked files and files above 256 KiB for those checks. It does
not evaluate environment markers, follow includes or install anything.

Inspect IDs and warnings locally. Opening a link-only guide can contact
GitHub. Avoid sharing the raw output because it can contain project paths
and private guide names.

## Collections

```sh
skillpick collection list
skillpick collection add saas --agent claude-code
skillpick collection remove saas --agent claude-code
```

Collections: `saas`, `frontend`, `production-readiness`, `mobile` and
`code-quality`. Add `--project` to install into the current project, or
`--dry-run` to preview.

Each manifest in `collections/` lists the skill, why it is included, license,
attribution, source commit and the SHA-256 of every file. Installing uses the
local catalog when the bytes match and otherwise downloads the pinned files
from GitHub. Every file is verified before anything is written. Running `add`
again updates unchanged files. Edited files, same-named skills from elsewhere
and Skills CLI links are left alone and reported. `remove` deletes only
unedited files that no other installed collection uses. Some skills include
scripts; review them before running.

Collections contain public catalog skills only. No command publishes or shares
private skills.

Maintainers regenerate provenance after reviewing the picks:

```sh
pnpm exec tsx scripts/collections.ts path/to/catalog/build
```
