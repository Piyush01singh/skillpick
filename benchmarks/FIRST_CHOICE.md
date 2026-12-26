# First-choice audit at 642f157

The older table in [ROUTING.md](ROUTING.md) predates several ranking changes. With Node 22.16.0, pnpm 10.28.0, Windows x64 and catalog SHA-256 `dd8aeb8a8f66a91861a8d7ff629d99b501b531df2fafc6e3a3892c3da0721ac8`, the unmodified hybrid router scored 137/150 first, 147/150 top three, 0/50 unrelated on public routing. Two runs of the strict catalog holdout agreed on 811/1,164 first, 968 top three, 1,143 answered and 1,018 top three by name. The name gap alone is 50 requests.

## Reproduce the sample

Use the audit commit before the ranking patch, the matching local catalog and the original evaluation batches in catalog/.work/evals/done. Only the local operator needs those files. Run `pnpm build`, `pnpm check:profiles` and `pnpm exec tsx benchmarks/dev.ts slot0 --audit`. The script uses the normal hybrid router and sorts first-choice errors (including abstentions) by SHA-256 of UTF-8 `audit-v1/` followed by the expected ID. Review the first 100 in ascending hex order. Positions below start at 1. For local review join expected IDs to the first reserved example from splitExamples. No prompts are exported.

Slot 0 had 346 misses in 1,164. It is development data previously used for fitting. Slot 1 was scored only in aggregate. Labels and gates stayed fixed.

| Manual assessment | Alternative shown | Retrieved, hidden with another answer | Retrieved, abstained | Absent from all shortlists | Total |
|---|---:|---:|---:|---:|---:|
| Same public name | 0 | 9 | 0 | 0 | 9 |
| Missing distinguishing context | 8 | 7 | 1 | 3 | 19 |
| Plausible competing scope | 20 | 15 | 0 | 1 | 36 |
| Expected guide appears preferable | 14 | 16 | 2 | 4 | 36 |
| Total | 42 | 47 | 3 | 8 | 100 |

One reviewer judged task text and returned names. These are hypotheses about ambiguity, not replacement labels or proof of equivalent guide quality. The technical stage is independent of that judgment. A trace covers the union of all adaptive searches including subqueries. Absence can include exclusions and bypassed searches. Hidden includes later family deduplication, filtering and merging. A listed alternative is the clearest opportunity to improve first choice.

- Same name (1, 14, 21, 24, 38, 42, 49, 66, 73). The request gives no publisher preference.
- Missing context (7, 16, 17, 18, 28, 30, 32, 36, 47, 51, 55, 56, 60, 71, 75, 82, 83, 95, 97). For example, release checks omit which framework to use.
- Competing scope (2, 3, 4, 5, 6, 8, 9, 15, 25, 27, 29, 31, 37, 41, 44, 50, 52, 59, 62, 63, 64, 65, 68, 69, 72, 76, 79, 81, 84, 87, 89, 90, 91, 96, 98, 99). A targeted integration and a broader workflow can both fit.
- Remaining positions favor the expected guide. Of those, 30 produced another answer despite retrieving the target. Examples include the wrong platform for crash analysis (43) and the wrong language for test generation (22, 100). Try corroborating specific constraints with indexed capability terms before widening retrieval.
- Absent positions were 11, 12, 23, 28, 30, 39, 83, 84. Retrieved abstentions were 53, 82, 92.
