# Live Codex report trials

This is a separate, opt-in test of the assistant, not the deterministic
[report worker](README.md). It sends synthetic tasks and tool results
to the signed-in Codex service. It consumes account quota and may incur
costs. It is deliberately excluded from CI and normal tests.

Run from the project root after building with the matching local catalog.
Use an authenticated Codex CLI (tested with 0.172.0). A routed smoke check
starts one session. The full comparison starts 18 sessions.

~~~sh
pnpm build
pnpm exec tsx benchmarks/outcomes/live.ts --run routed 1
pnpm exec tsx benchmarks/outcomes/live.ts --run all 6
~~~

The condition can also be none or supplied. The count selects a prefix
of six fixed cases. Use identical prompts on both builds and rebuild
before measuring. Compare task index and mode together. Each line reports
exact output success, first search result, guide loads, wall time and
CLI-reported token counts. The model is the CLI default with low reasoning
effort. A provider update or different account can change results.

## Design

- Six [fixtures](fixtures.ts) span three report states and two grouping
  dimensions with a mix of direct and paraphrased requests. Replace status
  labels with opaque codes rotated across cases. Each request supplies ten
  records and desired columns. The mapping is deliberately missing in the
  no-guide control, which asks the assistant to return an empty object
  rather than guess. This tests access to project knowledge.
- A new ephemeral read-only Codex invocation runs in a separate empty
  directory per task and condition with user config ignored and shell
  tool disabled. The routed prompt mentions guide availability, without
  prescribing tool calls or a target guide. The supplied condition embeds
  the correct rule. No assistant receives expected totals.
- The read-only adapter exposes only find_skills and load_skill on the
  actual built server. It passes task text without hints and allows loading
  only previously returned fixture guides. Six tool calls maximum. The
  assistant can reformulate, choose alternatives or skip the tools. This
  setup does not measure spontaneous discovery on an unconfigured host.
- Score the final JSON totals, not the assistant's description of success.
  Missing, extra or wrong totals fail. Failed CLI turns stop the run.
  Search and load counts come from local tool events, not model assertions.
  Wall time includes process startup. Input counts include context across
  model turns and may include cached tokens. They are not billing totals.

## Baseline at e6329ad

| Condition | Correct / 6 | Searches | Loads | Total seconds | Input / output tokens |
|---|---:|---:|---:|---:|---:|
| No guide | 0 | 0 | 0 | 40.6 | 94,050 / 30 |
| Skillpick | 6 | 8 | 7 | 112.0 | 420,615 / 1,121 |
| Rule supplied | 6 | 0 | 0 | 40.1 | 94,146 / 74 |

The target came first on 2/6 initial searches and was loaded on all six.
The baseline recorded JSON parseability and exact output. Empty-object
abstentions were not separately counted until the grader was extended.
These are single runs on a small synthetic project. Results do not
estimate general coding performance. A preliminary Claude Code probe
returned an unparseable answer and another timed out, so Claude has no
scored comparison. The earlier deterministic two-host results remain
separate.

## Local ranking rerun

The same six routed requests on the new build yielded six correct reports
and six target loads. First hits on the initial search rose from 2 to 4.
In order by task index, baseline first hits were 0 and 4. Rerun hits were
0, 1, 2 and 4. Searches rose from 8 to 9, loads fell from 7 to 6, total
time was 117.1 seconds, and input/output tokens were 436,624/1,104.
The no-guide and supplied-rule controls do not use the router and were
run on the baseline only.

The chosen queries can change between live turns. These six paired
observations do not isolate the ranking effect, show a speedup or
demonstrate higher live task completion. For comparisons on identical
queries see the [local ranking evaluation](../LOCAL_CHOICE.md).
