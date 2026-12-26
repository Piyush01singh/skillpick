# Skillpick

[![npm version](https://img.shields.io/npm/v/%40piyush01singh%2Fskillpick)](https://www.npmjs.com/package/@piyush01singh/skillpick)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](https://github.com/Piyush01singh/skillpick/blob/main/LICENSE)
[![MCP Registry](https://img.shields.io/badge/MCP_Registry-Skillpick-286b57)](https://registry.modelcontextprotocol.io/v0.1/servers?search=skillpick)

[**Try the browser playground**](https://skillpick-site.vercel.app/#own-task) · [20 practical guides](https://skillpick-site.vercel.app/guides/) · [Connect your assistant](https://skillpick-site.vercel.app/agents/)

**Describe a coding task and get up to three relevant agent skills.** Skillpick
searches a signed catalog of 1,200 skills, and your own, on your computer. Use
it from the command line or connect it to your assistant over MCP.

**Watch Skillpick in action** · [Playwright testing](https://skillpick-site.vercel.app/demos/playwright.mp4) · [Stripe payments and Vercel deployment](https://skillpick-site.vercel.app/demos/stripe.mp4) · [GitHub Actions CI/CD](https://skillpick-site.vercel.app/demos/actions.mp4)

```sh
npx -y @piyush01singh/skillpick@latest try "Test a login form with Playwright"
```

This trial leaves assistant settings unchanged. Replace the quoted task with
your own. To reuse this download, install the CLI globally and run
`skillpick setup --light`, then `skillpick doctor`. Restart the assistant
you selected and ask it to **use Skillpick to find a testing guide and show
the matches before loading**.

For an example with two goals, here is a search from the installed CLI.

```text
$ skillpick search --human "Add Stripe payments and deploy to Vercel"
3 skills

1. deploy-to-vercel
   Deploy applications and websites to Vercel.
   Matches deploy, vercel
   vercel-labs/agent-skills/deploy-to-vercel
   Link only. Opening may require network access.
   Warning: review before running scripts

2. stripe-integration
   Implement Stripe payment processing for robust, PCI-compliant payment flows including checkout, subscriptions, and…
   Matches stripe, payments
   wshobson/agents/stripe-integration
...
```

A skill is a set of instructions for one kind of job. Skillpick helps you choose
one; it never runs a skill's scripts.

## Try it

**Preview this repository's skills** (feature branch, pending release).
Run from a project with a supported manifest. The preview only downloads
the signed light catalog if needed. It never installs suggested guides.

```sh
skillpick recommend --human --download
```

See [supported files and examples](docs/LOCAL_SKILLS.md#recommend).

You need [Node.js](https://nodejs.org/) 20 or newer. Include the
`@piyush01singh/` scope: the npm package named plain `skillpick` is a different
project.

The first run downloads the catalog without search models (about 16 MB, plus a
roughly 10 MB npm package) and changes no assistant settings.

## Install

```sh
npm install -g @piyush01singh/skillpick@latest
skillpick setup
skillpick doctor
skillpick search --human "Create a GitHub Actions workflow for CI and CD"
```

`setup` verifies the catalog, lists every file it would change and asks before
writing. The full models download about 80 MB in all. `--light` stays at 16 MB and
searches with [a small word table](benchmarks/ROUTING.md#light-mode) instead.

## Connect your assistant

**Claude Code**, as a plugin (2.1.275 or later):

```text
/plugin install skillpick --marketplace Piyush01singh/skillpick
```

**Codex**, as a plugin:

```sh
codex plugin marketplace add Piyush01singh/skillpick
codex plugin add skillpick@skillpick
```

Either one adds the search tools and the router skill. The first search asks you to
download the catalog. For these and 15 other assistants you can use `setup`, which
also starts faster, instead of a plugin:

```sh
skillpick setup --dry-run --agent claude-code codex
skillpick setup --yes --agent claude-code codex
```

IDs: `amp`, `antigravity`, `claude-code`, `cline`, `codex`, `copilot`, `cursor`,
`devin`, `droid`, `gemini-cli`, `junie`, `kilo`, `kiro`, `opencode`,
`qwen-code`, `warp`, `zed`. [File locations and sources](docs/AGENTS.md).
Restart the app, then ask:

> Use Skillpick to find a guide for running tests on every pull request. Show me
> the top matches and wait.

[Tutorials for each assistant](docs/TUTORIALS.md) say what was checked for each.

## Your own skills

```sh
skillpick scan                  # make local skills searchable
skillpick add owner/repo        # review and pin skills from GitHub
skillpick local                 # list them
skillpick recommend             # suggestions for this project
skillpick collection list       # five pinned sets
```

Private skills stay on your machine. See
[private skills and collections](docs/LOCAL_SKILLS.md).

## Compared with Vercel Skills

[Vercel Skills](https://github.com/vercel-labs/skills) (`npx skills`) installs
and updates skills. Skillpick helps choose one for a task.
[They work together](docs/COMPARISON.md#use-both). Other tools also choose skills:
see [other skill routers](docs/COMPARISON.md#other-skill-routers).

<!-- comparison:short -->

|  | Vercel Skills | Skillpick | Ahead |
| --- | --- | --- | --- |
| Purpose | Installs skills into your assistants' folders, then updates and removes them | Picks up to three skills for a task you describe, then loads the one you choose | Depends |
| Several goals typed as one sentence | 4 of 27 goals covered | 20 of 27 goals covered with semantic search, 18 of 27 with the light download | **Skillpick** |
| One short keyword search per goal | 27 of 27 goals covered | Not measured this way. One sentence covered 20 of 27 | **Vercel Skills** |
| Search works offline | No: 0 of 10 searches succeeded | Yes, once the catalog is downloaded: 10 of 10 succeeded | **Skillpick** |
| Finding your private skills by task | 0 of 5 found, because the search covers the public directory. It can install and list private skills | 5 of 5 in the top three after `skillpick scan` | **Skillpick** |
| Package download | 1.2 MB | 10.3 MB. Searching also needs a catalog, see the next rows | **Vercel Skills** |
| Assistants supported | 78 documented | 17 configured | **Vercel Skills** |
| Where skills can come from | Any Git repository you can reach, including private ones, plus web URLs, local folders and npm packages | A fixed catalog of 1,200 skills, public GitHub repositories you import and local skill folders you scan | **Vercel Skills** |

<!-- /comparison -->

The figures come from a small test written by Skillpick's own author, with a
1.0.0 package that was not yet published. See the
[full comparison, method and limits](docs/COMPARISON.md), including the
[command equivalents](docs/COMPARISON.md#commands) and OpenSkills.

## Privacy and limits

- Search runs locally with no API key. Task text is not sent anywhere.
  Downloads go to GitHub. Your assistant keeps its own privacy settings.
- Telemetry is off unless you opt in. [Privacy](docs/PRIVACY.md).
- Search can miss. For a task with several goals, try asking about each one, and
  review a skill before you load it.

## Upgrade and remove

```sh
npm install -g @piyush01singh/skillpick@latest
skillpick update
skillpick setup

skillpick uninstall                        # disconnect and delete data
npm uninstall -g @piyush01singh/skillpick
```

Coming from a preview? Read [Migration and rollback](docs/MIGRATION.md).

## Bring your own workflow

Try the [five curated collections](https://skillpick-site.vercel.app/collections/). Preview a frontend set with `skillpick collection add frontend --agent claude-code --project --dry-run`.

Already using the Skills CLI? Run `npx skills add Piyush01singh/skillpick --list` to inspect the router. The router requires the Skillpick MCP server. Standard setup includes both. See [installation options](docs/DISTRIBUTION.md).

[Suggest a public skill](https://github.com/Piyush01singh/skillpick/issues/new?template=skill.yml) · [Share feedback](https://github.com/Piyush01singh/skillpick/issues/new?template=search.yml) · [Skill author badge](docs/CONTRIBUTING.md#badge-for-skill-authors)

## Docs

[Setup](docs/SETUP.md) · [Demo](docs/DEMO.md) ·
[Troubleshooting](docs/TROUBLESHOOTING.md) · [Changelog](CHANGELOG.md) ·
[Security](docs/SECURITY.md) · [Evaluation](docs/PRODUCTION_READINESS.md) ·
[Contributing](docs/CONTRIBUTING.md)
