# First choice among installed guides

## What changed since e6329ad

When two or three local candidates qualify, order them by the original
score plus 0.05 per distinct informative term shared with the name or
description. Use the same normalization as catalog evidence, excluding
negated words from the query. This helps when a general guide is close
in meaning but misses several of the requested details.

Only the local shortlist changes order. The original confidence decides
whether each local result may lead public results. Display order can
therefore differ from descending confidence. Explicit name matches
scoring at least 0.97, shortlisted pins, forced choices, keyword-only
local ranking without word vectors and single hits retain their order.
No new cross-encoder calls, skill data or model files are needed.

## Evidence

The [SkillRet test split](https://huggingface.co/datasets/ThakiCloud/SKILLRET/tree/6583d7d2ed07644d0fb8938ed8178f3a7dc42a12/data)
provides external, model-written requests and guide metadata. We simulate
project libraries of 30 skills, not a global directory or real installation.
Each result is scored by exact source ID. This is a new comparison within
Skillpick. It is not a reproduction of the SkillRet leaderboard.

| Evaluation | First before → after | Top three before → after | Answered before → after |
|---|---:|---:|---:|
| Development, 1,241 full local requests | 999 → 1,028 | 1,074 → 1,074 | 1,139 → 1,139 |
| Evaluation, 844 full local requests | 649 → 669 | 717 → 717 | 764 → 764 |
| Same evaluation, public catalog included | 620 → 639 | 714 → 714 | 841 → 841 |
| Same evaluation, first seven words | 221 → 222 | 233 → 233 | 312 → 312 |

With public results included, first-choice accuracy rose from 73.46%
to 75.71% (22 wins, 3 losses). The paired 95% interval for the gain
was +1.09 to +3.41 percentage points. Every request in this comparison
targets an installed guide. It does not measure demand for public guides.

The full local gain was 2.37 percentage points (29 wins, 9 losses).
A paired 2,000-draw percentile bootstrap resampling the 731 target guides
gave a 95% interval of +0.93 to +3.92 points. Repositories may have
correlated guides. Shortened prompts gained one first hit (3 wins, 2
losses, interval −0.49 to +0.71 points). Cutting a prompt may remove its
goal. The first 300 library draws offered local results for 4/300 everyday
controls on both builds. This control isolates local suggestions.

Three local-only passes on each build (before, after, after, before,
before, after) timed rankLocal on the 844 full requests. The median
of run medians rose from 3.04 to 3.27 ms and the median of run p95s
from 7.02 to 7.80 ms. Individual p95s ranged from 6.04 to 7.15 ms
before and 5.97 to 12.13 ms after. These noisy wall times include
embedding but exclude public retrieval, MCP and assistant time. Budget
for possible extra local latency when guides compete.

On the [synthetic MCP tasks](outcomes/README.md), strict project-guide
first hits rose from 15 to 17 of 30 with 19 in the top three on both
builds. The first-result client completed 17 → 19, checking just that
result completed 18 → 20, and checking the shortlist completed 20 → 21.
The supplied guide still solved all 30. Both host configurations agreed,
and none of 12 controls surfaced a fixture guide. The [live trials](outcomes/LIVE.md)
measure assistant behavior separately.

## Split and limitations

The first 32 bits of SHA-256 over skillpick-local-v1/ followed by the
lowercase repo select development for odd values and evaluation for even.
Exclude skills without usable names or descriptions, names already in the
public catalog, multi-target queries and normalized evaluation queries
seen on the development side. Check the existing training fingerprints.
Only names and the first 1,024 description characters are used for local
ranking. No guide code is installed or run. Each target gets 29 distinct
other names by seeded sampling, preferring the same major category for
the first 100 draws. The whole library belongs to its split.

On development only, we compared query coverage, length-normalized
overlap, name overlap, raw term counts and combinations. Raw counts at
0.05 per term improved full requests without a large weight per match.
The selection used local ranking only. The held-out repositories, live
runs and synthetic outcome checks were not used to select weights.
The existing word model has its own training history. Shared authors,
forks and related text can cross repository boundaries. No public-only
ranking improvement is claimed.

## Reproduce

Use Node 22, pnpm 10, the [matching catalog](FIRST_CHOICE.md) and the
same built assets on both sides. From the project root in PowerShell,
place the two downloads and the trusted baseline snapshot under ignored
catalog/.work. The evaluator checks the dataset byte digests and query
fingerprint. The --save flag replaces the aggregate per-query grades
in the local comparison file. Run it only for the baseline.

~~~powershell
pnpm build
New-Item -ItemType Directory -Force catalog/.work/skillret, catalog/.work/local-baseline/benchmarks
$src = 'https://huggingface.co/datasets/ThakiCloud/SKILLRET/resolve/6583d7d2ed07644d0fb8938ed8178f3a7dc42a12/data'
foreach ($part in 'queries','skills') {
  curl.exe -fsSL "$src/$part/test.jsonl" -o "catalog/.work/skillret/$part.jsonl"
}
git archive -o catalog/.work/local-baseline.tar e6329ad packages/core/src packages/core/package.json
tar -xf catalog/.work/local-baseline.tar -C catalog/.work/local-baseline
Copy-Item benchmarks/independence.ts,benchmarks/local-choice.ts catalog/.work/local-baseline/benchmarks
pnpm exec tsx catalog/.work/local-baseline/benchmarks/local-choice.ts eval --mixed --save
pnpm exec tsx benchmarks/local-choice.ts eval --mixed
~~~

Omit --mixed from both commands for a fast local-only run. Substitute
dev for eval on both sides for the development check. The merged check
also searches the public catalog for every full prompt and applies the
production withLocal function to that reply. It can take several minutes.
