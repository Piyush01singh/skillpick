# Changelog

## Unreleased

### Added

- Light mode (`try`, `--light`, or no models) now searches by meaning with a
  2.3 MB table inside the npm package. No extra download and no model runs. On
  175 outside tasks the right guide is in the top three for 96%, up from 49%.
  On the frozen test set it rose from 53% to 75%. It answers 1.3% of everyday questions no guide is for, down from 9.3%. See
  [the measurements](benchmarks/ROUTING.md#light-mode).
- Private skills are found by meaning too, not only by shared words. With 30
  private skills, the right one comes first for 81% of requests, up from 62%.
- Full mode uses the same table for longer requests. The first pick is right for
  86% of the outside tasks, up from 84%.
- Every result carries an `about` line in the guide's own words, so an assistant
  can check a pick before loading it.
- Plugins for Claude Code and Codex, installed from this repository. See
  [setup](docs/SETUP.md#plugins-for-claude-code-and-codex).
- MCP tools say whether they only read, and errors explain the next step.
- Two tests with outside data: `pnpm benchmark:external` and
  `pnpm benchmark:everyday`.

### Fixed

- "Make my site load faster" leads with a performance guide, not a design guide.
- An English request gets the English copy of a guide that is also translated.
- `suggest_tools` answers topics such as "database" and "testing", not only the
  names of tools.
- `uninstall` removes the empty skill folders it used to leave behind.
- Private skills matched "invoice" but not "invoices", and other words that end
  in "e".

## 1.0.0

First stable release. To move from a preview, read [Migration](docs/MIGRATION.md).

### Added

- `skillpick try` searches the real catalog in one command without connecting an
  assistant.
- `skillpick setup --dry-run` shows the files setup would change.
- `skillpick scan` and `refresh` make skills on your machine searchable.
  `import` adds skills from a public GitHub repository at a pinned commit,
  `recommend` suggests skills for a project and `collection` installs five
  pinned sets. See [private skills](docs/LOCAL_SKILLS.md).
- The npm package is about 8 MB instead of 76 MB. Native search libraries are
  downloaded for one platform only and checked against digests pinned in the
  package. New `skillpick runtime` command; `doctor` shows which one is used.
- Stable releases ship `light.zip`, about 16 MB: the catalog without model
  weights, vectors and the passage index.
- Names that Skills CLI users will recognize: `find` runs `search`, `add` runs
  `import`, and `remove` (or `rm`) deletes imported skills by name, ID or
  repository. `local` lists your own skills. `list`, `update`, `install` and
  `init` keep their Skillpick meaning; see the
  [command table](docs/COMPARISON.md#commands).
- Ten more assistants: Amp, Cline, Devin (formerly Windsurf), Droid, Junie, Kilo,
  Kiro, Qwen Code, Warp and Zed. They are tested against documented file
  layouts, not inside each app. Disconnect them before moving to an older
  version, which does not know their IDs.
- `skillpick --help` groups commands and describes each one. Running `skillpick`
  alone shows it.
- Stable catalogs are verified in Node with the Sigstore libraries in the
  package. Cosign is not needed. Models are part of the signed release bundle.
- Optional telemetry, off by default, with `telemetry show` and
  `telemetry delete`. No collector address ships with Skillpick. See
  [privacy](docs/PRIVACY.md).
- A container build from source, and a website with a search that runs in the
  browser.

### Changed

- Private skills can appear in search results and MCP replies after you run
  `skillpick scan`. Their ids start with `local/`.
- Setup stops before writing assistant settings if the installed catalog and the
  CLI have different versions. Run `skillpick update` first.
- A router skill already installed by the Skills CLI is adopted instead of
  reported as a conflict.
- Requests such as "build a website" now fill all three results, and a request
  with more goals than results keeps the surest matches. See the
  [measurements](benchmarks/ROUTING.md).
- Requests of a sentence or more put the right guide first more often, and typo
  correction no longer changes real words such as "NestJS" or "motion".
- An English name written straight into Chinese, Japanese or Korean text, as in
  "nuxtでブログ", is now read as that name.
- `scan` and `import` warn about risky text in a skill, such as a command that
  downloads and runs code, and about a bundled `node_modules` folder.
- `update` repairs damaged files of the installed release, and `uninstall`
  finishes what it can while an assistant is open.
- Settings you add to Skillpick's MCP entry are kept when you run setup again.

### Known limits

On 224 requests written by people who did not build Skillpick, the right skill
came first for 72% and was in the top three for 90%, and 41% of requests that no
skill fits still got a suggestion. Everyday wording and languages other than
English are the weakest.

### Compatibility

The command names, JSON search output and the five MCP tools from
1.0.0-preview.4 remain. Search results can differ from the preview.

## 1.0.0-preview.4

Guided `setup`, download retries and `search --human`.

## Earlier previews

`1.0.0-preview.1` to `preview.3`: the signed catalog, hybrid search, the MCP
server and assistant installers. See the
[GitHub releases](https://github.com/Piyush01singh/skillpick/releases).
