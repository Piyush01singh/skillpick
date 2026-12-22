# Independent evaluation: reviewer guide

The stable release is blocked until people who did not build or tune Skillpick
label at least 150 tasks that have a right skill and 50 tasks that have none.
The two files in the repository, `benchmarks/golden.jsonl` and
`benchmarks/negatives.jsonl`, stay empty in Git.

The release stops if the expected skill is in the top three for less than 85% of
the labelled tasks. First-choice precision and the share of unrelated requests
that get a pick are printed and recorded, but do not stop it.

## Who can write them

Use reviewers who have not worked on routing, ranking, training data or the
catalog's evaluation prompts. Do not ask the implementation assistant, or any
model used to train the router or ranker, to write or edit records. If a model
drafts candidates, a person must rewrite and label each one, and you should
record that in the provenance note.

Reviewers may read the catalog's skill names and descriptions. They must not
read `benchmarks/`, the router source, or Skillpick's search results before
labelling. Keeping search results away from them prevents labels that simply
copy what the router already does.

## Labelling kit

For reviewers who should not need the repository or the command line:

```sh
pnpm exec tsx scripts/eval-kit.ts build reviewer-kit
```

Send each reviewer `skillpick-labelling.zip` and a different area number from 1
to 4. The page works offline and lists skills alphabetically, never ranked.
Save the returned files in one folder outside the repository, then:

```sh
pnpm exec tsx scripts/eval-kit.ts combine ../skillpick-private/answers ../skillpick-private
```

It names a file and task number for each problem, and writes `golden.jsonl` and
`negatives.jsonl` only when there are none. Continue at
[Provide the files privately](#provide-the-files-privately). The sections below
describe the format for sets made by hand.

## What to write

One JSON object per line, UTF-8.

`golden.jsonl`, at least 150 records:

```json
{"task":"<the request, in the user's own words>","id":"<owner/repo/skill>","family":"<that skill's family>"}
```

`negatives.jsonl`, at least 50 records:

```json
{"task":"<a request that no skill in the catalog should answer>"}
```

- Write tasks as a developer would type them to an assistant. Vary length,
  experience level and technology. Include some website, multi-step and
  non-English requests if your users send them.
- Pick the single skill you would want loaded. If two are equally good, choose
  another task.
- Spread positives across many skills and families, not a few popular ones.
- A negative must be unrelated to every skill, such as everyday questions. A
  request that merely forbids one skill is not a negative.
- No personal data, credentials, private code or customer names.
- Do not copy the examples shown in any Skillpick document or skill file.

To list the ids and families to label against, with a verified catalog in
`catalog/build`:

```sh
node -e 'for (const s of require("./catalog/build/catalog.json").skills) console.log([s.id, s.family, s.description].join("\t"))' > skills.tsv
```

Hidden entries, such as the security research pack, are rejected by the
validator.

## Validate

Keep your files outside the repository, for example in `../skillpick-private/`.

```sh
pnpm exec tsx scripts/validate-eval.ts --golden ../skillpick-private/golden.jsonl --negatives ../skillpick-private/negatives.jsonl --catalog catalog/build
```

It checks the record format, counts, labels against the visible catalog,
duplicates, repeats and near copies of every committed public and frozen
prompt, and the training data fingerprints. Messages name a file and line,
never the task text. Fix a rejected record by writing a new one, not by
rewording it until it passes.

The overlap checks find exact and close copies only. A paraphrase of a public
prompt can pass, so reviewers must not consult those sets.

## Provide the files privately

GitHub limits a secret to 48 KB. `--encode` writes gzip and base64 copies that
the release workflow decodes, and fails if one is still too large.

```sh
pnpm exec tsx scripts/validate-eval.ts --golden ../skillpick-private/golden.jsonl --negatives ../skillpick-private/negatives.jsonl --catalog catalog/build --encode ../skillpick-private/secrets
gh secret set GOLDEN_JSONL --env release --repo Piyush01singh/skillpick < ../skillpick-private/secrets/GOLDEN_JSONL
gh secret set NEGATIVES_JSONL --env release --repo Piyush01singh/skillpick < ../skillpick-private/secrets/NEGATIVES_JSONL
gh secret list --env release --repo Piyush01singh/skillpick
```

In PowerShell, replace the `<` redirection:

```powershell
Get-Content -Raw ..\skillpick-private\secrets\GOLDEN_JSONL | gh secret set GOLDEN_JSONL --env release --repo Piyush01singh/skillpick
Get-Content -Raw ..\skillpick-private\secrets\NEGATIVES_JSONL | gh secret set NEGATIVES_JSONL --env release --repo Piyush01singh/skillpick
```

Then delete the `secrets` directory. Keep the source files somewhere private.
Do not paste records into issues, pull requests, chat or logs.

## Run and record

To run the gate yourself, copy the two files over the empty ones in a separate
checkout, then `pnpm build` and `pnpm benchmark --budgets`. Never commit them.

Keep a private note with the authors, date, instructions given, catalog
manifest digest and any model assistance. Publish only counts and results. If a
result is used to change routing, the set is no longer independent: retire it
to development data and have a new one written.
