# Production release 1.0.0 checklist

**State: ready for review, not published.** No `v1.0.0` tag exists and npm `latest` is still `1.0.0-preview.4`. The first set of changes (`codex/v1.0.0`) is merged and its website is live. Publication is blocked on independent evaluation data.

Second set of changes: branch `v1-publish-ready`. Status values: **Passed**, **Failed**, **Blocked**, **Pending external verification**. Results were measured on 22 December 2026.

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
| `pnpm coverage` | Passed | 473 tests, 1 skipped on Windows; 87.04% lines |
| `pnpm audit` | Passed | No known vulnerabilities |
| GitHub CI | Passed | Windows, Linux and Intel macOS on Node 20, 22, 24, plus the container job |
| `check:profiles`, `check:routing` | Passed | 1,105 cases, 17 configurations |
| `benchmark:breadth` | Passed | Keyword profile: 17/20 top three, 0/10 unrelated |
| `benchmark:agents` | Passed | 91.3% precision, 97.3% top three, 0% unrelated, p95 70 to 108 ms |
| `benchmark --public-check` | Passed | 90.7% first, 97.3% top three, cold 1.2 s, p95 106 ms, 314 MiB, 231 tokens. The cold limit can fail on a busy machine |
| Frozen v2 | Passed its release assertion | 87.59% top three, 2.07% unrelated, but **78.77% precision** |
| `performance.ts`, `measure.mjs` | Passed | Reply 157 tokens; server startup 196 ms, 54 MiB |
| `release.ts check`, `model-check --catalog` | Passed | 1,200 skills, 80 tools, 8 core |
| `check-package --catalog` | Passed | 7.4 MiB package (limit 10), 41 MiB installed with the native runtime (limit 70); was 72 MiB and 123.6 MiB |
| `npm pack --dry-run` | Passed | |
| Real MCP client (`scripts/mcp-smoke.mjs`) | Passed | Initialize, search, load, restart |
| `benchmark --budgets` | **Failed** | 168 tasks with a skill and 56 without: **63.35% precision** (needs over 90%), 89.88% top three (passes), **41.07% unrelated** (at most 5%). Speed and memory pass. The set is private and not yet a GitHub secret |
| `scan:source` (Semgrep) | Pending external verification | Not run locally |

## Checklist

| Item | Change | Status and remaining risk |
| --- | --- | --- |
| 1A SEO and website | One production origin, non-indexable previews, local free-text playground, 50 pages | Passed locally. **Pending** until merged: Vercel publishes `main`. Screen reader and keyboard checks not done by hand. Submit the sitemap in a search console. |
| 1B Skills CLI | Router skill updated; identical Skills CLI router is reused | Public `--list` and install passed. [skills.sh page](https://skills.sh/piyush01singh/skillpick/skillpick-router) **Failed**: renders a 404. Support draft in `docs/launch/support-requests.md`. |
| 1C Glama and MCP | Non-root multi-stage image built from source | Container CI job passed. [Glama](https://glama.ai/mcp/servers/Piyush01singh/skillpick) **Failed**: no deployable release. Needs owner action on Glama. |
| 1D Onboarding | `try`, safer `setup`, light downloads, verification without Cosign | Passed against the real preview.4 signature. **Pending**: output of Cosign 3.1.7, a real 1.0.0 artifact, `npx` of the published package. |
| 2 Routing | Goal splitting, sources, uncovered goals, clearer abstention | Public gates passed. Improved but product goals **not met**: website top three 76.09% (was 68.35%), multi-goal coverage 59.38% (was 53.13%). |
| 2 Local skills | `scan`, `refresh`, `import`, `recommend` | Tested with fixtures. **Pending**: a live `import` from GitHub and a real Skills CLI layout. |
| 2 Telemetry | Off by default, retention job, reports | Passed with local collector and SQLite. **Pending**: no worker is deployed, so no adoption figures exist. |
| 3 Playground, pages, collections | Five pinned collections, `collection add/remove` | Passed in temporary profiles for seven agent layouts. Ten more assistants were added since, tested against documented file layouts only. |
| 4 Comparison and docs | Side-by-side site page and `docs/COMPARISON.md` from one data file, familiar command names, migration, tutorials, changelog, launch drafts | Passed with limits: small task set written by the implementer. Nothing posted. |
| Release workflow | Stable tags only, reviewed input digest, one tested and signed tarball | **Pending**: the workflow has never run. |

## Risks to decide on before publishing

- **The precision gate may fail.** The release requires more than 90% precision on private data. The public sets score 90.7% to 91.3%, which leaves a margin of one or two prompts, but frozen v2 scores 76.5%. Abstaining more does not help: on development data, 91.6% precision came with only 46.3% top three, below the 85% gate. If the independent set resembles frozen v2, the release will stop at this gate. Routing would then need work, tuned on data kept apart from the private set.
- **Model redistribution.** The stable catalog includes two model files under MIT and Apache-2.0. Attribution is added from `scripts/model-notice.txt`; confirm it is sufficient.
- **First download.** About 25 MB to a first keyword result and 88 MB with semantic search, against 1.2 MB for Vercel Skills. The npm package is 7.7 MB, was 75.6 MB.
- **Separate native runtime.** It is a new release file, `runtime-<platform>.zip`. If it is missing, search still works on the slower portable build. The release workflow uploads and compares all six files, but has never run.

## Owner actions, in order

1. Have someone independent label at least 150 positive and 50 negative tasks: `docs/EVALUATION_REVIEWER_GUIDE.md`. Provision them as `release` environment secrets.
2. Review `v1-publish-ready` and merge it to `main`. This also publishes the website; check the live pages and headers afterwards.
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
