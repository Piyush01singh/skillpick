# Running report tasks through Skillpick

Can a client produce a correct report after calling Skillpick? This small
offline experiment tests that question separately from guide identity.

From the project root with the [matching catalog](../FIRST_CHOICE.md),
Node 22 and pnpm 10, run

~~~sh
pnpm build
pnpm exec vitest run test/outcomes.test.ts
pnpm exec tsx benchmarks/outcomes/run.ts
~~~

## Observed results at 9d18a12

Codex and Claude Code configurations returned the same results. Each ran
in a separate built MCP process with its own temporary home and project,
using the same hybrid catalog and test prompts. These are **30 distinct
requests across 10 reports**, repeated for two configurations. No live
assistant, external model, paid API or user skill directory is involved.

| Client strategy | Verified reports / 30 | Searches | Guide loads | Approximate response tokens |
|---|---:|---:|---:|---:|
| Unfiltered calculation without a guide | 6 | 0 | 0 | 0 |
| Use first result if it is a project report | 17 | 30 | 22 | 6,556 |
| Check that first result against requested columns | 18 | 30 | 22 | 6,556 |
| Check returned project guides in order until columns match | 20 | 30 | 26 | 6,870 |
| Supply the intended guide directly | 30 | 0 | 30 | 2,361 |

The shortlist strategy gained three completions and lost none relative
to first result, for four extra loads. One gain came from rejecting a
mismatched first result even without inspecting alternatives. The router
itself picked the intended guide first 15 times and somewhere in the top
three 19 times. The generic fallback can solve some tasks without a hit.
No fixture guide appeared on the 12 control prompts, including unrelated
work that public guides may legitimately serve.

Counts charge each strategy separately for positive tasks using shared
search replies. Tokens estimate returned JSON text with gpt-tokenizer.
They exclude request text, tool definitions and protocol framing. Temporary
paths and platform details can affect counts. Printed elapsed time is for
the whole shared experiment including controls, not one strategy.

## What actually runs

1. Scan ten generated project SKILL.md files into an isolated registry.
   Each describes a report and contains a declarative JSON rule. Search
   through find_skills with the task text alone. Load only guide IDs in
   the synthetic project using load_skill. Never execute skill code.
2. The [worker](worker.ts) accepts only listed dimensions, measures and
   filters. The client knows the requested output columns independently
   of the search. It cannot see expected totals, a reference ID or the
   correct status filter during selection. If no usable guide is found,
   it groups all records using the requested columns. The first-result
   client uses the first project result only if ranked first overall.
3. Compute totals from the loaded rule. Compare the resulting keys and
   values against [handwritten outputs](fixtures.ts) for eight order
   events, a ten-event variant, reversed rows and a doubled batch.
   All four must pass. The ten-event variant separates filters with
   identical counts in the smaller dataset. Tests enumerate all 24
   possible rules per task and require exactly the intended one to pass.
4. Supplied-guide failures stop the run. Other strategy results are
   measurements, with no change to existing gates.

## Limits

A deterministic client with known output headers and a tiny report language
is a deliberately constrained test. Matching headers cannot distinguish
two reports that filter different order states. The three phrasings per
report and four data variants are correlated. These synthetic examples
were authored alongside the verifier, so the observed gain supports a
client experiment only. A broader study should freeze new projects and
include real assistant calls, guide loading decisions and sandboxed artifact
checks before drawing conclusions about live coding agents.
