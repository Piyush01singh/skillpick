# Launch drafts (not posted)

Nothing here has been posted. The owner reviews and posts, and only after:

- 1.0.0 is on npm and `npx -y @piyush01singh/skillpick@latest try "..."` works
  from a clean machine.
- The README status note is removed.
- The numbers are re-checked against [the comparison](../COMPARISON.md), and
  re-measured if the routing or catalog changed since.

Post once per community, follow its self-promotion rules, and do not ask for
votes.

## Show HN

**Title:** Show HN: Skillpick – local search that picks agent skills for a task

> I kept installing agent skills and then forgetting which one applied. Skillpick
> takes a task description and returns up to three skills from a catalog of
> 1,200 plus your own, searched on your machine. It works as a CLI or an MCP
> server.
>
> Try it: `npx -y @piyush01singh/skillpick@latest try "Test a login form with Playwright"`
>
> It is not a replacement for `npx skills`, which installs from any repository,
> supports far more assistants and is a much smaller download. In my small,
> self-written test, Skillpick did better at a task typed as one sentence and at
> finding private skills by what they do. It did worse when a person split the
> task into short keyword searches. Method and raw numbers are in the repository.
>
> Weak spots: multi-goal tasks still miss goals, and assistants other than
> Claude Code and Codex have not been checked inside the app.
>
> https://github.com/Piyush01singh/skillpick

## r/ClaudeAI

**Title:** A local MCP server that picks which skill to load for a task

> Skillpick is an MCP server (and CLI) I built. Claude Code describes the task,
> gets up to three matching skills with reasons, and loads one only if you agree.
> Search runs locally, telemetry is off unless you opt in, and your own skills
> can be included with `skillpick scan`.
>
> Setup: `npm install -g @piyush01singh/skillpick@latest`, then
> `skillpick setup --yes --agent claude-code`.
>
> It downloads about 8 MB from npm plus a 16 MB catalog, or about 80 MB
> in all with semantic search, so it is larger than a plain installer. I would
> like to hear which tasks return the wrong skill.

## Short post (X, Mastodon, Bluesky)

> Skillpick 1.0.0: describe a coding task, get up to three agent skills that fit,
> searched on your own machine. CLI and MCP, MIT.
> https://github.com/Piyush01singh/skillpick

## Claims not to make

- Faster, smaller or token-saving than other tools: not measured, or measured
  and false.
- Better relevance in general: the test is small and written by the author.
- Verified in Cursor, Copilot, Gemini CLI, OpenCode or Antigravity.
