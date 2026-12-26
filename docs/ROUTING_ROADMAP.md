# Skillpick discovery and evaluation roadmap

## What to optimize

Optimize the first useful guide loaded per request. Keep exact first-ID accuracy as a reproducible diagnostic alongside top-three recall, abstentions and unrelated picks. A router can retrieve the expected guide and still fail because an assistant never calls it, loads a different guide or fails the task.

At [642f157](https://github.com/Piyush01singh/skillpick/tree/642f157), the [local audit](../benchmarks/FIRST_CHOICE.md) found 92 of 100 missed IDs in the candidate pool. It also found substantial label ambiguity. Expanding the catalog or spending more time on retrieval alone has limited upside for those misses.

### What the checkout does

- [Store](../packages/core/src/store.ts) supplies visible guides and optional local models. [AdaptiveIndex](../packages/core/src/adaptive.ts) pools passage, intent, vocabulary, capability and word-vector matches. The cascade, learned veto and [detailed ranking](../packages/core/src/ranker.ts) interact. [Router](../packages/core/src/router.ts) also handles brief rules, context, family diversity and multiple goals. A better shortlist score need not improve the final reply.
- [Local scanning](LOCAL_SKILLS.md) is opt-in. [Host setup](AGENTS.md) connects a router and MCP service. The user can choose what to load. Public catalog profiles depend on matching revisions. A newly scanned guide should be measured separately from a guide with learned profiles.
- [Public metrics](../benchmarks/metrics.ts) gate precision among answered positives, top-three across positives and unrelated answers. [Catalog holdout](../benchmarks/catalog-holdout.ts) tests one reserved positive per visible ID with no negatives. [Host tests](../benchmarks/generalization.ts) exercise protocol/configuration using the same prompts. Seven host runs are one prompt set. These checks cannot establish live invocation or task success.

## Comparable approaches

This is a selective review of upstream documentation, not a head-to-head execution study. Links track upstream changes. Only Skillpick was run here. No upstream success rate is transferable across these different tasks, catalogs and judges.

| Project and primary source | Documented capability | Practical comparison or limit |
|---|---|---|
| [Vercel Skills](https://github.com/vercel-labs/skills) | Find, install and update across agents, with commit and content checks for frozen installs | Strong reproducibility reference for imports. Installing a known package and ranking a free-text request answer different questions. |
| [OpenSkills](https://github.com/numman-ali/openskills) | Install from private or local sources, sync a listing into AGENTS.md and read on demand | Useful for file-based hosts. Compare the context cost of a listing with Skillpick’s router and tool reply as catalog size grows. |
| [ClawHub](https://github.com/openclaw/clawhub) | Versioned registry, embedding search, moderation hooks and CLI pinning | Fresh public discovery with a service dependency. Skillpick can search downloaded and scanned material locally, with a freshness cost. |
| [Mane087 Skill Router](https://github.com/Mane087/skill-router) | Deterministic MCP shortlist with phase, framework, file-pattern and other evidence, plus baseline evaluation | Direct comparator for explainability. Richer manifest signals depend on available metadata. Test context gains where a prompt omits its language. |
| [Jev](https://github.com/himomohi/jev-skill-router) | API-based routing and instruction checks, confidence thresholds and a bounded request budget | Offers deeper inspection with network, privacy and latency tradeoffs. Use it as inspiration for checking close candidates locally. |
| [Agentic Skill Router](https://github.com/legendtkl/agentic-skill-router) | Embedding-free selection and experiments tracking host trigger rate separately from routing | Tests the decision to invoke. Host policy and model version can change outcomes independently of Skillpick ranking. |
| [Skillar Local](https://github.com/changeroa/skillar/blob/main/local/README.md) | Local index diagnostics, recorded or authored evaluation cases and configurable capture | A model for replay and stale-index diagnostics. Prefer synthetic cases by default to avoid persisting sensitive task text. |
| [Anthropic Skill Creator](https://github.com/anthropics/skills/blob/main/skills/skill-creator/SKILL.md) | Trigger-oriented descriptions and iterative skill evaluation | Improve confusing descriptions with maintainers. Single-skill triggers alone do not measure competition among similar guides. |
| [SkillRet](https://github.com/skillretbenchmark/SKILLRET) | Distinct retrieval and reranking evaluations and mined hard negatives | Mine confusable training pairs. Skillpick’s [external subset](../benchmarks/external.ts) covers only overlapping guides, and cannot reproduce the full benchmark. |
| [SkillsBench](https://github.com/benchflow-ai/skillsbench) | Task packages with executable verifiers for agent outcomes | Adapt the verifier design for paired task trials. Execution requires sandboxing and costs more than checking IDs. |

## Priorities and proposed decision criteria

Estimates are engineering days for one person, excluding reviewer time and model spend. These are experiment targets. Existing public, resource and private release gates continue to apply.

1. **P0 · Establish a stronger judge (3–5 days).** Freeze 200 newly authored tasks across duplicate names, adjacent specialties, missing context and hard negatives. Have two reviewers independently mark acceptable IDs, preferred ID or abstention before scoring. Record agreement and resolve every disagreement. Report exact and acceptable first hits separately. Risk of label drift means versioning the judgments and keeping strict history.
2. **P0 · Improve close decisions offline (4–7 days).** Mine wrong rivals from training prompts only. Evaluate a compact pairwise reranker against the current cascade on the same eligible candidates. Compare with a simple capability baseline and a context ablation. Advance only for at least 2 percentage points more strict first hits on fresh evaluation, no top-three or unrelated regression, and at most 10% higher warm p95. Check linked and local-only guides separately. Shared-source overfitting is the largest risk.
3. **P1 · Measure actual use (5–8 days).** On two hosts run 30 sandbox tasks with fixed versions, three seeds and three conditions (no router, router, supplied correct guide). Report calls, loads, verifier passes, tokens and time. Seek at least 5 points more verified completions over no router with no additional unrelated loads. Treat wide intervals as inconclusive. Isolate untrusted guide execution and cap spend.
4. **P1 · Make choices inspectable (2–3 days).** Prototype opt-in match reasons, publisher/revision and index freshness using existing metadata. In 30 duplicate or stale fixtures require correct provenance for every displayed result, no private content in telemetry and unchanged default reply size. Avoid presenting rank scores as calibrated probabilities.
5. **P2 · Test portable restoration (3–5 days).** Exercise pinned imports, updates and rollback on two clean machines with 20 fixtures. Require identical revisions and content after restore, visible drift warnings and zero silent overwrites. Handle removed upstream revisions explicitly. Keep discovery offline after installation.

## Repeatable loop

1. Record commit, catalog and model hashes, runtime, host, hardware and data provenance. Separate development, frozen selection checks and operator-only release data. Reject training overlaps and review near duplicates by family.
2. Run the [audit](../benchmarks/FIRST_CHOICE.md) on development only. Inspect changed decisions, including confident losses and abstentions. Select one hypothesis and predeclare thresholds before touching fresh evaluation.
3. Rebuild, run tests, profile checks and routing checks. Compare the baseline and candidate on the same machine in alternating order, with no concurrent workloads. Report paired wins/losses, bootstrap intervals by guide, cold start, warm p95, memory and response size. Use the [routing commands](../benchmarks/ROUTING.md) for public, breadth, external, everyday, light and host checks.
4. Score frozen cases once in aggregate. If a failure informs a change, reclassify that set as development and obtain a fresh check. Keep private cases local. Require the operator’s separate private budget run before release. Retain small, reversible changes with a documented tradeoff and rerun after catalog refreshes.
