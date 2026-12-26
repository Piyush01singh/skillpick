# Launch drafts

Nothing here has been posted. Confirm current community rules and use one
relevant draft at a time. The first draft works with 1.1.1. Hold the rest
until the [release rehearsal](README.md#verify-before-sharing) passes.

## Available today · short post

> Which guide would you give an agent testing a login form? Try a Playwright
> search in Skillpick's browser playground, then compare it with your own
> task. The CLI also searches your scanned private guides locally.
> https://skillpick-site.vercel.app/#own-task

## After release · Show HN

**Show HN: Skillpick finds agent skills from your project's dependencies**

> I built Skillpick to answer a question I have when joining a codebase.
> Which instructions should I give my coding assistant for this project?
>
> From a repository with a package.json or requirements.txt, try
> `npx -y @piyush01singh/skillpick@latest recommend --human --download`
>
> It checks recognized dependencies locally and shows which one led to
> each recommendation. On a small Python example with pytest and FastAPI
> it suggested separate guides for tests and API design. You can inspect
> the source IDs and warnings before you decide what to load.
>
> The first run needs Node 20+ and may download the npm package and a
> signed light catalog. The preview leaves assistant settings unchanged.
> Searching runs locally. Opening some guides can contact GitHub.
>
> A dependency is a weak signal of intent. A project can use React without
> needing a state management guide. Which recommendations would you keep
> or remove? Please use fictional examples and omit private paths.
>
> https://github.com/Piyush01singh/skillpick

## After release · Python community

**Can a requirements file help a new teammate choose agent guides?**

> I maintain Skillpick. I tried a two-line requirements.txt with
> fastapi and pytest. The local preview found fastapi-patterns and
> python-testing-patterns and showed which package led to each.
>
> Try `npx -y @piyush01singh/skillpick@latest recommend --human --download`
> from a project root. It needs Node 20+ and downloads a signed catalog
> on first use if needed. It doesn't install Python packages or run the
> application. Detection is limited to selected dependencies and skips
> nested requirement files. What would you want it to recognize next?
>
> https://github.com/Piyush01singh/skillpick

## After release · short video caption

> New repo, unfamiliar stack? Skillpick reads supported dependencies locally
> and suggests agent guides you can review. Here's a 30-second tour with
> FastAPI and pytest. Try it on a small project and tell me what it missed.
> https://github.com/Piyush01singh/skillpick
