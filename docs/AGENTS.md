# Local agent setup

See the [guided examples](TUTORIALS.md) for CLI and MCP searches and [troubleshooting](TROUBLESHOOTING.md) for installation checks.

Select one or more IDs with `skillpick install --agent codex cursor`. Omitting the option selects detected agents. Explicit selection can create a missing configuration. The user scope is supported. Paths below are relative to the operating system home, including the Linux home when running under WSL.

| ID | Skills directory | MCP configuration |
| --- | --- | --- |
| claude-code | .claude/skills | .claude.json |
| codex | .agents/skills | .codex/config.toml |
| antigravity | .gemini/config/skills | .gemini/config/mcp_config.json |
| gemini-cli | .gemini/skills | .gemini/settings.json |
| opencode | .config/opencode/skills | .config/opencode/opencode.json or existing jsonc |
| cursor | .cursor/skills | .cursor/mcp.json |
| copilot | .copilot/skills | .copilot/mcp-config.json |
| devin (formerly Windsurf) | .config/devin/skills | .config/devin/mcp_config.json |
| cline | .cline/skills | .cline/data/settings/cline_mcp_settings.json |
| kiro | .kiro/skills | .kiro/settings/mcp.json |
| amp | .config/amp/skills | .config/amp/settings.json or existing jsonc |
| qwen-code | .qwen/skills | .qwen/settings.json |
| zed | .agents/skills, shared with Codex | .config/zed/settings.json |
| warp | .warp/skills | .warp/.mcp.json |
| junie | .junie/skills | .junie/mcp/mcp.json |
| droid (Factory) | .factory/skills | .factory/mcp.json |
| kilo | .kilo/skills | .config/kilo/kilo.jsonc or the existing file Kilo saves to |

Some locations differ by platform:

- On Windows, Devin uses `%APPDATA%\devin` for both the skills folder and `mcp_config.json`, and Zed uses `%APPDATA%\Zed\settings.json`. The others are the same on every platform.
- `XDG_CONFIG_HOME` replaces `.config` for Kilo everywhere, for Devin on macOS and Linux, and for Zed on Linux. For OpenCode and Amp, Skillpick always uses `.config`.
- If one of these variables points outside your home folder, installation stops without writing.
- Variables that move a single assistant's folder, such as `CODEX_HOME`, `COPILOT_HOME`, `QWEN_HOME` or `CLINE_DIR`, are not followed.

## How the assistants were checked

Tests run the installer against temporary home folders: a new installation, a file with comments and other servers, a repeat, an uninstall and a malformed file. That covers the files, not the assistants. Only Claude Code and Codex have been checked with the real program, as recorded in the [tutorials](TUTORIALS.md). The ten newer assistants, from Devin to Kilo Code, were **not** run. Their locations and entry formats come from these vendor pages, read on 22 December 2026:

| ID | MCP source | Skills source |
| --- | --- | --- |
| devin | [CLI configuration](https://docs.devin.ai/cli/extensibility/mcp/configuration), [Desktop](https://docs.devin.ai/desktop/devin-local/customizations), [XDG and Windows](https://docs.devin.ai/windsurf/plugins/cascade/mcp) | [Skills](https://docs.devin.ai/cli/extensibility/skills/overview) |
| cline | [MCP](https://docs.cline.bot/mcp/mcp-overview), [extension source](https://github.com/cline/cline/blob/main/apps/vscode/src/hosts/vscode/mcp-settings-legacy-migration.ts) | [Skills](https://docs.cline.bot/customization/skills) |
| kiro | [Configuration](https://kiro.dev/docs/mcp/configuration/) | [Skills](https://kiro.dev/docs/skills/) |
| amp | [Configuration](https://ampcode.com/docs/cli/settings), [MCP](https://ampcode.com/docs/customize/mcp) | [Skills](https://ampcode.com/docs/customize/skills) |
| qwen-code | [MCP](https://qwenlm.github.io/qwen-code-docs/en/users/features/mcp/) | [Skills](https://qwenlm.github.io/qwen-code-docs/en/users/features/skills/) |
| zed | [MCP](https://zed.dev/docs/ai/mcp), [settings locations](https://zed.dev/docs/configuring-zed) | [Skills](https://zed.dev/docs/ai/skills) |
| warp | [MCP](https://docs.warp.dev/agents/capabilities/mcp/) | [File locations](https://docs.warp.dev/terminal/settings/file-locations/) |
| junie | [MCP configuration](https://junie.jetbrains.com/docs/junie-cli-mcp-configuration.html) | [Skills](https://junie.jetbrains.com/docs/agent-skills.html) |
| droid | [MCP](https://docs.factory.com/harness/mcp) | [Skills](https://docs.factory.com/harness/skills) |
| kilo | [MCP](https://kilo.ai/docs/automate/mcp/using-in-kilo-code), [file order in source](https://github.com/Kilo-Org/kilocode/blob/main/packages/opencode/src/config/config.ts) | [Skills](https://kilo.ai/docs/customize/skills) |

Sources for the first seven are in the [verification log](VERIFIED.md#adapter-sources).

### Not supported

| Assistant | Reason |
| --- | --- |
| Roo Code | The extension was [shut down](https://github.com/RooCodeInc/Roo-Code) on 15 May 2026 and its repository is archived. |
| VS Code as its own ID | VS Code [reserves](https://code.visualstudio.com/docs/agents/reference/mcp-configuration) its profile `mcp.json` for a deprecated mode. Its Copilot sessions read the files that `--agent copilot` writes. Not tested in VS Code. |
| Goose, Continue | Their user settings are YAML ([Goose](https://github.com/block/goose/blob/main/documentation/docs/guides/config-files.md), [Continue](https://github.com/continuedev/continue/blob/main/docs/customize/deep-dives/mcp.mdx)). Skillpick edits JSON and TOML only. |
| Crush | `crush.json` is [deprecated](https://github.com/charmbracelet/crush/blob/main/docs/configuration/index.md) in favor of a shell script. |

For an assistant that is not listed, add an MCP server by hand with your Node path as the command and the path of Skillpick's `dist/server.js` as the argument. `skillpick doctor` prints both.

## Install, update and remove

The installer copies the router and selected native skills. It rejects conflicting files and saves originals under ~/.skillpick before changing them. Paths to Node and the server are absolute. Restart the agent and inspect its MCP tools. Run `skillpick doctor --fix` after moving Node. Inspect legacy Antigravity directories if warned. No hooks are installed. Skillpick finds the ten newer assistants by looking for their folders and does not start them.

Codex and Zed share one skills folder. Disconnecting one keeps the files while the other still uses them. Published catalogs rate compatibility for the first seven assistants only, so searches from the others are not filtered by it. Telemetry, if you turn it on, records the others as `unknown`. Before you go back to an older Skillpick, uninstall the newer assistants, because it does not recognize their IDs.

Use `skillpick init` inside the project, then `skillpick pin <id>`, `skillpick off <id>`, `skillpick unpin <id>` and `skillpick list`. The lock belongs in version control. The MCP working directory determines which project is used. `skillpick use <id>` reads one skill. Use `skillpick export <id> --format zip` for its full mirror. Slash phrases in the router are instructions to the host agent. Host support varies.

For updates run `skillpick update --check`, then `skillpick update`. Restart the server to reload the catalog. Re-run install to refresh native copies. `skillpick rollback` switches to the previous data version. `skillpick uninstall --agent cursor` removes the owned files. Use --keep-data to retain downloaded catalogs. Locally edited skill files and config backups may remain.
