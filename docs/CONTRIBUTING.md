# Contributing

## Three ways to start

- [Suggest a public skill](https://github.com/Piyush01singh/skillpick/issues/new?template=skill.yml) with a source, license and example task. Maintainers review attribution, scripts, overlap and redistribution rights before inclusion.
- [Report a search or setup experience](https://github.com/Piyush01singh/skillpick/issues/new?template=search.yml) with a fictional example. Include a nearby task that should get a different answer.
- Improve a walkthrough in `scripts/guides.ts`. Check its commands in a disposable project. Run `pnpm site:build` and `pnpm exec vitest run test/site-pages.test.ts` before submitting both source and generated pages.

## Badge for skill authors

After confirming your public skill appears in the released catalog, you can add this Markdown to your README. Link to your guide page when one exists. The badge describes discovery only and implies no endorsement.

```md
[![Discoverable with Skillpick](https://skillpick-site.vercel.app/discoverable.svg)](https://skillpick-site.vercel.app/)
```

For a first contribution, reproduce a [search example](TUTORIALS.md) in an isolated profile. Report the command, versions, observed result and expected result without personal paths. For fixes, add a focused regression test, preserve JSON and MCP contracts, and list any unavailable catalog checks in the PR. Keep demo recaps traceable to a release and include text alternatives.

Use Node 20, 22 or 24. Install with pnpm install --frozen-lockfile. Run pnpm lint, pnpm typecheck, pnpm test, pnpm coverage, pnpm exec tsx scripts/performance.ts and node scripts/measure.mjs. Keep fixtures nonfunctional. Never run the production pipeline in a test. Check git status for accidentally staged data.

Benchmarks use one JSON object per line. Golden records require task, id and family. Negatives require task. The command pnpm benchmark requires catalog/build/catalog.json and both populated datasets. Hold out evaluation examples before tuning the threshold. See [M8 benchmarking](M8_BENCHMARK.md) for profile flags and the separate evaluation diagnostic. Keep raw tasks, local traces and generated indexes out of Git.

The weekly job proposes metadata changes in a PR. Review owner IDs and licenses, inspect the report, and use the operator workflow for affected catalog evaluations. Do not merge incomplete or unverified additions.

## Release preparation

Only stable `vMAJOR.MINOR.PATCH` tags release. Preview and other prerelease
tags do nothing. Choose an unused version and update `package.json` and both
version fields in `server.json` together, plus `plugins/skillpick/.claude-plugin/plugin.json`. Confirm the MCP name and npm
identifier match.

### Catalog input

1. From the operator checkout with the verified catalog, at the release version,
   run `pnpm exec tsx scripts/release.ts stable-input`. It writes a
   reproducible `catalog-input.zip` and prints its SHA-256. The archive must
   keep the pinned model weights: the stable client only downloads models its
   signed manifest lists. Confirm redistribution terms and attribution
   (`scripts/model-notice.txt`) for everything it contains. Before tagging, run
   `node scripts/refresh-trusted-root.mjs` and commit any change.
2. Review that exact file. Add its tag and digest to `stableInputs` in
   `scripts/release-plan.ts` and merge it. Do not rebuild the zip afterwards.
3. Attach the file to a draft GitHub release for the tag:
   `gh release create v1.0.0 catalog-input.zip --draft --verify-tag=false --title "Skillpick 1.0.0"`.

### Before tagging

1. Run `pnpm audit`, `pnpm test`, `pnpm coverage`,
   `pnpm exec tsx scripts/release.ts check`,
   `pnpm exec tsx scripts/model-check.ts --catalog` and
   `node scripts/check-package.mjs --catalog`.
2. After `pnpm build`, drive the server with a real MCP client:
   `node scripts/mcp-smoke.mjs --catalog catalog/build`. It uses a temporary
   home and only reads the catalog.
3. Provision the [independent evaluation data](EVALUATION_REVIEWER_GUIDE.md).
4. Merge to main and wait for the `test` workflow, including its container job,
   to pass on that commit. The release refuses a commit without a successful
   run or one that is not on main.
5. Run **Verify signed candidate** on main. It packs once, tests that archive,
   signs it and verifies it with both Cosign and sigstore-js, without
   publishing. Its identity is not the one clients trust.
6. Confirm npm trusted publishing for `release.yml` and the `release`
   environment: `npx npm@11 trust list @piyush01singh/skillpick`.

### Publication

Do not tag a dry run. Push the single tag, then approve the `release`
environment after reviewing the commit and input. The workflow checks the
digest before extraction, runs the gates, signs the manifest, packs once, tests
and signs that archive, publishes the GitHub assets, verifies the public
copies, publishes the same tarball to npm with provenance and compares the
registry integrity. It then installs from npm on a clean runner, builds the
container from the tag, and only then publishes to the MCP Registry.

### Partial failure

Rerun the failed jobs. Never move the tag or overwrite a version.

| Failed at | State | Recovery |
| --- | --- | --- |
| Before the GitHub release is published | Nothing public | Fix the cause and rerun. An uploaded `skillpick.tgz` is reused, so the same bytes are tested again. |
| After the GitHub release, before npm | Signed assets public, npm unchanged | Rerun. `catalog-input.zip` is still attached. |
| After npm publish | Version is permanent | Rerun. The workflow skips publishing when registry integrity matches and stops if it differs. |
| `verify` or `registry` | npm `latest` points at the release | If the release is bad, `npm dist-tag add @piyush01singh/skillpick@<last good> latest`, deprecate the bad version and ship a new patch. Keep releases and tags. |

If a fix needs a code change, the tag cannot be reused: release the next patch
version.
