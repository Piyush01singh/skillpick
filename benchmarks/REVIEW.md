# Reviewing alternatives without changing strict scores

The [snapshot](review-snapshot.jsonl) records public picks by exact ID at
f39e860 with the catalog in [the audit](FIRST_CHOICE.md). It includes all
13 public first-choice misses plus 13 correct controls selected by ascending
SHA-256 of `public-review-v1/` and the verbatim task. Each key is the
first 16 hex digits. Controls and misses are mixed in that same order.

## Reproduce and challenge

From the project root with the matching local catalog and a built runtime,
run the first command on the baseline to check every snapshot pick. The
second produces a reviewer packet on stdout. Only scoring can run without
a catalog.

```sh
pnpm exec tsx benchmarks/review-public.ts verify
pnpm exec tsx benchmarks/review-public.ts packet
pnpm exec tsx benchmarks/review-public.ts score
pnpm exec tsx benchmarks/review-public.ts score reviewer-a.jsonl reviewer-b.jsonl
```

Give reviewers only the packet. It includes the request and public guide
descriptions for the union of the target and returned IDs, ordered by a
hash of task plus ID. It omits ranks and target flags. Single-choice cases
can reveal the target. This is a bounded choice set, not a full-catalog judgment.

Each reviewer fills in `accept` (all applicable IDs, possibly empty) and
`reason` for every row. Accept a guide if the description supports the
requested action and explicit constraints without assuming an unmentioned
platform. Reject topic overlap alone. Keep separate files and compare
exact set agreement before adjudicating disagreements. Scoring rejects
missing or duplicate cases, out-of-pool IDs, duplicate choices and blank
reasons. A disputed target still counts for strict scoring. For a changed
catalog or new predictions, collect a new versioned packet before comparing.

## Pilot

The [self-review](review-self.jsonl) is one AI assistant's judgment from
task text, names and description excerpts. No independent reviewer or
task execution was involved. On these 26 deliberately error-enriched
cases strict first/top-three were 13/23 hits, versus 23/25 under this
review. Thirteen rows accept multiple IDs and none rejects the original
target. For example, two guides explicitly cover comparison pages, while
a Python async guide fails a Tokio requirement. Do not extrapolate this
difference or substitute it for any gate. Full public strict results
remain 137/150 first, 147/150 top-three and 0/50 unrelated.

## Eight strict catalog losses from the previous change

A local replay compared the prior detailed score (capability weight zero)
and f39e860 on the same requests. It reproduced 811 and 812 first hits.
No catalog prompt or per-case ID list is published. The following is
diagnostic self-review. Treat the inspected requests as exposed going
forward and keep them out of training and model selection.

| Scope | New first choice | Original target position | Assessment |
|---|---|---:|---|
| Team shutdown | Task coordination | 2 | Misses the explicit shutdown procedure |
| Payment audit | MCP policy setup | 3 | Assumes the wrong tool context |
| Evaluation before implementation | General agent engineering | 2 | Also covers evaluation-first work |
| Template defaults | Template creation | 2 | Broader guide also handles defaults |
| Workflow upgrade | Database migration | 2 | Wrong technology |
| Test writing | Framework migration | 3 | Wrong operation |
| Issue through PR review | Same public name | Outside three | Publisher ambiguity |
| Test-first iteration | Alternate TDD guide | Outside three | Directly applicable alternative |

Four look materially worse and four have plausible alternatives. Returned
positions do not identify which internal stage caused each change. No
labels, runtime rules or release thresholds were adjusted from this review.
