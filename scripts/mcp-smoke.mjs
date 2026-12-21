// Drive a Skillpick MCP server with the official client over stdio, restart it
// and check the same calls again.
//
//   node scripts/mcp-smoke.mjs --catalog <dir>   built dist/, temporary HOME
//   node scripts/mcp-smoke.mjs -- docker run --rm -i image
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const args = process.argv.slice(2);
const dash = args.indexOf("--");
const option = (name) => {
  const i = args.indexOf("--" + name);
  return i < 0 || (dash >= 0 && i > dash) ? undefined : args[i + 1];
};
const catalog = option("catalog");
const server = resolve(option("server") ?? "dist/server.js");
const timeout = Number(option("timeout") ?? 120000);
const command =
  dash >= 0 ? args.slice(dash + 1) : [process.execPath, server, "claude-code"];
if (dash < 0 && !catalog) throw Error("Pass --catalog <dir> or -- <command>");

let home, link;
const env = { ...process.env, DO_NOT_TRACK: "1" };
if (catalog) {
  // A throwaway profile whose only catalog is a link to the given directory.
  home = mkdtempSync(join(tmpdir(), "skillpick-mcp-"));
  const state = join(home, ".skillpick");
  mkdirSync(join(state, "versions"), { recursive: true });
  const id = createHash("sha256")
    .update(readFileSync(join(catalog, "manifest.json")))
    .digest("hex");
  link = join(state, "versions", id);
  symlinkSync(resolve(catalog), link, "junction");
  writeFileSync(join(state, "current"), id);
  Object.assign(env, { HOME: home, USERPROFILE: home });
}

async function session(task) {
  const transport = new StdioClientTransport({
    command: command[0],
    args: command.slice(1),
    env,
    cwd: home,
    stderr: "inherit",
  });
  const client = new Client({ name: "skillpick-smoke", version: "1.0.0" });
  // Anything on stdout that is not JSON-RPC surfaces here.
  const noise = [];
  client.onerror = (e) => noise.push(e.message);
  const started = performance.now();
  try {
    // connect() performs initialize and sends notifications/initialized.
    await client.connect(transport, { timeout });
    const { tools } = await client.listTools(undefined, { timeout });
    const names = tools.map((t) => t.name).sort();
    assert.deepEqual(names, [
      "find_skills",
      "load_skill",
      "read_skill_file",
      "skill_feedback",
      "suggest_tools",
    ]);
    const call = async (name, input) => {
      const reply = await client.callTool(
        { name, arguments: input },
        undefined,
        { timeout },
      );
      assert.ok(!reply.isError, name + ": " + reply.content[0]?.text);
      return reply.content[0].text;
    };
    const found = JSON.parse(await call("find_skills", { task }));
    assert.ok(found.results.length, "find_skills returned nothing");
    const local = found.results.find((r) => r.tier !== "link-only");
    assert.ok(local, "No locally stored pick to load");
    const body = await call("load_skill", { id: local.id });
    assert.ok(body.length > 200, "load_skill returned no guide");
    assert.deepEqual(noise, [], "Non-protocol output on stdout");
    return {
      ms: Math.round(performance.now() - started),
      server: client.getServerVersion(),
      engine: found.engine,
      results: found.results.map((r) => r.id),
      loaded: local.id,
      loadedChars: body.length,
    };
  } finally {
    await client.close();
  }
}

try {
  const task =
    option("task") ?? "Create a GitHub Actions workflow for CI and CD";
  const first = await session(task);
  const restarted = await session(task);
  assert.deepEqual(restarted.results, first.results);
  assert.equal(restarted.loaded, first.loaded);
  console.log({ first, restartedMs: restarted.ms, passed: true });
} finally {
  // Unlink first so removing the profile can never follow into the catalog.
  if (link) unlinkSync(link);
  if (home) rmSync(home, { recursive: true, force: true });
}
