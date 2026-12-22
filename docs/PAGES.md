# The public website

The production origin is https://skillpick-site.vercel.app/. It is defined once, in `scripts/site-config.ts`; `test/site-pages.test.ts` rejects any other canonical origin. The old https://piyush01singh.github.io/skillpick/ address is not published.

## How it is deployed

The repository is connected to the Vercel project `skillpick-site` through Vercel's Git integration, with `site/` as the root directory. There is no build step and no GitHub workflow: pushing to `main` publishes the committed files. Vercel reports each deployment as a `Vercel` commit status.

`site/vercel.json` sets trailing slashes, a same-origin Content Security Policy and `X-Robots-Tag: noindex` for every host except the production one, so preview deployments are not indexed.

## Preview locally

```sh
python -m http.server 8000 --bind 127.0.0.1 --directory site
```

Open http://127.0.0.1:8000/. Opening `index.html` as a file blocks the requests for the search index and examples. A plain server does not apply `vercel.json` headers.

## Generated files

Everything under `site/skills`, `site/collections`, `site/workflows`, `site/agents`, `site/compare` and `site/licenses`, plus `404.html`, `sitemap.xml`, `robots.txt` and `llms.txt`, is generated. Do not edit it by hand. Edit `scripts/site-content.ts` or `scripts/site-pages.ts`, then run:

```sh
pnpm site:build
```

The command needs no catalog, and the tests fail when committed pages differ from its output. `site/index.html` is written by hand.

The Vercel Skills page reads its figures from `docs/comparison/summary.json`. After a new run of `scripts/compare.mjs`, run `pnpm compare:summary` and then `pnpm site:build`; see [Run it again](COMPARISON.md#run-it-again). The wording and the documented facts about Vercel Skills are in `scripts/comparison.ts`.

## Collections

`scripts/site-pages.ts` reads `collections/<name>.json` for `saas`, `frontend`, `production-readiness`, `mobile` and `code-quality`:

```json
{
  "name": "saas",
  "title": "SaaS collection",
  "description": "One or two sentences.",
  "skills": [{ "id": "owner/repository/skill", "reason": "Why it is included." }]
}
```

`name` must match the file name. Optional `compatibility`, and per skill `name`, `license`, `url` (GitHub only), `tier` and `has_scripts`, are shown when present. A page whose manifest is absent shows the draft selection in `scripts/site-content.ts` and says that it is not published. Run `pnpm site:build` after changing a manifest.

## Browser search

`site/search-index.json` holds names, descriptions and provenance of catalog skills under MIT, Apache-2.0 or CC BY 4.0. Link-only, disabled and unclear licenses are excluded, as are guide bodies. Refresh it from a verified catalog, then regenerate the pages:

```sh
pnpm exec tsx scripts/site-index.ts path/to/catalog/build
pnpm site:build
```

The search in `site/search.js` is keyword ranking only. It is not the CLI's hybrid ranking and its results are not evidence of routing quality. What a visitor types stays in the page: no request, storage, analytics or address change depends on it.

`site/sw.js` answers from its cache only when the network fails. Change its cache name if the list of core files changes.

## At publication

After npm `latest` serves 1.0.0, set `PUBLISHED_VERSION` in `scripts/site-config.ts`, run `pnpm compare:summary` and `pnpm site:build`, and update the hand-written version label, download size note and command examples in `site/index.html`. Confirm each advertised command against the published package first. Refresh `site/examples.json` by running each query with `skillpick --json search`.

## Check production

For every URL in `sitemap.xml`, confirm status 200, the content type, the canonical URL and the page body, and confirm a missing path returns 404. Check `social.png`. Indexing is separate from crawlability: submit the sitemap in a search console that has verified ownership, and read indexing status there.

## Roll back

Promote the previous deployment in the Vercel dashboard, or revert the change on `main`.

## Optional GitHub Pages copy

`docs/pages.yml.example` publishes the same directory to GitHub Pages. It is not enabled. Its pages keep their canonical URLs on the Vercel origin, so it acts as a mirror rather than a second indexed site.
