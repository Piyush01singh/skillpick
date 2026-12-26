# Offline pairwise experiment against f39e860

**Decision:** keep the existing ranking. The new model helped order raw
shortlists but lost first hits after routing. No fitted parameters were
installed. No runtime threshold or test label changed.

## Reproduce shortlist scoring

Run `pnpm build` and `pnpm exec tsx benchmarks/pairwise.ts` with the
[matching catalog and local batches](FIRST_CHOICE.md). Requires the hybrid
models. The script prints counts only. It neither loads the frozen suites
nor uses slot 1 for fitting or scoring.

The split groups connected components of exact family and name matches.
Hash the lexicographically smallest prefixed key with the pair-v1 seed
and assign a component to validation when the first byte is below 85.
Use only normalized requests of at least 12 words. Fit on slot 0 of the
other components and validate on slot 2 of held-out components. Reject
normalized training overlap. Held-out guides are searchable, but never
used as training targets or pairwise negatives.

For each retrieved training target, take up to five other highest-scoring
eligible guides under the existing detailed score. Fit logistic loss on
feature differences, with per-feature RMS scaling learned from training,
L2 coefficient 0.01 and 200 full-batch steps of 0.2. Features describe
matches, never identities. No hyperparameter sweep. Some negatives may
actually be acceptable alternatives. This is a clean split for the new
fit only. The pre-existing signals and cascade have seen development data
including slots 0 and 2. The [public self-review](REVIEW.md) was excluded.

Of 755 training prompts, the fit produced 3,735 pairs. The validation
target was retrieved for 355 of 361 prompts. Counting the remaining six
as misses, first hits rose from 255 to 264 (13 wins, 4 losses) and top
three rose from 321 to 322. This comparison orders one normalized
whole-query shortlist, before suppression, decomposition or merging.

## Full-path check

For a temporary source-only experiment, fit the same weights and replace
only the detailed softmax input logits with the dot product of the feature
row and fitted weights. Keep the old weakness check, cascade override
margin, ranker veto and goal merging. Replay raw requests with and without
this substitution, using distinct reply cache keys and identical encoder
outputs for identical input pairs. The script above reproduces the
shortlist comparison only. The temporary runtime variant was discarded.

| Suite | First before → experiment | Top three before → experiment | Unrelated before → experiment |
|---|---:|---:|---:|
| Held-out development families, 361 | 252 → 250 | 300 → 300 | — |
| External exact IDs, 175 | 153 → 150 | 167 → 166 | — |
| Public routing, 150 | 137 → 137 | 147 → 147 | 0 → 0 of 50 |
| Generalization by name, 150 | 137 → 137 | 146 → 146 | 0 → 0 of 50 |
| Everyday | — | — | 14 → 14 of 300 |

First-choice wins/losses were 9/11 on development validation and 1/4
on external. The paired checks did not drive any retuning. The apparent
shortlist gain fails the end-to-end requirement. Logit scale affects
certainty and cascade overrides. This experiment does not isolate their
contribution. Future work should validate calibrated decisions on new
development prompts and measure actual guide use before changing rankers.
