# Terminal demo

This is real output, recorded on 22 December 2026 on Windows 11 with Node
22.16.0 in a throwaway home folder. It uses a locally packed 1.0.0, which was
not yet published, and a local build of the catalog copied into that folder.
Nothing was downloaded, so where `try` says "signed ... catalog from GitHub,
already cached", read "local, unsigned build".

The temporary folder is written as `<tmp>`, and lines marked `...` were cut.

## In words

1. `try` answers a testing task with one skill, `e2e-testing-patterns`, and
   changes no settings.
2. A task with two goals returns Stripe and Vercel deployment guides.
3. `scan` records one private skill, and a search about refunds then ranks it
   first. The other two results are weak matches: review before loading.
4. `recommend` reads `package.json` and suggests Next.js and Stripe guides.
5. `setup` connects Claude Code and Codex, and Claude Code itself reports the
   server as connected.
6. `uninstall` removes the connection, and Claude Code lists no servers.

No assistant chat took place and nothing was deployed.

## Transcript

```text
$ skillpick --version
1.0.0

$ skillpick try "Test a login form with Playwright"
Task: "Test a login form with Playwright"

1 skill

1. e2e-testing-patterns
   Write end-to-end browser tests
   wshobson/agents/e2e-testing-patterns
   Warning: review before running scripts

Local search · hybrid

Source: signed Skillpick 1.0.0 catalog from GitHub, 1200 skills (already cached, no download)
Mode: hybrid (keyword search and local models)
Cached: <tmp>\home\.skillpick (153.9 MiB)
Remove: npx -y @piyush01singh/skillpick@latest uninstall
No assistant settings were changed.

Keep it:
  npm install -g @piyush01singh/skillpick@latest
  skillpick setup

$ skillpick search --human "Add Stripe payments and deploy to Vercel"
3 skills

1. stripe-integration
   Matches stripe, payments
   wshobson/agents/stripe-integration

2. deploy-to-vercel
   Matches deploy, vercel
   vercel-labs/agent-skills/deploy-to-vercel
   Link only. Opening may require network access.
   Warning: review before running scripts

3. stripe-integration-expert
   Matches stripe
   alirezarezvani/claude-skills/stripe-integration-expert

Local search · hybrid

$ skillpick scan
{
  "project": "<tmp>\\proj",
  "skills": [
    {
      "id": "local/project/refund-runbook",
      "name": "refund-runbook",
      "dir": "<tmp>\\proj\\.claude\\skills\\refund-runbook",
      "license": "unknown",
      "hasScripts": false
    }
  ],
  "skipped": [],
  "conflicts": [],
  "changes": {
    "added": [
      "local/project/refund-runbook"
    ],
    "changed": [],
    "removed": []
  },
  "stored": "this machine only"
}

$ skillpick search --human "Issue a customer refund and record it in the ledger"
3 skills

1. refund-runbook
   Private skill matches issue, customer, refund, record
   local/project/refund-runbook

2. module-regression
   Matches ledger
   affaan-m/ECC/module-regression

3. customer-inquiry-intake
   Matches customer
   anthropics/claude-plugins-official/customer-inquiry-intake

Local search · hybrid

$ skillpick recommend
{
  "project": "<tmp>\\proj",
  "signals": [
    "next",
    "stripe"
  ],
  "recommendations": [
    {
      "signal": "next",
      "id": "wshobson/agents/nextjs-app-router-patterns",
      "name": "nextjs-app-router-patterns",
      "why": "Matches next, js, app, router",
      "confidence": 0.977
    },
    {
      "signal": "stripe",
      "id": "wshobson/agents/stripe-integration",
      "name": "stripe-integration",
      "why": "Matches stripe, payments, subscriptions",
      "confidence": 0.959
    }
  ],
  "collections": [
    "frontend",
    "saas"
  ]
}

$ skillpick setup --yes --agent claude-code codex
{
  "skills": 1200,
  "models": true,
  "detected": [
    "claude-code"
  ],
  "agents": [
    "claude-code",
    "codex"
  ],
  "connection": {
    "changed": [
      ... (16 skill files)
      "<tmp>\\home\\.claude.json",
      ... (16 skill files)
      "<tmp>\\home\\.codex\\config.toml"
    ],
    "hints": [
      "Restart claude-code to reload skills and MCP.",
      "Restart codex to reload skills and MCP."
    ]
  },
  ... (example search and next steps, repeated below)
}
Example search complete (hybrid).
Next steps:
  Restart claude-code, codex to load Skillpick.
  Disconnect: skillpick uninstall --agent claude-code codex --keep-data
  Search: skillpick search --human "Add Stripe payments"
  Check: skillpick doctor
  Refresh: skillpick update (skillpick rollback restores the previous catalog)

$ claude mcp list
Checking MCP server health…

skillpick: C:\Program Files\nodejs\node.exe <tmp>\prefix\node_modules\@piyush01singh\skillpick\dist\server.js claude-code - ✔ Connected

$ skillpick doctor
{
  "node": "C:\\Program Files\\nodejs\\node.exe",
  "server": "<tmp>\\prefix\\node_modules\\@piyush01singh\\skillpick\\dist\\server.js",
  "agents": [
    "claude-code",
    "codex"
  ],
  "skills": 1200,
  "models": true,
  "engine": "hybrid"
}

$ skillpick uninstall --agent claude-code codex --keep-data
{
  "changed": [
      ... (16 skill files)
    "<tmp>\\home\\.claude.json",
      ... (16 skill files)
    "<tmp>\\home\\.codex\\config.toml"
  ],
  "hints": [
    "Restart claude-code to reload skills and MCP.",
    "Restart codex to reload skills and MCP."
  ]
}

$ claude mcp list
No MCP servers configured. Use `claude mcp add` to add a server.
```

The project used here holds one skill,
`.claude/skills/refund-runbook/SKILL.md`, described as "Issue a customer refund
with our internal billing tool and record the ledger entry.", and a
`package.json` that depends on `next` and `stripe`.
