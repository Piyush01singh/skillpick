# Troubleshooting a local installation

| Symptom | Check and recovery |
| --- | --- |
| Command missing | Verify Node 20+ with `node -v`. Check `npm prefix -g` and your shell PATH, then reopen the terminal. Use `Get-Command skillpick` in PowerShell or `command -v skillpick` on Unix. |
| `skillpick` behaves unlike these docs, or lacks these commands | Check which package is installed with `npm ls -g --depth=0`. This project is `@piyush01singh/skillpick`. The npm package named plain `skillpick` is unrelated. If you installed that one by mistake, run `npm uninstall -g skillpick`, then `npm install -g @piyush01singh/skillpick@latest`. |
| Missing current catalog | Run `skillpick update` and then `skillpick doctor` as the same account your assistant uses. Installing the npm CLI alone does not fetch data. |
| Offline first install | Download the signed `offline.zip` or `light.zip` matching your CLI from the [GitHub release](https://github.com/Piyush01singh/skillpick/releases) on a connected computer. On the target run `skillpick update --offline-bundle ./offline.zip` (add `--light` for `light.zip`), then `skillpick doctor` and `skillpick setup`. Preview archives exclude models. |
| GitHub update failed | Check access to GitHub release assets, free disk space and the tag matching `skillpick --version`. Retry update when connected. A signed offline bundle must match your CLI version. |
| Verification failed | Your working catalog is unchanged. Confirm the npm package and release tag match and retry the download. Never edit the manifest or replace pins. A source build also needs the release revision in `dist/revision`. |
| Models unavailable | Search continues in light mode, without the models. Run `skillpick update` without `--light` to retry. Preview models come from Hugging Face; stable models are inside the release bundle. |
| No match | Include the language, framework and desired outcome. Separate unrelated goals. Run `skillpick list` in the MCP server’s working directory to check that project’s blocked skills. |
| Tools missing | Check `skillpick doctor` under the account your assistant uses. For Codex, run `skillpick install --agent codex --dry-run`. If it reports `needsCatalog: true`, run `skillpick update` and repeat the dry run. Review the proposed changes before registering with `skillpick install --agent codex`. Substitute the correct [assistant ID](AGENTS.md) for other apps. Restart the client and inspect its MCP tool list. Run `skillpick doctor --fix` only if you intend to repair registered integrations. |
| Download fails behind a proxy | Node's built-in `fetch` ignores `HTTP_PROXY` and `HTTPS_PROXY` by default. On Node 24+, or 22.21+, set `NODE_USE_ENV_PROXY=1`, which also honors `NO_PROXY`. Older Node versions, including Node 20, cannot use a proxy this way: upgrade Node or use the offline installation. |
| TLS or certificate error | For a company TLS proxy set `NODE_EXTRA_CA_CERTS=/path/to/company-ca.pem`, or on Node 22.19+ and 24.6+ set `NODE_USE_SYSTEM_CA=1`. Never set `NODE_TLS_REJECT_UNAUTHORIZED=0`. |
| Setup was interrupted | Run the same command again. A partial catalog is never activated and an unfinished settings change is rolled back on the next run. |
| Setup says the catalog version differs | The CLI was upgraded but the catalog was not. Run `skillpick update`, then setup again. See [migration](MIGRATION.md). |
| `rollback` fails with `ENOENT ... previous` | No earlier catalog is retained, for example on a first install. Nothing was changed. |
| Install is slow or runs out of space | The npm package is about 8 MB to download and 25 MB installed. The light catalog adds about 16 MB of download, or semantic search about 80 MB in all. Use a disk with several hundred MB free. |
| Catalog or native library files are damaged | Run `skillpick update`. It downloads damaged files of the same release again. `skillpick doctor --fix` also restores the native libraries. |
| `uninstall` says files are in use | Your assistant settings are already cleaned. Close your assistants and run `skillpick uninstall` again to remove the remaining files. |
| `doctor` shows `"runtime":"portable"` | Search works, only slower. Run `skillpick runtime` to download the native libraries, or `skillpick runtime ./runtime-<platform>.zip` with a file from the matching release. |
| Your own skill is not suggested | Private skills are searched only after `skillpick scan` in that project. Matching reads the skill's name and description, so say there what it is for. Run `skillpick refresh` after editing a skill. |
| `update` or `try` returns HTTP 404 | No release exists for your CLI's version, which is normal for a source build. Install a published version, or use `update --offline-bundle`. |
| Is the assistant really connected? | Claude Code: `claude mcp list` should show `skillpick ... Connected`. Codex: `codex mcp list` should list `skillpick`. For other apps, look for the five tools in the app's MCP settings. |
| Another command is writing | Wait 30 seconds for a stale lock to expire and retry. |
| Upgrade problem | `skillpick rollback` restores the previous catalog when retained. Install the corresponding published CLI version separately if needed. Restart clients. |

For help, [open an issue](https://github.com/Piyush01singh/skillpick/issues) with OS, Node and CLI versions, engine, a minimal public example, expected behavior and the first redacted error. Omit private code, credentials, personal paths and raw configuration.
