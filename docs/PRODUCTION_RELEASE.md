# Production release 1.0.0 checklist

**State: ready for review, not published.** No `v1.0.0` tag exists, npm `latest` is still `1.0.0-preview.4`, and the production website is unchanged. Publication is blocked on independent evaluation data.

Branch: `codex/v1.0.0`. Status values: **Passed**, **Failed**, **Blocked**, **Pending external verification**. Results were measured on 22 December 2026.

## Baseline

| Item | Value |
| --- | --- |
| Starting commit | `ce7e75f` |
| npm | `latest` and `preview` = `1.0.0-preview.4`; `1.0.0` unused |
| Tools | Node 22.16.0, pnpm 10.28.0, Windows 11 |
| Build, lint, typecheck, tests | Passed, 239 tests |
| Production site | Returned 200, with metadata pointing at a GitHub Pages address that returns 404 |
| Local Docker, Cosign, Vercel CLI | Not installed |
| Independent labels | `golden.jsonl` and `negatives.jsonl` empty; no matching secrets listed |

## Verification of the candidate

| Check | Status | Observed |
| --- | --- | --- |
| `pnpm install --frozen-lockfile`, `build`, `lint`, `typecheck` | Passed | |
| `pnpm coverage` | Passed | 363 tests, 1 skipped on Windows; 87.75% lines |
| `pnpm audit` | Passed | No known vulnerabilities |
| GitHub CI | Passed | Windows, Linux and Intel macOS on Node 20, 22, 24, plus the container job |
| `check:profiles`, `check:routing` | Passed | 455 cases, 7 configurations |
| `benchmark:breadth` | Passed | Keyword profile: 17/20 top three, 0/10 unrelated |
| `benchmark:agents` | Passed | 92% precision, 97.3% top three, 0% unrelated, p95 under 70 ms |
| `benchmark --public-check` | Passed | 90.7% first, 97.3% top three, cold 0.81 s, p95 68 ms, 315 MiB, 231 tokens |
| Frozen v2 | Passed its release assertion | 85.59% top three, 2.07% unrelated, but **75.03% precision** |
| `performance.ts`, `measure.mjs` | Passed | Reply 157 tokens; server startup 142 ms, 53 MiB |
| `release.ts check`, `model-check --catalog` | Passed | 1,200 skills, 80 tools, 8 core |
| `check-package --catalog` | Passed | 123.6 MiB installed against a 150 MiB limit |
| `npm pack --dry-run` | Passed | |
| Real MCP client (`scripts/mcp-smoke.mjs`) | Passed | Initialize, search, load, restart |
| `benchmark --budgets` | **Blocked** | No independent data |
| `scan:source` (Semgrep) | Pending external verification | Not run locally |

## Checklist

| Item | Change | Status and remaining risk |
| --- | --- | --- |
| 1A SEO and website | One production origin, non-indexable previews, local free-text playground, 50 pages | Passed locally. **Pending** until merged: Vercel publishes `main`. Screen reader and keyboard checks not done by hand. Submit the sitemap in a search console. |
| 1B Skills CLI | Router skill updated; identical Skills CLI router is reused | Public `--list` and install passed. [skills.sh page](https://skills.sh/piyush01singh/skillpick/skillpick-router) **Failed**: renders a 404. Support draft in `docs/launch/support-requests.md`. |
| 1C Glama and MCP | Non-root multi-stage image built from source | Container CI job passed. [Glama](https://glama.ai/mcp/servers/Piyush01singh/skillpick) **Failed**: no deployable release. Needs owner action on Glama. |
| 1D Onboarding | `try`, safer `setup`, light downloads, verification without Cosign | Passed against the real preview.4 signature. **Pending**: output of Cosign 3.1.7, a real 1.0.0 artifact, `npx` of the published package. |
| 2 Routing | Goal splitting, sources, uncovered goals, clearer abstention | Public gates passed. Product goals **not met**: website top three 68.35%, multi-goal coverage 53.13%, unchanged. |
| 2 Local skills | `scan`, `refresh`, `import`, `recommend` | Tested with fixtures. **Pending**: a live `import` from GitHub and a real Skills CLI layout. |
| 2 Telemetry | Off by default, retention job, reports | Passed with local collector and SQLite. **Pending**: no worker is deployed, so no adoption figures exist. |
| 3 Playground, pages, collections | Five pinned collections, `collection add/remove` | Passed in temporary profiles for seven agent layouts. |
| 4 Comparison and docs | `docs/COMPARISON.md`, migration, tutorials, changelog, launch drafts | Passed with limits: small task set written by the implementer. Nothing posted. |
| Release workflow | Stable tags only, reviewed input digest, one tested and signed tarball | **Pending**: the workflow has never run. |

## Risks to decide on before publishing

- **The precision gate may fail.** The release requires more than 90% precision on private data. The public sets score 90.7% to 92%, but frozen v2 scores 75%. If the independent set resembles frozen v2, the release will stop at this gate. Routing would then need work, tuned on data kept apart from the private set.
- **Model redistribution.** The stable catalog includes two model files under MIT and Apache-2.0. Attribution is added from `scripts/model-notice.txt`; confirm it is sufficient.
- **Package size.** About 76 MB to download, against 1 to 4 MB for the compared tools.

## Owner actions, in order

1. Have someone independent label at least 150 positive and 50 negative tasks: `docs/EVALUATION_REVIEWER_GUIDE.md`. Provision them as `release` environment secrets.
2. Review this branch and merge it to `main`. This also publishes the website; check the live pages and headers afterwards.
3. Run the **Verify signed candidate** workflow on `main`.
4. Run a live import check in a temporary profile, for example `skillpick import anthropics/skills --skill pdf --dry-run`.
5. Run `node scripts/refresh-trusted-root.mjs` and commit any change.
6. Review the catalog input, add its digest to `stableInputs` in `scripts/release-plan.ts`, and merge. A local build is at `.cache/release/catalog-input.zip`, SHA-256 `2f40b2a248e42b35feba0fd393e916766f5ea1c14eb16f8f8f71c790ad59cb2d`. Any catalog or version change alters the digest.
7. Confirm npm trusted publishing, create the draft release with that file, push `v1.0.0` and approve the `release` environment. Details: `docs/CONTRIBUTING.md`.
8. After publication: verify from a clean machine, set `PUBLISHED_VERSION` for the site, remove the README status block, claim and build on Glama, then review the launch drafts.
9. Optional: deploy the telemetry worker (`docs/TELEMETRY_OPERATOR.md`) and protect `main`.

## Rollback

- Website: redeploy the previous deployment in Vercel, or revert the merge commit.
- npm: `npm dist-tag add @piyush01singh/skillpick@1.0.0-preview.4 latest`. Do not unpublish or delete releases.
- Users: `docs/MIGRATION.md`.
