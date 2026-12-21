# Telemetry operator guide

Skillpick ships without a collector and nothing in this repository deploys one. Follow this guide only if you want to receive data from people who opt in. It uses Cloudflare Workers Free and D1. Do not enable a paid plan. On the Free plan, requests over the daily limits fail instead of being billed. Check the current [Workers](https://developers.cloudflare.com/workers/platform/limits/) and [D1](https://developers.cloudflare.com/d1/platform/pricing/) limits.

## Deploy

You need your own Cloudflare account and [Wrangler](https://developers.cloudflare.com/workers/wrangler/). Run these from `packages/telemetry-worker` in a repository checkout with dependencies installed.

```sh
npx wrangler login
npx wrangler d1 create skillpick-telemetry
# Put the printed database_id into wrangler.toml.
npx wrangler d1 execute skillpick-telemetry --remote --file=schema.sql
npx wrangler deploy
```

`wrangler.toml` sets `RETENTION_DAYS = "90"`, a daily cron trigger and disabled observability. Leave request logging, Logpush and Tail Workers off so IP addresses are not retained. If you change the retention period (1 to 400 days), update [PRIVACY.md](PRIVACY.md). Other values fall back to 90.

Point a test client at the Worker:

```sh
export SKILLPICK_TELEMETRY_URL=https://skillpick-telemetry.YOUR-SUBDOMAIN.workers.dev
skillpick telemetry on
skillpick search --human "test a login form"
npx wrangler d1 execute skillpick-telemetry --remote --command "SELECT install_id, day, events FROM batches"
```

PowerShell uses `$env:SKILLPICK_TELEMETRY_URL = "https://..."`. Publishing an endpoint as a default in the client would be a separate, reviewed release change. Opt-in must stay.

## Reports

```sh
npx wrangler d1 execute skillpick-telemetry --remote --file=reports.sql
```

Every figure counts opted-in installations only. One person can have several installations, and `telemetry off` followed by `on` creates a new one. Nothing counts people.

| Report | Numerator | Denominator and window |
| --- | --- | --- |
| `setup_completion` | Installations with a completed setup. `failed` counts those that reported a setup failure and never completed. | Installations that started `setup` in the last 28 days. The rest were interrupted or have not delivered yet. |
| `first_search` | Installations with a search that returned a result. | Installations first seen in the last 28 days. |
| `weekly_active` | Installations with a search, load or feedback in the 7 complete UTC days before today. | A count, not a rate. |
| `retention_7d` | Installations that used Skillpick again on any of days 1 to 7 after first being seen. `active_on_day_7` counts day 7 exactly. | Installations first seen 8 to 35 days ago. |
| `skill_loads` | Loads and distinct installations per public skill, top 25. A null ID groups skills outside the public catalog. | Last 28 days. |
| `failures` | Failures and affected installations per stage. | `reporting_installations` in the last 28 days. |

"First seen" means the first event received after opt-in, which may be long after installation.

## Keep the other numbers separate

These measure different things. Report them side by side and never add, divide or convert between them.

| Number | Source | What it is not |
| --- | --- | --- |
| Site traffic | Your web host's analytics, if you turn any on. The site adds no analytics script. | Not installs or use. |
| npm downloads | `https://api.npmjs.org/downloads/point/last-week/@piyush01singh/skillpick` | Not people or installations. CI, mirrors, `npx` and upgrades all count. |
| Installations | Distinct `install_id` values in D1. | Only those who opted in. |
| Active use | `weekly_active` above. | Only opted-in installations that delivered. |

## Known limits

- Events recorded within 24 hours of a send wait for a later run. Someone who stops right away never delivers them, so loads, failures and retention are lower bounds.
- Setup completion only covers installations that opted in during or before `setup`. `install` does not report setup events.
- The endpoint is unauthenticated, so anyone can submit well-formed events. Each row holds at most 500 events per installation per day, but new random IDs are not limited. Add a Cloudflare rate limiting rule if you see abuse, and treat unexplained spikes as suspect.
- A resent batch can duplicate events. Installation counts are unaffected.
- The collector cannot verify that a skill ID is public. The client makes that check.

## Delete data

Retention is automatic. To honour a request for one installation:

```sh
npx wrangler d1 execute skillpick-telemetry --remote --command "DELETE FROM batches WHERE install_id = 'PASTE-UUID'"
```

Check that the value is a UUID before you paste it. To stop collection, delete the Worker with `npx wrangler delete`. Delete the data with `npx wrangler d1 delete skillpick-telemetry`. D1 Time Travel can retain deleted rows for a short period, seven days on the Free plan.
