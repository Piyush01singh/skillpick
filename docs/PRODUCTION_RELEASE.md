# Production release 1.0.0 checklist

Branch: `codex/v1.0.0`. Status values: **Passed**, **Failed**, **Blocked**, **Pending external verification**, or **In progress**.

## Baseline (22 December 2026)

| Item | Value |
| --- | --- |
| Starting commit | `ce7e75f` |
| npm | `latest` and `preview` = `1.0.0-preview.4`; `1.0.0` unused |
| Tools | Node 22.16.0, pnpm 10.28.0, Windows 11 |
| Build, lint, typecheck | Passed |
| Tests | Passed, 239 tests in 30 files |
| Production site | https://skillpick-site.vercel.app/ returns 200, but its metadata points at the GitHub Pages address, which returns 404 |
| Local Docker, Cosign, Vercel CLI | Not installed |
| Independent labels | `benchmarks/golden.jsonl` and `negatives.jsonl` are empty; no `GOLDEN_JSONL` / `NEGATIVES_JSONL` secrets listed |

## Checklist

| Phase | Item | Status |
| --- | --- | --- |
| 1A | SEO and website | In progress |
| 1B | Skills CLI distribution | In progress |
| 1C | Glama and MCP | In progress |
| 1D | Onboarding and stable catalog verification | In progress |
| 2 | Routing quality | In progress |
| 2 | Local and private skills | In progress |
| 2 | Opt-in telemetry | In progress |
| 3 | Playground, pages, collections | In progress |
| 4 | Comparison, documentation, launch drafts | Not started |
| Release | Stable workflow and publication gates | In progress |
| Release | Independent evaluation | Blocked: needs independently authored labels |
