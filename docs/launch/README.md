# Skillpick launch rehearsal

The first audience is developers joining an unfamiliar repository who
already use a coding assistant. The action we want to observe is a developer
finding a relevant guide, inspecting it, then coming back for another task.

## Verify before sharing

Run from the repository root with Node 22 and pnpm 10. The smoke test
uses the public npm registry, npx and GitHub downloads. It creates and
removes disposable profiles and projects. npm may retain its own cache.

~~~sh
pnpm build
node scripts/launch-smoke.mjs candidate
~~~

Candidate mode compares a local build with the current published CLI.
The published trial obtains a signed light catalog for each populated
profile. The branch reuses it. A signature for an earlier commit cannot
authorize downloads by a new build. After a matching release is publicly
available, run the following before announcing the flags.

~~~sh
node scripts/launch-smoke.mjs release
~~~

Release mode calls the public npm package from empty profiles without
priming the catalog. Stop the launch if either populated project fails
to offer a guide per expected signal, the empty project downloads a catalog,
or a preview writes a project lock or assistant installation ledger.
Check the names and warnings by eye too. Signal coverage alone cannot
establish that a guide is useful.

### Candidate rehearsal against npm 1.1.1

| Synthetic repository | Published signals | Branch signals | Branch guide examples |
| --- | ---: | ---: | --- |
| Next.js, React, Prisma Client, Playwright, TypeScript | 4/5 | 5/5 | prisma-orm-setup, e2e-testing-patterns |
| requirements.txt with pytest and FastAPI | 0/2 | 2/2 | python-testing-patterns, fastapi-patterns |
| Empty of supported dependencies | — | 0 | No suggestions or catalog download |

These are feature fixtures. Do not present them as an accuracy benchmark.
The [separate routing evaluation](../../benchmarks/ROUTING.md) covers
strict search metrics. The [live assistant trial](../../benchmarks/outcomes/LIVE.md)
covers six synthetic reports and cannot predict general coding success.

## Distribution checks

- Try the [playground](https://skillpick-site.vercel.app/#own-task) in a
  fresh browser profile. Check the terminal command against npm. Browser
  metadata matches may differ from CLI results.
- Follow the [container and Skills instructions](../DISTRIBUTION.md).
  Inspect the actual [router page](https://skills.sh/piyush01singh/skillpick/skillpick-router).
  CLI discovery can succeed while the page renders a 404.
- Verify the Glama schema and score before following up on the
  [existing submission](https://github.com/punkpeye/awesome-mcp-servers/pull/23533).
  Use the [support drafts](support-requests.md) only for unresolved problems.
- Confirm the [MCP Registry](https://registry.modelcontextprotocol.io/v0.1/servers?search=skillpick)
  version and npm package agree. Check the default branch README before
  linking to its instructions. Keep unreleased examples off public channels.

## A 30-second demo

1. **0–6 s** Show a fictional requirements.txt with two lines, fastapi and
   pytest. Ask which guides someone joining the project should start with.
2. **6–18 s** Run the released repository preview from the project root.
   Show the matching signal, guide name and source. Label any cut download
   time or warm cache. Crop usernames and local paths.
3. **18–25 s** Show how to inspect one bundled guide with
   `skillpick use wshobson/agents/python-testing-patterns` on a global
   installation after checking the current ID. Keep any warnings visible.
4. **25–30 s** Show the command and invite a trial in one project.
   Do not record private guides, assistant settings or real client work.

## First two weeks

| When | Experiment | Decision |
| --- | --- | --- |
| Before posting | Watch five consenting developers try the preview on their own machines. Time from command entry to their first useful suggestion. | If fewer than four find one in a minute, fix the largest obstacle and repeat. |
| Day 1 | Use the technical launch draft with the public demo and source. | Triage reproducible setup failures before another channel. |
| Days 3–5 | Share one Python or web example where community rules permit it. | Compare useful-guide reports by channel. Never count views as activations. |
| Day 7 | Ask the pilot cohort whether they used a guide on a second day. | Record responses and nonresponses separately. Investigate why people stopped. |
| Day 14 | Choose the next guide or detection change from repeated feedback. | Add a failing fixture, rerun both smoke modes when applicable and publish a measured changelog after release. |

Record weekly totals for GitHub unique visitors, npm downloads, volunteers
who tried the preview, useful first results and second-day returns. Keep
the cohort denominator and dates beside every rate. For the 1,000-user goal
count distinct consenting people reporting useful activity in the last
30 days separately from any opt-in installation counts. Neither downloads
nor clones establish monthly active users. Leave [telemetry](../PRIVACY.md)
off by default. Collect no project files, paths or private guide IDs.
