# Distribution

## Container image

The root `Dockerfile` builds the server from the source tree, packs it the way
npm would and adds only the locked runtime dependencies. It does not install a
published Skillpick package. No catalog, models or secrets are in the image.

```sh
git checkout v1.0.0
docker build -t skillpick .
docker run --rm -i -v skillpick-state:/home/node/.skillpick skillpick
```

Use the last command as an MCP client's stdio process, with stdin open and no
TTY. The build reads the commit from `.git` so the container accepts that
release's signed catalog. Without Git metadata pass
`--build-arg SKILLPICK_REVISION=<tag commit>`. An image built from any other
commit can serve an existing volume but refuses to download a release catalog.

At start the container checks that `/home/node/.skillpick` is writable, then:

| Cache | Behaviour |
| --- | --- |
| Empty | Downloads and verifies the signed catalog before serving. Exits with status 1 if it cannot. |
| Same version | Serves at once, without network. |
| Other version | Tries to update. Serves the installed catalog if that fails. |

Set `SKILLPICK_STARTUP_TIMEOUT` (seconds, default 300) and
`SKILLPICK_UPDATE_ATTEMPTS` (default 3) to change the limits. The first start
needs outbound HTTPS to github.com, its release asset host and, when the
catalog has no models, huggingface.co. Allow about 1 GiB of memory. stdout
carries JSON-RPC only; diagnostics go to stderr. Never mount your own
`~/.skillpick` into a container.

To check an image with a real client:

```sh
node scripts/mcp-smoke.mjs --timeout 300000 -- docker run --rm -i -v skillpick-state:/home/node/.skillpick skillpick
```

CI builds the image on every change and drives it offline against a pinned
published catalog. The release workflow repeats this from the tag with an empty
volume.

## Glama

As of 27 December 2026 the [listing](https://glama.ai/mcp/servers/Piyush01singh/skillpick)
shows no deployable release, so Glama reports no tools. Listing text is not
evidence of a working deployment. Owner steps, after the release is public:

1. Sign in to Glama with the GitHub account that owns the repository and claim
   the server.
2. Under Admin, sync the repository and configure the build from the release
   tag's commit. Glama's Dockerfile settings may differ from the root file; keep
   the same source build and start command (`node /app/entrypoint.mjs`).
3. For constrained first starts, set `SKILLPICK_LIGHT_BOOTSTRAP=1` on a
   release containing this option. This runs `update --light` on a missing
   or stale catalog, retaining signature verification and skipping model
   downloads. A matching cache is always reused. To switch back to full
   search, unset the flag and run `node /app/dist/cli.js update` against
   the same volume. Test locally with a fresh container before following
   [Glama's release steps](https://glama.ai/blog/2026-03-15-how-to-make-a-release).

   ```sh
   node scripts/mcp-smoke.mjs --timeout 300000 -- docker run --rm -i -e SKILLPICK_LIGHT_BOOTSTRAP=1 skillpick
   ```

   Run a free build only. Read the build log. Confirm the sandbox allows the
   first-start downloads, storage and startup time.
4. Create the release, then check the
   [schema](https://glama.ai/mcp/servers/Piyush01singh/skillpick/schema) lists
   find_skills, load_skill, read_skill_file, suggest_tools and skill_feedback.
5. Check the quality grade before following up on
   [the existing submission](https://github.com/punkpeye/awesome-mcp-servers/pull/23533).

If Glama cannot run it, record the constraint from the log and use the
[support draft](launch/support-requests.md). Local installation is unaffected.

## Skills CLI

`router-skill/SKILL.md` and the plugin copy must match (test/plugin.test.ts).
The router needs the MCP server
and prints setup steps when the tools are missing.

```sh
npx skills add Piyush01singh/skillpick --list
npx skills add Piyush01singh/skillpick --skill skillpick-router
npx skills update
npx skills remove skillpick-router
```

Set `DISABLE_TELEMETRY=1` for tests. Skills installed from a local path are not
updated by `skills update`; add them again. `skillpick setup` installs the
router itself and refuses to overwrite one installed globally by the Skills
CLI, so remove that copy first with `npx skills remove -g skillpick-router`.

The [directory](https://skills.sh/docs/faq) ranks and lists from install
telemetry. A successful `--list` or install does not mean a public listing
exists: open the skill page and read it, since an error page can return a
success status. Never repeat installs to influence ranking.

## Website discovery

Edit the twenty walkthroughs in `scripts/guides.ts`. Run `pnpm site:build` to regenerate static pages, the sitemap and both text references. Keep the homepage version, the software metadata and `scripts/site-config.ts` aligned after a release. Keep historical examples labeled with their original version.

After deployment, submit changed canonical paths with `node scripts/indexnow.mjs / /guides/ /guides/first-search/`. This checks the deployed sitemap and public verification file before sending. IndexNow acceptance confirms receipt only. Reserve `--all` for a site-wide change. Search Console and Bing Webmaster Tools accept the sitemap at https://skillpick-site.vercel.app/sitemap.xml after site verification.

## Measuring reach

Run `node scripts/reach.mjs` with Node 20+ and the repository owner's authenticated GitHub CLI. Open `.cache/skillpick-reach/index.html`. The report updates today's local snapshot and retains up to 365 snapshots. It reads GitHub traffic and public npm totals. Keep the report private. Counts can include automation.

Review the voluntary experience reports for setup problems and repeat use. A person reporting a successful load is evidence of that use only. Do not extrapolate a retention rate from downloads or public feedback.
