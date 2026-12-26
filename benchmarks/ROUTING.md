# Routing evaluation

## Installed guides and live task completion

The [local ranking comparison](LOCAL_CHOICE.md) tests first choices against
e6329ad on simulated project libraries, both alone and alongside the public
catalog. The [live Codex trials](outcomes/LIVE.md) grade computed reports
and count actual search and load calls. The public strict labels and
release checks are unchanged.

## Label review and task completion at 9d18a12

The [two blinded AI reviews](blind/README.md) accepted 146/150 first
picks in common. Strict first hits remain 137/150 on the same replies.
The [executable reporting benchmark](outcomes/README.md) checks actual
output separately. Checking output columns across the shortlist produced
20/30 correct reports versus 17/30 for a first-result client. Both are
evaluation tools. Neither changes routing, the strict labels or release gates.

## Follow-up against f39e860

The [alternative review](REVIEW.md) keeps self-review judgments separate
from the strict benchmark. The [pairwise comparison](PAIRWISE.md) showed
a shortlist gain that reversed after routing. The shipped ranking weights
stay unchanged.

An overlapping search could clear a previous request's passage match count
while that request awaited the cross-encoder. A regression test reproduced
the lost result. The router now saves the relevant match decision before
yielding. The following timing check covers sequential behavior only.

Two changes reduce repeated work. Cache squared lengths for each immutable
catalog vector buffer (about 61 KiB for 7,815 passages) and compute the
query length once per search. Also, if detailed retrieval evidence already
requires abstention, skip cross-encoding. Tracing still runs the cascade
so development feature dumps include the original signals.

| Paired workload | Median ms | p95 ms | Cross-encoder calls | Total search seconds |
|---|---:|---:|---:|---:|
| Catalog slot 1, 1,164 | 62.6 → 61.1 | 223.8 → 225.4 | 3,144 → 3,126 | 97.8 → 95.7 |
| Everyday, 300 | 31.5 → 27.3 | 141.5 → 115.5 | 535 → 429 | 16.5 → 14.1 |

Method for a paired replay on the [same setup](FIRST_CHOICE.md): load
the two revisions of Store with the same catalog and built model assets.
Create one hybrid router per revision with research disabled. Iterate in
catalog-holdout order, then everyday file order. Alternate which router
runs first every request, starting with the baseline on each suite.
Count calls to model.rank, time each awaited find excluding initialization,
compare entire replies for deep equality and use nearest-rank percentiles.
No per-case output is needed. The replay tested the performance patch
before the separate overlapping-request fix. That fix only changes the
timing of a shared-buffer read within the same request.

All 1,464 replies agreed, including order and scores. Both had 812 first,
971 top-three and 1,143 answered catalog prompts, and answered 14 everyday
questions. This is one local run with variable CPU load. The reduction in
model calls was mainly on unrelated requests. Catalog tail latency did
not improve. Do not compare absolute timings across different runs.

## First-choice update since 642f157

The [100-miss audit](FIRST_CHOICE.md) used development slot 0. It found
42 cases with the target already in second or third place. See the
[evaluation roadmap](../docs/ROUTING_ROADMAP.md) for scope and next steps.
The older tables below describe earlier versions.

Hybrid results with the same local catalog and models on both sides. Cells
show first hits / top-three hits. Strict IDs apply throughout this table.

| Suite | Before | Capability reranking | Unrelated answered before → after |
|---|---:|---:|---:|
| Catalog slot 1 (1,164) | 811 / 968 | 812 / 971 | No negatives |
| External (175) | 151 / 165 | 153 / 167 | No negatives |
| Public routing (150) | 137 / 147 | 137 / 147 | 0/50 → 0/50 |
| Everyday | No positives | No positives | 14/300 → 14/300 |

Both versions answered 1,143 catalog prompts. First accuracy among all
positives moved from 69.67% to 69.76%. The improvement is small and
does not establish generalization. Slot 1 shares a generator with training.
External covers 80 overlapping guides. These sets were scored in aggregate
without using their cases to choose the patch. Public routing is a regression
set. No private release evaluation was run.

For detailed queries the reranker shifts 0.1 of the 0.2 header similarity
weight to an existing IDF-weighted capability score. It credits coverage
only for at least three distinct matching terms. The original score still
decides weakness. This uses no new model, file or network request. It can
favor richly described guides, and changes to probability margins can also
affect multi-goal merging. Short-query scoring and light mode are unchanged.

Development check only. Replay the longest traced shortlist per answered
slot 0 request with at least 12 whitespace-separated words. Apply the
detailed ordering and keep the cascade winner for an exact phrase or a
scaled gap below 0.5. Before family filtering and final router overrides,
the original order gave 796 first hits and 980 top-three hits. Adding
0.1 for capability coverage with three matching terms gave 801 and 988.
Moving that weight from the header instead gave 804 and 982. We chose
the latter for first choice. These exploratory counts are optimistic and
are not end-to-end benchmark scores.

Sequential public resource checks (`pnpm benchmark --public-check`) measured
warm p95 of 90 → 84 ms, cold start of 1.40 → 1.60 s, peak RSS of
316 → 315 MiB and 300 maximum response tokens for both. Both passed.
One pair of timings cannot establish a speedup.

A sequential rerun of the catalog benchmark compared each prompt's hit
status in memory in catalog order. First choice gained 9 and lost 8.
Top-three membership gained 8 and lost 5. Catalog p95 was 325 → 327 ms.
Those longer prompts exceeded 300 ms on both runs. The existing warm
latency gate applies to public resource and agent checks. Runs overlapping
other work varied substantially (221–346 ms catalog p95).

The built Codex MCP check passed with 137/150 first by name, 146/150 in
the top three, 0/50 unrelated and 149 ms warm p95. Breadth passed with
20/20 first in hybrid, 19/20 in light and 20/20 top three plus 0/10
unrelated in both. The configuration smoke test passed 1,105 checks on
17 configurations. It does not measure live assistant use.

## How to repeat the check

Use Node 20 or later, pnpm 10 and a local catalog with its two search models. No agent credentials are needed.

```sh
pnpm build
pnpm check:profiles
pnpm check:routing
pnpm benchmark:breadth
pnpm benchmark:agents
pnpm benchmark --public-check
pnpm benchmark:routing
pnpm benchmark:routing --stress
pnpm benchmark:routing --light
pnpm benchmark:routing --light --stress
pnpm benchmark:external
pnpm benchmark:external --light
pnpm benchmark:everyday
pnpm benchmark:everyday --light
```

The strict routing benchmark uses 150 positive tasks and 50 unrelated requests in [routing.jsonl](routing.jsonl). Each positive has one expected catalog ID. A reasonable alternative counts as a miss under this strict rule. The set covers 75 guide IDs in 74 families. It includes short requests, non-English examples, typos and tasks with several constraints. It was written separately from the catalog generation data and checked for exact overlap with the existing evaluation prompts. The aggregate results informed development, so keep the private release evaluation separate.

The stress run adds nine deterministic wording changes per task, including a typo, shortened wording and common conversational framing. The 1,800 variants measure sensitivity to phrasing. They share the 200 original labels. No benchmark file is read during catalog construction or user searches.

## Results with learned intent profiles

The catalog includes 1,200 guides. The default search can use 1,164 of them. The research pack stays opt-in. The profile audit found a matching intent vector, concepts, triggers and capabilities for all 1,200. It extracted explicit example text for 933 guides and exclusions for 218. It does not invent missing exclusions.

| Evaluation | First correct | In top three | Unrelated requests answered |
|---|---:|---:|---:|
| Strict public IDs before learned profiles | 124/150 | 127/150 | 1/50 |
| Strict public IDs with learned profiles | 137/150 | 141/150 | 0/50 |
| Keyword fallback on the same tasks | 109/150 | 109/150 | 0/50 |
| Hybrid wording variants | 1,212/1,350 | 1,246/1,350 | 3/450 |
| Keyword wording variants | 955/1,350 | 955/1,350 | 0/450 |
| Additional breadth check, hybrid | 19/20 | 20/20 | 0/10 |
| Additional breadth check, keyword | 18/20 | 18/20 | 0/10 |
| New MCP suite, first run per host | 133/150 | 137/150 | 1/50 |
| New MCP suite, final retest per host | 135/150 | 138/150 | 1/50 |
| Catalog holdout, strict ID | 689/1,164 | 760/1,164 | No unrelated prompts |

The strict public set uses one exact ID per prompt. It informed development. Hybrid search answered 148 of 150 positive requests, so 137/148 or 92.6% had the expected first pick. The small [breadth suite](breadth.jsonl) accepts one of several public names. Its minimum first and top-three rates are 90% and 95% for hybrid search, 75% and 80% for the keyword search of 1.0.0, with zero unrelated matches allowed.

The [new suite](generalization.jsonl) uses 150 newly authored prompts covering 125 distinct names with one expected guide name per task, plus 50 unrelated requests. The prompts and labels were frozen before scoring. The initial 88.7% precision prompted changes to ambiguous matches using development data. The retest measures regression performance. It is no longer a blind evaluation. Each host received the same requests, so the seven runs provide 200 distinct prompts, not 1,400 independent samples. The benchmark starts a separate built MCP process in a temporary home per host, with Bash enabled and no agent hints. It tests the protocol and host configuration. It cannot determine whether a live assistant invokes the tool or follows its advice.

| MCP host | First correct among all answered | Top-three accuracy | False positives | Warm p95 |
|---|---:|---:|---:|---:|
| Claude Code | 135/149 | 92% | 2% | 130 ms |
| Codex | 135/149 | 92% | 2% | 104 ms |
| Antigravity | 135/149 | 92% | 2% | 106 ms |
| Gemini CLI | 135/149 | 92% | 2% | 114 ms |
| OpenCode | 135/149 | 92% | 2% | 125 ms |
| Cursor | 135/149 | 92% | 2% | 158 ms |
| Copilot | 135/149 | 92% | 2% | 99 ms |

The public suites require first-choice precision above 90% across all answered tasks, at least 85% top-three accuracy and no more than 5% of unrelated requests answered. The agent benchmark also checks warm p95 below 300 ms. Desktop timing varies with concurrent workloads. The private release command `pnpm benchmark --budgets` still requires distinct golden IDs and unrelated requests supplied by the release operator. The public and generated datasets cannot replace that gate. Since 23 December 2026 the private test blocks only on top-three accuracy below 85%; it prints precision and unrelated picks without blocking, by the owner's decision.

Two public resource checks measured 2.07 to 2.13 seconds to the first reply, 126 to 130 ms warm p95, 332 to 337 MiB peak memory and at most 130 tokens per response. The clean installation used 123.2 MiB including its expanded runtime. The 455 configuration checks include a website with Stripe payments and Vercel deployment. All seven hosts with Bash returned `frontend-design`, `stripe-integration` and `vercel-deploy` in order.

**Catalog-wide limitation.** The final reserved-prompt test returned results for 1,047 of 1,164 requests. First-choice precision among answered requests was 65.8%. The top three matched 65.3% by ID and 67.7% by name. It first measured 758 exact top-three hits before a retest reached 760. This is materially below the target on specialized tasks. The prompts came from the same generation process as training, so this is a check for unseen wording across the catalog, not an independent sample of real users.

## How the profiles work

Every guide gets a 384-dimensional vector computed from seven local development requests. The package stores a quantized centroid and an index of hashed terms weighted by frequency across guides. The two files total about 1.2 MB. The runtime never opens the development prompts and makes no network calls for inference. An exact match on the ID, version, name and description binds each profile to a guide. An unknown revision uses the existing text and passage search. A release profile audit fails if any guide lacks a matching centroid.

A separate 2.86 MB binary index stores hashed terms, passage numbers and capability weights. Startup validates the catalog metadata, passage bytes and cache checksum before using it. A missing or outdated cache falls back to building the index locally. The profile check rebuilds the index and compares it byte for byte.

The hybrid router compares a query with the learned goal, title, description and passages, and adds evidence from distinctive words. It can accept a clear leader early, resolve a close match using an explicit guide name, keep supported alternatives or abstain. A small set of rules handles common web briefs, testing and review requests. Multiple goals use at most three separate searches plus a combined fallback if none match. Multi-step prompts may therefore take longer than a single request. Bash availability, agent restrictions, blocked skills, conflicts and the research setting still apply.

## Rebuilding and validating profiles

The ordinary build uses the checked-in weights. To retrain, supply the local catalog, the pinned model files and the validated development batches in `catalog/.work/evals/done`. Run `pnpm build`, `pnpm train:intents`, `pnpm build` again and `pnpm check:profiles`. Keep the weights and `benchmarks/training.bin` together in the revision. The latter contains only normalized prompt fingerprints and stays outside the npm package.

For each ID the deterministic split reserves the original diagnostic slot and the next two positions in cyclic order. The remaining seven form the 8,400 training examples. The old pipeline self-tests cover the source batches, so those self-tests are no longer evidence of unseen accuracy. `pnpm benchmark:catalog` uses the second reserved example per visible skill. The first and third reserved examples are now development data and were used for ranker fitting. A normalized fingerprint check rejects training overlap in the public and private evaluation suites. The private check also rejects duplicates and reuse of the 430 distinct public prompts. This detects punctuation, case and spacing changes but cannot detect paraphrases.

## Historical results for phases 1 to 4

The baseline is the local shared router immediately before phases 1–4. Both runs used the same 1,200-skill catalog, local models and task labels, with no agent hints. First-choice accuracy and top-three accuracy include unanswered tasks. Precision uses only answered positive tasks. False positives count unrelated requests receiving any result.

| Original prompts | Correct first | Correct in top three | Answered | Precision | False positives |
|---|---:|---:|---:|---:|---:|
| Hybrid before | 100/150 | 100/150 | 115/150 | 87.0% | 3/50 |
| Hybrid after | 108/150 | 109/150 | 125/150 | 86.4% | 3/50 |
| Keyword before | 65/150 | 74/150 | 100/150 | 65.0% | 16/50 |
| Keyword after | 75/150 | 78/150 | 102/150 | 73.5% | 3/50 |

| Wording variants | Correct first | Correct in top three | Answered | Precision | False positives |
|---|---:|---:|---:|---:|---:|
| Hybrid before | 782/1,350 | 790/1,350 | 868/1,350 | 90.1% | 8/450 |
| Hybrid after | 891/1,350 | 898/1,350 | 992/1,350 | 89.8% | 25/450 |
| Keyword before | 300/1,350 | 343/1,350 | 553/1,350 | 54.2% | 132/450 |
| Keyword after | 451/1,350 | 473/1,350 | 620/1,350 | 72.7% | 39/450 |

The extra hybrid recommendations reduced missed opportunities. They also included 17 additional wrong answers on unrelated variations. The next evaluation should measure rejection of conversational, out-of-domain prompts on a fresh blind set. Local hybrid p95 query time was 230 ms before and 223 ms after on the original prompts, and 241 ms before and 277 ms after on the variants. These desktop timings include concurrent development activity. See [raw counters and input hashes](routing-results.json).

## What the checks exercise

The pipeline extracts descriptive phrases, concepts, task examples and exclusions. It uses public metadata alone for link-only guides. Older installed catalogs keep their original signed files. The hybrid index derives missing profiles using descriptions and up to three local body chunks. Keyword-only routing can use descriptions when no local body index is available. The profile audit verifies the schema and checks that every guide has triggers.

All 1,200 local records produced triggers, capabilities and concepts. The extractor found explicit examples in 394 records and exclusions in 218. It leaves missing examples and exclusions empty.

The shared router combines passage similarity and term overlap with a weighted capability index. It considers up to 40 candidates across the three signals, keeps a fast path for clear matches and can score up to eight distinct candidates on uncertain searches. Agent compatibility, blocked skills, research visibility and Bash requirements still apply.

The agent check runs the built MCP server in temporary homes and exercises the keyword router separately. It tests all seven supported agent configurations, with and without Bash, and sends different context values for identical task text. It does not launch the desktop apps or measure how often their models decide to call Skillpick.

Optional MCP input can look like this.

```json
{
  "task": "Show where the slowdown is coming from",
  "context": {
    "intents": ["trace requests between services"],
    "technologies": ["OpenTelemetry"],
    "task_type": "debugging"
  }
}
```

Each list accepts up to six strings of 80 characters each. The action is limited to 48 characters. The original task remains required. The assistant supplies these hints through its existing MCP call and no extra hosted inference service is needed.

## Request handling in 1.0.0

- A request with several explicit steps ("…, then …", "Finally …", "review the PR and …") is searched goal by goal. A single goal is searched exactly as written.
- Each result names its source repository. When a reply has results but some goal has none of them, `uncovered` lists that goal. To stay within 300 tokens the MCP server drops the repeated `source` field (the result ID already names the repository) before it drops any recommendation.
- A request with no subject ("make it better") returns no result and asks for detail.
- Everyday phrasing ("nobody finds my page on Google") is translated into technical terms only when the request as written finds nothing.
- "Skip the tests" and "no need for X" exclude X. The same guide name from two publishers is offered once.

Development examples for these behaviours are in `test/intent.test.ts`. They were written separately from every evaluation set.

### Measured before and after

Frozen v2 is LLM-authored and not human validated. Both runs used the same catalog and machine.

| Measure | Before | After |
|---|---:|---:|
| Top three | 85.39% | 85.59% |
| First pick | 74.37% | 74.27% |
| Precision | 75.13% | 75.03% |
| Unrelated requests answered | 2.07% | 2.07% |
| Website top three | 68.35% | 68.35% |
| Multi-goal coverage | 53.13% | 53.13% |
| Complete multi-goal | 25.42% | 25.42% |

The public, routing, stress, keyword, breadth and agent suites scored the same before and after. These changes mainly affect what a reply says (source, uncovered goals, requests for detail). They do not improve measured website or multi-goal accuracy, which remain far below the product goals.

Tried and removed because they did not improve measurement: a longer list of action verbs for splitting, carrying "it" forward between goals, a longer website feature list, and adding technical terms to every query.

Known gaps: many Spanish and French requests still find nothing or only match a product name, and "profile" can match unrelated profile guides.

## Ranking alongside brief rules

### Method

`pnpm exec tsx benchmarks/dev.ts [slot0|slot2|composed|public|generated]` measures the sets that may guide changes: reserved catalog slots 0 and 2, the public suites and the generated suites. It never opens `benchmarks/frozen` or the catalog-holdout slot. The `composed` group joins two or three reserved prompts of unrelated skills into one request, so every goal has a known answer. Slots 0 and 2 were also used to train the ranker, which makes them slightly optimistic. None of these numbers is an accuracy claim.

**Protocol deviation.** The first diagnosis read individual prompts and failures from `frozen/v1` and compared settings on it. The manifest of v1 calls it retired to development, but the instructions for this work ruled out the whole `frozen` directory. That reading is what first pointed at the brief rules, so v1 is not evidence for this change. The threshold was chosen again on the sets above. Frozen v2 was only run for aggregate numbers: once before and once after.

### What was wrong

- **Brief rules answered alone.** About a dozen hand-written rules in `brief.ts` name one general guide from a few words ("dashboard", "deploy" and "site"). They skipped ranking, showed the same 0.846 confidence whether right or wrong, and left two slots empty. On reserved slot 2 they matched 28 requests and were right first on 2.
- **Goal splitting cannot beat first-pick accuracy.** Three slots shared by two or three goals leave about one slot per goal, so coverage follows the accuracy of the first pick, on shorter text with less context.
- **Fragments took slots.** In 45 of 120 composed three-goal requests, a goal's own "and test ..." clause was split off. Slots were filled in reading order, so the last goal was dropped.

Wrong first picks on slot 2 after the change (1,164 prompts, 778 right, 24 unanswered):

| Kind | Prompts |
|---|---:|
| Right guide is in slot 2 or 3 | 164 |
| Shortlisted but not shown | 138 |
| Same guide name from another publisher | 35 |
| Never shortlisted | 25 |

This is mainly a ranking problem between closely related guides. Retrieval misses are rare.

### What changed

- The ranker also runs when a brief rule matches. It fills the open slots, and its own pick leads when it is at least 90% sure. The threshold is 0.9 because 0.5 to 0.8 cost first picks on the public suites.
- When more parts have an answer than there are slots, the parts the ranker is surest about are kept, in the order requested.

### Before and after

| Measure | Before | After |
|---|---:|---:|
| Frozen v2 precision | 75.03% | 76.54% |
| Frozen v2 first pick | 74.27% | 75.78% |
| Frozen v2 top three | 85.59% | 87.89% |
| Frozen v2 beginner / professional top three | 77.76% / 93.40% | 79.76% / 96.00% |
| Frozen v2 unrelated requests answered | 2.07% | 2.07% |
| Frozen v2 website first pick | 56.57% | 58.25% |
| Frozen v2 website top three | 68.35% | 76.09% |
| Frozen v2 goal coverage | 53.13% | 59.38% |
| Frozen v2 complete multi-goal (59 prompts) | 25.42% | 33.90% |
| Public check precision / top three | 90.67% / 97.33% | 90.67% / 97.33% |
| Agent suite precision / top three, every host | 92.00% / 97.33% | 91.33% / 97.33% |
| Stress variants precision / top three | 89.54% / 95.93% | 89.47% / 96.15% |
| Keyword mode precision | 85.95% | 85.95% |
| Breadth first / top three, hybrid | 20/20, 20/20 | 20/20, 20/20 |
| Development: slot 2 precision / top three | 66.96% / 79.47% | 67.40% / 80.58% |
| Development: composed two-goal coverage | 71.25% | 70.83% |
| Development: composed three-goal coverage | 58.06% | 62.78% |

The catalog-holdout benchmark was not rerun.

The agent suite lost one first pick of 150: a request about a pricing grid on mobile now leads with a Tailwind guide, and the expected guide is second.

Requests that match a brief rule now cost a normal search instead of none. With old and new code run alternately on a busy machine, warm p95 was 167 to 210 ms before and 163 to 227 ms after. Both versions exceeded the cold-start limit in the first, busiest round. No packaged data file changed.

### Tried and dropped

- **The ranker overruling the rule cascade.** At a probability lead of 0.6 or more it gained 3 of 1,164 first picks on slot 2, which the ranker was trained on. At 0.4 it cost public first picks.
- **Discriminatively trained intent centroids.** In an offline prototype with retrieval scores only, first picks rose by 1 to 2 points on slots 0 and 2 and fell by 2 points on the public suite.
- **Giving a spare slot to the runner-up of the least certain goal.** Two-goal coverage moved from 71.25% to 71.67%, which is one goal.
- **Abstaining more.** See below.

### Can the private gate be reached?

These figures predate the next section, which raises precision by about two points and does not change the conclusion.

When this was measured, the gate asked for precision above 90% and the right guide in the top three for at least 85% of all tasks. Sorting slot 2 by the ranker's certainty shows the trade:

| Share of requests answered | Precision | Top three, of all requests |
|---:|---:|---:|
| 39% | 97.1% | 38.2% |
| 49% | 91.6% | 46.3% |
| 69% | 84.7% | 63.2% |
| 98% | 68.2% | 80.9% |

The ranker's certainty is a good signal and the displayed `confidence` is a poor one: its top 39% are only 81.6% right. Better calibration would make replies more honest, but abstaining cannot meet both limits. With 85% of requests answered, first picks would have to be right for more than 76.5% of all tasks and nearly every mistake would have to be withheld. On prompts like frozen v2 the gate is not reachable with the current models. It may pass on private data that resembles the public suites, which are closer to how a guide describes itself.

## Detailed requests

### What was wrong

The rule cascade was tuned on short requests of about eight words. People often write 25 to 45. On 3,492 English situational requests the right guide was among the roughly 60 candidates 97% of the time but came first only 64% of the time. Three causes were found:

- The cascade's rules did not suit longer text.
- A brief rule led with its general guide in detailed requests it only partly described. On 95 such requests it was right 36% of the time, and searching the whole request was right 67% of the time.
- One request in prose ("fix X and add Y") was split into several goals. With three or more parts the split was right first 55% of the time, and the whole request 78%.

### What changed

- Requests of 12 words or more are ordered by a weighted sum of five signals already computed for every candidate (`detailed` in `packages/core/src/ranker.ts`). The cascade still decides whether to answer, and keeps its pick when the scores are close or the request names the guide. A minimum score rejects requests no guide fits.
- In a detailed request a specific guide outranks a brief rule at a certainty of 0.5 instead of 0.9.
- The whole request's guide leads its parts when it is clearly more certain, or when the wording is prose with no "then" or "finally".
- Typo correction no longer changes real words. It had turned "nestjs" into "nextjs", "motion" into "notion" and "preview" into "review".

No model, data file or download changed.

### Data

The weights were fitted on reserved catalog slot 0 and on situational requests for half of the guides that have them, then tested on slot 2 and the other half. The situational requests were written by AI agents that saw only guide names and descriptions. They cover 582 of 1,164 guides, because a safety filter stopped the other batches and they were not retried. The weights are shared by all guides, so guides without requests are not put at a disadvantage. Another 224 practice tasks, also written by AI agents, were split in two: one half was read to diagnose, the other was only scored. None of this is an independent review.

### Before and after

| Measure | Before | After |
|---|---:|---:|
| Held-back practice tasks, precision (84 with a guide, 28 without) | 66.7% | 74.7% |
| Held-back practice tasks, top three | 88.1% | 85.7% |
| Held-back practice tasks, unrelated answered | 5/28 | 1/28 |
| Frozen v2 precision | 76.54% | 78.67% |
| Frozen v2 first pick | 75.78% | 77.88% |
| Frozen v2 top three | 87.89% | 87.39% |
| Frozen v2 beginner / professional top three | 79.76% / 96.00% | 78.96% / 95.80% |
| Frozen v2 unrelated requests answered | 2.07% | 2.07% |
| Frozen v2 website top three | 76.09% | 75.76% |
| Frozen v2 goal coverage | 59.38% | 61.72% |
| Frozen v2 complete multi-goal (59 prompts) | 33.90% | 38.98% |
| Public check precision / top three | 90.67% / 97.33% | 90.67% / 97.33% |
| Agent suite precision / top three, every host | 91.33% / 97.33% | 91.33% / 97.33% |

First picks improved. Top three fell slightly, and in several-goal requests the first goal's guide leads a little less often (88% to 85% on a quarter of the generated suite).

Frozen v2 and the held-back tasks were each run twice: once when the design was fixed, and once after the typo correction, which a unit test exposed. Before that fix, frozen precision was 78.56% and held-back precision 73.5%. Neither result was used to change anything.

### Tried and dropped

- **A learned projection of the query vector.** It gained 5 points on catalog prompts and lost points on public and practice requests. With situational requests in training it memorised the guides it was trained on.
- **A larger retrained ranker.** 2 to 3 points at most on situational requests, with public first picks lost.
- **More weight for the cross-encoder.** No gain on situational requests.
- **Adding the situational requests to the guides' own profiles.** Guides that had them rose by 5 to 14 points and the others fell by 2 to 5. Worth repeating only with requests for every guide.

### Known gaps

Requests that avoid all of a guide's vocabulary, and most requests that are not in English, remain weak: about 45% first on the latter. Both need better language models or examples for every guide, not another weighting.

## Names inside Chinese, Japanese and Korean text

These languages often write an English name against the surrounding text, as in "nuxtでブログ". The router read the whole run as one unknown word, so the name matched nothing. It now puts a space where the two scripts meet. Other requests are searched as before. No model, data file or threshold changed.

"Before" is the branch with the detailed-request ranking above.

| Measure | Before | After |
|---|---:|---:|
| Non-English situational practice requests (116), first pick / top three | 48 / 57 | 52 / 61 |
| Read practice tasks (84 with a guide), first pick / top three | 65 / 68 | 66 / 69 |
| Held-back practice tasks (84 with a guide), first pick / top three | 62 / 72 | 63 / 73 |
| Held-back practice tasks, unrelated answered | 1/28 | 1/28 |
| Frozen v2 precision | 78.67% | 78.77% |
| Frozen v2 first pick | 77.88% | 77.98% |
| Frozen v2 top three | 87.39% | 87.59% |
| Frozen v2 unrelated requests answered | 2.07% | 2.07% |
| Public check precision / top three | 90.67% / 97.33% | 90.67% / 97.33% |
| Agent suite precision / top three, every host | 91.33% / 97.33% | 91.33% / 97.33% |
| Breadth first / top three, hybrid; keyword | 20, 20; 17, 17 of 20 | 20, 20; 17, 17 of 20 |

All practice requests are AI-written and the gains are a handful of requests. A read practice task showed the problem. This is not an independent review.

### Tried and dropped

- **Counting Chinese and Japanese characters toward the length of a detailed request.** No more first picks, and one fewer request in the top three.
- **Refitting the detailed-request weights**, alone and with a stemmed description overlap, name matches, capability or the cascade's picks. Gains on one half of the data were lost on the other.
- **Penalising guides whose vectors sit close to many others.** No gain.
- **Filling the second and third slots from the trained ranker or the cascade.** Within one or two requests of the current order.
- **Answering long requests that the cascade leaves unanswered.** At most one in four of the added first picks was right.
- **Letting the searched guide lead a brief rule at any certainty in detailed requests.** It gained 3 of 55, too few to separate from noise.

## Private skills

Private skills are ranked apart from the catalog, by the same word vectors as
[light mode](#light-mode). `benchmarks/private.ts` builds 60 libraries of 30 skills
from the test split of SkillRet, which is in neither the catalog nor any training
data here, and asks for ten of the skills in each.

| Measure | Keywords only (1.0.0) | Now |
|---|---:|---:|
| Right private skill first | 62.0% | 81.0% |
| Right private skill in top three | 68.2% | 86.8% |
| Same, using only the first seven words of each request | 15.5% | 28.0% |
| Right private skill leads the whole reply (light mode) | 54.8% | 79.3% |
| A private skill shown for a public catalog task | 3.8% | 7.4% |
| A private skill shown for a short public task | 3.1% | 10.6% |
| A private skill leads the reply to a public catalog task | 1.3% | 3.7% |
| A private skill shown for an everyday question | 0.7% | 1.3% |

The last four rows are the cost: private skills get in the way more often. Some of
those are fair matches, since the libraries hold general skills. A weak match only
takes the last place. The limits were chosen on libraries built this way. Short
requests that share no words with a skill's description are still often missed.

## Word vectors in full mode

Full mode uses the same word vectors as a sixth signal. The ten closest guides join
the candidates, and in requests of 12 words or more closeness is part of the
weighted sum with a weight of 0.5. The weight was chosen on reserved slot 0, where
0.2 to 0.6 gave nearly the same result. Whether to answer at all is decided
without it.

| Evaluation | 1.0.0 | Now |
|---|---:|---:|
| Outside tasks, first pick / top three | 84.0% / 94.3% | 86.3% / 94.3% |
| Reserved slot 2, first pick / top three | 67.9% / 80.9% | 68.1% / 82.0% |
| Public, agent, breadth, website, typo and unrelated suites | | same |
| Frozen v2 precision | 78.8% | 78.9% |
| Frozen v2 first pick / top three | 78.0% / 87.6% | 78.1% / 88.1% |
| Frozen v2 unrelated requests answered | 2.1% | 2.1% |
| Frozen v2 goal coverage | 61.7% | 60.2% |
| Frozen v2 complete multi-goal (59 prompts) | 39.0% | 37.3% |

This is a small gain. Several-goal requests in frozen v2 lost one complete answer
out of 59, although generated ones gained (68.8% to 70.0% of goals).

**Dropped: a second opinion on silence.** Light mode's silence rule was also given a
say in full mode. It halved the everyday questions answered, from 14 to 7 of 300,
and cost under one point on development prompts. Frozen v2 showed the real price:
41 more of its 999 requests got no answer, mostly plainly worded ones, and the top
three fell to 85.5%. The rule was removed, not adjusted. Frozen v2 was therefore
run twice for this change, and its first run decided something.

## Light mode

Light mode is what `try`, `--light` and any machine without the models use. In
1.0.0 it matched keywords. It now also compares meaning, with one 128-number
vector per word piece in `lexicon.bin` (2.3 MB, inside the npm package). A request
is the weighted sum of its vectors, so no model runs. Replies take about 10 ms at
the 95th percentile, and loading takes about 0.2 seconds longer.

Three signals are added up: closeness in meaning, the shipped word statistics and
the keyword score. A separate rule looks at the same signals and stays silent when
the request does not look like work a guide could help with.

| Evaluation | 1.0.0 | Now | Full models |
|---|---:|---:|---:|
| Outside tasks, first pick right | 40.6% | 85.7% | 86.3% |
| Outside tasks, in top three | 49.1% | 96.0% | 94.3% |
| Everyday questions answered (lower is better) | 9.3% | 1.3% | 4.7% |
| Reserved catalog prompts (slot 2), in top three | 41.1% | 74.7% | 82.0% |
| Strict public set, in top three | 71.3% | 96.7% | 97.3% |
| Strict public set with wording changes, in top three | 70.7% | 95.6% | 96.8% |
| Website requests, in top three | 83.1% | 95.5% | 95.5% |
| Two goals in one request, goals covered | 36.3% | 65.0% | 72.9% |
| Unrelated requests in the strict set answered | 0/50 | 2/50 | 0/50 |
| Frozen v2 precision | 63.9% | 81.1% | 78.9% |
| Frozen v2 first pick | 51.5% | 68.6% | 78.1% |
| Frozen v2 top three | 53.5% | 75.5% | 88.1% |
| Frozen v2 beginner / professional top three | 32.1% / 74.8% | 54.7% / 96.2% | 79.8% / 96.4% |
| Frozen v2 unrelated requests answered | 9.3% | 9.7% | 2.1% |
| Frozen v2 complete multi-goal (59 prompts) | 17.0% | 33.9% | 37.3% |

Frozen v2 was run once for light mode, for totals only, after everything was
fixed. It is the fairest row here and shows where the models still earn their
download: plainly worded requests, and staying silent.

The strict set shows a regression: "Translate good morning into Italian" now finds a
translation guide, and one arithmetic question gets a weak match.

**Outside tasks** are the 175 requests in [external.jsonl](external.jsonl), from
[SkillRet](https://huggingface.co/datasets/ThakiCloud/SKILLRET) (arXiv 2605.05726,
Apache-2.0). They cover 80 guides that are also in this catalog, and nobody on this
project wrote the requests or the labels. They were written by a model, as were
the training requests from the same dataset, so shared style may flatter light
mode. They were left out of training, as was every other SkillRet request for a
guide in this catalog.

**Everyday questions** are 300 questions people wrote for
[Dolly 15k](https://huggingface.co/datasets/databricks/databricks-dolly-15k)
(CC BY-SA 3.0), in [everyday.jsonl](everyday.jsonl), also left out of training.
They are clearly unrelated to software work. Requests that sound like work but
have no guide are harder and are not measured here.

The mix and the silence rule were fitted on reserved slot 0 and other Dolly
questions. Slot 2 and the public sets then guided the choice between a few
settings, so read them as development results. To rebuild the file, run
`scripts/lexicon/data.ts`, `train.py` and `fit.ts` in that order. The first script
names the two free downloads it needs.
