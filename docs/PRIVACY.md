# Privacy

Queries, task text, project filenames and source code are never sent by the router. Search reads top-level filenames and selected dependency manifests and keeps recent results in process memory. No remote embedding or generation is enabled. The build pipeline separately contacts GitHub, and local eval mode uses a loopback server. Online preview installation and updates contact GitHub for the catalog and Hugging Face for missing or changed pinned model files. Those hosts receive your IP address and the requested paths. No prompt is included. Loading a link-only file sends the upstream repository, commit and file path to raw.githubusercontent.com, which also sees the requesting IP address. No GitHub token or search query is attached.

## Telemetry

Telemetry is off by default. Interactive `skillpick setup` and `skillpick install` ask once, with "no" preselected. Unattended runs, `--json`, CI and non-terminal sessions never turn it on. No delivery endpoint ships with Skillpick. Nothing is sent unless you opt in and `SKILLPICK_TELEMETRY_URL` names a collector (HTTPS, or HTTP on this machine for testing).

| Command | Effect |
| --- | --- |
| `skillpick telemetry status` | Print `on` or `off`. |
| `skillpick telemetry on` | Opt in. |
| `skillpick telemetry show` | Print the queued events exactly as they would be sent. |
| `skillpick telemetry delete` | Delete the queue and keep your choice. |
| `skillpick telemetry off` | Opt out. Delete the queue, installation ID, send time and first-search marker. |

Delivered records cannot be recalled by these commands. To ask an operator to delete them, give the `install_id` from `telemetry show` before you run `telemetry off`.

### What is recorded

| Field | Content |
| --- | --- |
| `install_id` | Random UUID created after opt-in. It identifies one installation across days, so the data is pseudonymous, not anonymous. |
| `action` | `setup_start`, `setup`, `first_search`, `find`, `load`, `feedback` or `failure`. |
| `stage` | For failures only: `setup`, `search` or `load`. No error message or stack trace. |
| `skill_id` | Only an ID listed in the active signed public catalog. Private, local and imported skills are recorded without any ID or name. |
| `agent`, `os`, `version` | Assistant name, operating system and Skillpick version. Only the first seven supported assistants are named. Others are sent as `unknown`. |
| `outcome`, `engine`, `latency_ms` | Feedback choice, search engine and elapsed time. |
| `day` | UTC day number. No time of day. |

The event format has no free-text field. Prompts, task text, search results, file paths, project names, source code, environment variables, private skill names and secrets are not recorded.

### Delivery and retention

The queue holds up to 100 events in `~/.skillpick/pending.jsonl`. Events older than 30 days are removed when the next event is recorded. A batch is sent on the first event, when setup or the first search completes or setup fails, and otherwise on the first activity 24 hours after the previous send. There is no background process. A CLI command that sends can wait up to four seconds. A full queue drops the oldest events, and a delivery whose response is lost can be sent again.

The optional Worker in this repository stores batches in Cloudflare D1 and deletes those older than 90 days with a daily scheduled job. An operator can change that period, so ask whoever runs your collector. The Worker writes no IP addresses or request headers to the database. Network providers still process IP addresses to carry the request. This repository does not deploy a collector.

Operators should read [TELEMETRY_OPERATOR.md](TELEMETRY_OPERATOR.md).
