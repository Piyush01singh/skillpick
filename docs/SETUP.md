# Setup

These commands describe 1.0.0. The `try` command, `setup --dry-run` and light stable downloads are not in the published preview.4 or earlier. Check `skillpick --help` for the version you have. Older preview.3 uses `skillpick update`, `skillpick doctor` and `skillpick install --agent codex`.

## Try without installing

```sh
npx -y @piyush01singh/skillpick@latest try "Test a login form with Playwright"
```

- Prints ranked matches, the catalog source and version, the search mode and where data is cached.
- Never edits assistant settings or project files. The first run downloads the signed catalog without models, so ranking is keyword-only. It reuses an installed catalog, including its models, when one exists.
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

## Light mode

`skillpick setup --light`, `skillpick update --light` and `try` skip semantic search and give keyword matching. On a stable release they download `light.zip` (about 16 MB), which is the catalog without models, vectors and the passage index. If a release has no `light.zip`, the full `offline.zip` is downloaded and those files are not stored. Preview archives never include models.

Run `skillpick setup` or `skillpick update` without `--light` to add semantic search later (about 73 MB, plus the runtime below). Files already on disk that still match the signed checksums are reused, so later updates do not download unchanged models again.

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
