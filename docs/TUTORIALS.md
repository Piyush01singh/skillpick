# Tutorials for each assistant

Except for [other assistants](#other-assistants), every command below was run on 22 December 2026 with a locally packed 1.0.0 on
Windows 11 and Node 22.16.0, in a temporary home folder. 1.0.0 was not yet
published, so the catalog was a local build copied into that folder. The
[demo](DEMO.md) shows the output.

No tutorial used a model or a chat session. They check that each app's settings
are written and, where noted, that the app itself sees the server.

| Assistant | ID | Checked inside the app |
| --- | --- | --- |
| [Claude Code](#claude-code) | `claude-code` | `claude mcp list` (2.1.332): Connected |
| [Codex](#codex) | `codex` | `codex mcp list` (0.172.0): listed and enabled |
| [Cursor](#cursor) | `cursor` | Not checked, app not installed |
| [GitHub Copilot CLI](#github-copilot-cli) | `copilot` | Not checked |
| [Gemini CLI](#gemini-cli) | `gemini-cli` | Not checked |
| [OpenCode](#opencode) | `opencode` | Not checked |
| [Antigravity](#antigravity) | `antigravity` | Not checked |
| [Ten more](#other-assistants) | See below | Not checked |

## Before any of them

```sh
npm install -g @piyush01singh/skillpick@latest
skillpick setup
skillpick doctor
```

For each assistant: preview, apply, restart the app, and ask it:

> Use Skillpick to find a guide for running tests on every pull request. Show
> the top matches and which you would load, then wait.

A connected assistant calls `find_skills`, then `load_skill` when you agree.

## Claude Code

```sh
skillpick setup --dry-run --agent claude-code
skillpick setup --yes --agent claude-code
claude mcp list
```

`claude mcp list` shows `skillpick: ... server.js claude-code - ✔ Connected`.
Setup adds the server to `~/.claude.json` and guides to `~/.claude/skills`.
Remove with `skillpick uninstall --agent claude-code --keep-data`, after which
`claude mcp list` no longer shows it.

## Codex

```sh
skillpick setup --dry-run --agent codex
skillpick setup --yes --agent codex
codex mcp list
codex mcp get skillpick
```

Setup adds `[mcp_servers.skillpick]` to `~/.codex/config.toml` and guides to
`~/.agents/skills`. Remove with
`skillpick uninstall --agent codex --keep-data`.

## Cursor

```sh
skillpick setup --dry-run --agent cursor
skillpick setup --yes --agent cursor
```

Setup writes `~/.cursor/mcp.json` and `~/.cursor/skills`. Check that Cursor's
MCP settings list `skillpick`. Remove with
`skillpick uninstall --agent cursor --keep-data`.

## GitHub Copilot CLI

```sh
skillpick setup --dry-run --agent copilot
skillpick setup --yes --agent copilot
```

Writes `~/.copilot/mcp-config.json` and `~/.copilot/skills`. Remove with
`skillpick uninstall --agent copilot --keep-data`.

## Gemini CLI

```sh
skillpick setup --dry-run --agent gemini-cli
skillpick setup --yes --agent gemini-cli
```

Writes `~/.gemini/settings.json` and `~/.gemini/skills`. Remove with
`skillpick uninstall --agent gemini-cli --keep-data`.

## OpenCode

```sh
skillpick setup --dry-run --agent opencode
skillpick setup --yes --agent opencode
```

Writes `~/.config/opencode/opencode.json` and `~/.config/opencode/skills`.
Remove with `skillpick uninstall --agent opencode --keep-data`.

## Antigravity

```sh
skillpick setup --dry-run --agent antigravity
skillpick setup --yes --agent antigravity
```

Writes `~/.gemini/config/mcp_config.json` and `~/.gemini/config/skills`. Remove
with `skillpick uninstall --agent antigravity --keep-data`.

## Other assistants

`devin` (formerly Windsurf), `cline`, `kiro`, `amp`, `qwen-code`, `zed`, `warp`,
`junie`, `droid` (Factory) and `kilo` use the same commands. For example:

```sh
skillpick setup --dry-run --agent kiro
skillpick setup --yes --agent kiro
```

The preview lists the files. Remove with
`skillpick uninstall --agent kiro --keep-data`. These were tested against
temporary home folders and vendor documentation, not inside the running apps.
See [locations and sources](AGENTS.md#how-the-assistants-were-checked).

## Use your own skills

Put a skill in your project, for example
`.claude/skills/refund-runbook/SKILL.md`, then:

```sh
skillpick scan
skillpick search --human "Issue a customer refund and record it in the ledger"
skillpick use local/project/refund-runbook
```

Connected assistants see it through the same tools. See
[private skills](LOCAL_SKILLS.md).

## Set up a project

```sh
skillpick recommend
skillpick init
skillpick pin wshobson/agents/e2e-testing-patterns
skillpick off vercel-deploy
skillpick list
skillpick collection add saas --agent claude-code --dry-run
skillpick collection add saas --agent claude-code
skillpick collection remove saas --agent claude-code
```

`pin` and `off` are saved in `.skillpick.lock`; commit it to share the choice.
