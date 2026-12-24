# Setup

These commands describe 1.0.0. The `try` command, `setup --dry-run` and light stable downloads are not in the published preview.4 or earlier. Check `skillpick --help` for the version you have. Older preview.3 uses `skillpick update`, `skillpick doctor` and `skillpick install --agent codex`.

## Try without installing

```sh
npx -y @piyush01singh/skillpick@latest try "Test a login form with Playwright"
```

- Prints ranked matches, the catalog source and version, the search mode and where data is cached.
- Never edits assistant settings or project files. The first run downloads the signed catalog without models, so it searches in [light mode](#light-mode). It reuses an installed catalog, including its models, when one exists.
- Later runs need no network for the catalog. `npx` itself may still contact the npm registry; `npx --offline` uses npm's cache.
- Remove the data with `npx -y @piyush01singh/skillpick@latest uninstall`. If you connected assistants earlier, this also disconnects them. npm keeps its own package cache; `npm cache clean --force` clears it.

## Durable setup

```sh
npm install -g @piyush01singh/skillpick@latest
skillpick setup
skillpick doctor
skillpick search --human "Add Stripe payments and deploy to Vercel"
```

- `skillpick setup` lets you choose assistants. Leave the selection empty for search only. It verifies the catalog, runs a real example search, lists the files it would change and asks again before writing them. Unrelated settings are preserved and previous files are copied to `~/.skillpick/backups`. A failed write is rolled back.
- `skillpick setup --dry-run --agent codex cursor` shows planned changes without writing. It reports `needsCatalog: true` before the first catalog download.
- Unattended: `skillpick setup --yes --agent codex cursor`. Without a terminal, or with `CI=true`, setup never prompts and configures only the assistants you list. Telemetry consent stays unchanged. Add `--json` for machine-readable output.
- Restart connected assistants. Running setup again is safe and reports no changes when everything is current.
- Temporary runners (`npx`, `pnpm dlx`, `yarn dlx`, `bunx`) can search but cannot connect assistants, because their paths expire.

## Plugins for Claude Code and Codex

```text
/plugin install skillpick --marketplace Piyush01singh/skillpick
```

```sh
codex plugin marketplace add Piyush01singh/skillpick
codex plugin add skillpick@skillpick
```

- The plugin adds the MCP server and the router skill. It has no hooks and changes no other settings.
- The server runs with `npx`, so Node.js 20 or newer must be installed. The first start downloads the npm package (about 9 MB).
- The plugin does not download the catalog. On the first search your assistant tells you to run `npx -y @piyush01singh/skillpick@latest update`, or the same with `--light`.
- Use the plugin or `skillpick setup` for one assistant, not both, or the tools appear twice. `skillpick uninstall` does not remove a plugin; use `/plugin uninstall skillpick` or `codex plugin remove skillpick@skillpick`.
- Installing and connecting were checked with Claude Code 2.1.332 and Codex 0.172.0 on Windows.

## Light mode

`skillpick setup --light`, `skillpick update --light` and `try` skip the search models. Search then combines keywords with a 2.3 MB table of word vectors that ships in the npm package, so it still understands different wording. [Measured results](../benchmarks/ROUTING.md#light-mode). `--json` output calls this mode `keyword-only`. On a stable release they download `light.zip` (about 16 MB), which is the catalog without models, vectors and the passage index. If a release has no `light.zip`, the full `offline.zip` is downloaded and those files are not stored. Preview archives never include models.

Run `skillpick setup` or `skillpick update` without `--light` to add the models later (about 73 MB, plus the runtime below). Files already on disk that still match the signed checksums are reused, so later updates do not download unchanged models again.

## Native runtime

Semantic search runs on ONNX Runtime. The npm package contains a portable WebAssembly build and the SHA-256 digests of the native libraries. `setup` and `update` download the native libraries for your platform only (6 to 10 MB) and check them against those digests. `skillpick doctor` reports `native` or `portable`.

The portable build returns the same results but is slower and uses about twice the memory. It is used when the native download fails or your platform has none. Run `skillpick runtime` to try the download again.

## Verification

Stable releases are verified on your machine with the Sigstore libraries bundled in the package. No Cosign installation is needed. The signature must chain to the pinned Sigstore trust root, appear in the transparency log and name the workflow `release.yml` at the tag of your CLI version, and every file must match the signed manifest. If anything fails, the active catalog stays as it is. Preview packages instead pin the checksums of the manifest and signature that their release workflow verified.

## Offline installation

On a connected computer download `offline.zip` (or `light.zip`) from the [release](https://github.com/Piyush01singh/skillpick/releases) matching `skillpick --version`, then on the target:

```sh
skillpick update --offline-bundle ./offline.zip
skillpick update --offline-bundle ./light.zip --light
```

Put `runtime-<platform>.zip` from the same release beside `offline.zip` to install the native runtime in the same step, or run `skillpick runtime ./runtime-<platform>.zip` later. Platforms are `win32`, `darwin` and `linux`, each with `-x64` or `-arm64`.

This activates the catalog without touching assistant settings. Connect assistants afterward with `skillpick setup`.

## Upgrading, rollback and removal

- Upgrade: `npm install -g @piyush01singh/skillpick@latest`, then `skillpick update`, then `skillpick setup`. Setup stops before writing settings while the catalog and CLI versions differ.
- `skillpick rollback` restores the previous catalog when retained. Install the matching CLI version separately if needed.
- Disconnect but keep data: `skillpick uninstall --agent codex cursor --keep-data`.
- Remove everything: `skillpick uninstall`, then `npm uninstall -g @piyush01singh/skillpick`. Data is deleted only when no assistant stays connected. Settings backups remain in `~/.skillpick/backups`; delete that folder yourself when you no longer need them.
