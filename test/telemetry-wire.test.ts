import { it, expect } from "vitest";
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { promisify } from "node:util";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { signed } from "./fixtures/signed";

// Runs the built CLI and server against a collector on this machine.
async function collector() {
  const bodies: string[] = [];
  const server = createServer((req, res) => {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      bodies.push(body);
      res.writeHead(204).end();
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return {
    bodies,
    events: () => bodies.flatMap((b) => JSON.parse(b)),
    url:
      "http://127.0.0.1:" + (server.address() as { port: number }).port + "/",
    close: () => server.close(),
  };
}

it("CLI sends nothing while off and only allowlisted fields once on", async () => {
  const f = signed(),
    wire = await collector();
  const env = { ...process.env, ...f.env, SKILLPICK_TELEMETRY_URL: wire.url };
  const cli = (...args: string[]) =>
    promisify(execFile)(process.execPath, [resolve("dist/cli.js"), ...args], {
      env,
      cwd: f.dir,
    });
  const query = "keyword1 SECRETPROMPT";
  try {
    await cli("search", "keyword1");
    await cli("use", f.skill);
    await expect(cli("use", "SECRETMISSING")).rejects.toThrow();
    expect(wire.bodies).toEqual([]);
    expect((await cli("telemetry", "show")).stdout.trim()).toBe("[]");
    await cli("telemetry", "on");
    await cli("search", "keyword1");
    await cli("search", query);
    await cli("use", f.skill);
    await expect(cli("use", "SECRETMISSING")).rejects.toThrow();
    const queue = (await cli("telemetry", "show")).stdout;
    expect(wire.events().map((e) => e.action)).toEqual([
      "find",
      "first_search",
    ]);
    const all = wire.bodies.join("") + queue;
    expect(all).toContain('"load"');
    expect(all).toContain('"failure"');
    expect(all).not.toContain("SECRET");
    expect(all).not.toContain("keyword1 ");
    expect(all).not.toContain(f.dir.split(/[\\/]/).pop());
    for (const event of wire.events())
      expect(Object.keys(event).sort()).toEqual(
        expect.not.arrayContaining(["task", "query", "path"]),
      );
    await cli("telemetry", "off");
    await cli("search", "keyword1");
    expect(wire.bodies).toHaveLength(1);
  } finally {
    wire.close();
    f.cleanup();
  }
}, 180000);

it("MCP server records loads and failures without request contents", async () => {
  const f = signed(),
    wire = await collector();
  const run = async (calls: [string, Record<string, unknown>][]) => {
    const client = new Client({ name: "test", version: "1" });
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [resolve("dist/server.js"), "codex"],
        env: {
          ...(process.env as Record<string, string>),
          ...f.env,
          SKILLPICK_TELEMETRY_URL: wire.url,
        },
        cwd: f.dir,
      }),
    );
    for (const [name, args] of calls)
      await client.callTool({ name, arguments: args });
    const { setTimeout } = await import("node:timers/promises");
    await setTimeout(300);
    await client.close();
  };
  try {
    await run([["load_skill", { id: f.skill }]]);
    expect(wire.bodies).toEqual([]);
    const { telemetry } = await import("../packages/core/src/telemetry");
    telemetry("on", f.home);
    await run([
      ["load_skill", { id: f.skill }],
      ["load_skill", { id: "x/y/SECRETSKILL" }],
      ["find_skills", { task: "keyword1", context: { bad: "SECRETCONTEXT" } }],
    ]);
    const all =
      wire.bodies.join("") + JSON.stringify(telemetry("show", f.home));
    expect(all).not.toContain("SECRET");
    expect(wire.events()[0]).toMatchObject({
      action: "load",
      agent: "codex",
      skill_id: f.skill,
    });
    expect(telemetry("show", f.home)).toMatchObject([
      { action: "failure", stage: "load" },
      { action: "failure", stage: "search" },
    ]);
  } finally {
    wire.close();
    f.cleanup();
  }
}, 180000);
