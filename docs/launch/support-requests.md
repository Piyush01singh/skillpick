# Support requests (drafts, not sent)

The owner sends these. Re-check each observation first; the dates matter.

## skills.sh listing

Directory pages and CLI discovery checked again on 27 December 2026:

- `https://skills.sh/piyush01singh/skillpick/skillpick-router` renders a 404
  page saying the skill "isn't available in this repository".
- `https://skills.sh/piyush01singh/skillpick` returns 404.
- `npx skills add Piyush01singh/skillpick --list` finds
  `skillpick-router`. The earlier 22 December check also tested a
  targeted install with skills 1.12.1.

The [skills.sh FAQ](https://skills.sh/docs/faq) says listing follows anonymous
install telemetry. Our test installs ran with `DISABLE_TELEMETRY=1`, so they
are not expected to count. Send this only if the page is still missing after
real users have installed the skill with telemetry on. Do not run installs to
create a listing.

Contact: https://skills.sh/contact

> Subject: Skill page missing for Piyush01singh/skillpick
>
> The public repository https://github.com/Piyush01singh/skillpick (MIT)
> contains one skill, `skillpick-router`, at `router-skill/SKILL.md`. The
> Skills CLI discovers and installs it, but
> https://skills.sh/piyush01singh/skillpick/skillpick-router shows "isn't
> available in this repository" and the repository page returns 404. Could you
> tell us whether the repository is indexed, and whether anything in its layout
> or metadata prevents listing? We are not asking for any change to install
> counts or ranking.

## Glama deployable release

Listing checked again on 27 December 2026:
`https://glama.ai/mcp/servers/Piyush01singh/skillpick` renders "This server does
not currently have a deployable release on Glama". Recheck the schema
after a successful Glama build and release.

First try the owner steps in [DISTRIBUTION](../DISTRIBUTION.md#glama). Send
this only if the build still fails or no release can be created, with the build
log attached.

Contact: https://glama.ai (support or Discord, from the signed-in account)

> Subject: Cannot create a deployable release for Piyush01singh/skillpick
>
> The server is a local stdio MCP server built by the Dockerfile at the
> repository root. On first start it needs outbound HTTPS to github.com (signed
> catalog) and huggingface.co (search models) and a writable /home/node. The
> listing shows no deployable release. The attached log shows the failing step:
> [attach]. Do your build and inspection sandboxes allow these downloads, and is
> there a startup time limit we should meet?
