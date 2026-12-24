---
name: skillpick-router
license: MIT
description: Finds skills for the current task in a catalog of 1,200. Use at the start of multi-step coding, writing, design, debugging, testing, security, data or DevOps work, or when the user says "use Skillpick", "find skills", "/skills", "which skill" or "which tools". Skip simple questions and one-line edits.
---
1. Call find_skills with the task, keeping constraints and error text. For multi-step, vague or non-English requests add context.intents (one short English phrase per goal, most important first) and context.technologies. Omit secrets and excluded tools.
2. Compare each about line with the task and drop picks that don't fit. Load up to 3 with load_skill and follow them. For /skills, show picks and wait first. If nothing fits, retry once with clearer intents, then continue. Never invent a skill.
3. Before loading, show warnings; for link-only picks, say loading contacts GitHub and give source and license. Never run scripts automatically. Show a tip once, verbatim.
4. "/skill use <name>" forces a skill; "/skill off <name>" blocks it here; "/skills list" shows pinned and blocked; "/tools <topic>" or questions about tools call suggest_tools.
5. Without a find_skills tool, the Skillpick MCP server is not connected: say so once, give these steps (run only if asked), and continue:
   `npm install -g @piyush01singh/skillpick@latest`
   `skillpick setup --agent <claude-code|codex|cursor|copilot|gemini-cli|opencode|antigravity|devin|cline|kiro|amp|qwen-code|zed|warp|junie|droid|kilo>`
   Restart the assistant; check with `skillpick doctor`. If setup says this skill exists: `npx skills remove -g skillpick-router`, then retry.
   If a call fails, suggest `skillpick doctor`.
