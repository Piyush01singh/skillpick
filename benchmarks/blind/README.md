# Two blinded AI reviews at 9d18a12

Two separately initialized AI sub-agents from the same model family
reviewed all 200 public requests. Each had its own task and option order,
no previous discussion, and instructions to read only its packet. They
were kept separate by instructions, not OS access controls. Neither
reviewer was human. Shared biases and prior model exposure remain possible.

| Positive metric | First | Top three | Multiple accepted | Original label accepted |
|---|---:|---:|---:|---:|
| Strict baseline | 137 | 147 | 0 | 150 |
| Reviewer A | 146 | 149 | 47 | 149 |
| Reviewer B | 146 | 149 | 53 | 149 |
| Accepted by both | 146 | 149 | 46 | 149 |

The preferred ID agreed on 148/150 positives and the complete accepted
set on 140/150. The last row intersects each pair of sets. It does not
add the original target automatically. Both reviewers accepted ten
previously missed first picks and rejected one strict hit. This changes
the scoring rule only. It is **not an accuracy gain**. The router still
answered 0/50 unrelated prompts. Both reviewers saw a plausible guide
for the same one of those 50.

## Disagreements and manual checks

All positions refer to one-based lines of [routing.jsonl](../routing.jsonl).
For narrow judgments retain only options both accepted. Where preferences
differ, keep both opinions and no preferred consensus. Do not rewrite any
benchmark labels.

- Lines 2, 18, 25, 38, 51, 85, 90, 105, 106 and 121 differ on how broadly
  adjacent guides apply. Preferences agree on all ten. Lines 70 and 142
  agree on eligible guides but differ on the best choice.
- Line 92 names JUnit. Both chose the guide advertising JUnit over the
  Kotlin guide. The latter's local body describes a JUnit-like Kotest
  style. A human should check actual Kotlin/JUnit compatibility before
  relabeling either way.
- Line 167 is a one-word translation. The suggested guide supports quick
  translation of short texts. Relevance alone cannot establish whether
  invoking a skill for a trivial request is useful.

## Protocol and replay

Run from the repository root. Scoring the fixed ballots needs no models.
Packet regeneration requires the original catalog. Verification also
requires a built runtime and compares every live pick with the baseline.

~~~sh
pnpm exec tsx benchmarks/blind/run.ts score
pnpm exec tsx benchmarks/blind/run.ts packet
pnpm exec tsx benchmarks/blind/run.ts verify
pnpm exec tsx benchmarks/blind/run.ts score reviewer-A.tsv reviewer-B.tsv
~~~

Each snapshot line corresponds to one source row. Choices are sorted
IDs and picks are zero-based offsets in returned order. The pool included
the original target when present, every returned ID, and enough remaining
guides to reach four. Distractors were ranked by distinct informative
query-token overlap with name and description, breaking ties by SHA-256
of the review-1/ prefix, task and ID. Both packets hide ranks, publishers,
strict labels and negative status. Order derives from the same prefix,
reviewer letter, task and optionally candidate ID. Fingerprints bind the
source, snapshot, generated packets and original ballots. Some descriptions
are similar or identical. This limited pool favors observed results and
does not evaluate every guide.

For fresh reviews distribute only the respective A.jsonl or B.jsonl in
catalog/.work/blind. Each row contains a number, request and four name
and description pairs. Reviewers should accept direct support for the
requested action and constraints without assuming a platform, reject
topic-only matches, and prefer the most specific complete fit. Return
four tab-separated columns without a header. Use row number, preferred
digit, concatenated accepted digits and a short justification. Options
are 1 through 4. Use 0 in both decision columns for none. Keep packets
and letters paired. Do not give reviewers this report or the answer key.
