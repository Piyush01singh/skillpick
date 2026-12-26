// Read-only adapter for live trials. Only the two discovery tools cross the
// boundary. Never load a non-fixture guide or expose workspace paths.
import { appendFileSync, readFileSync } from "node:fs";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
const { entry, base, cwd, ids, log, host } = JSON.parse(
  readFileSync(process.argv[2], "utf8"),
);
const app = { name: "skillpick-trial", version: "1" };
const client = new Client(app);
await client.connect(
  new StdioClientTransport({
    command: process.execPath,
    args: [entry, host],
    cwd,
    env: { HOME: base, USERPROFILE: base },
  }),
);
const server = new Server(app, { capabilities: { tools: {} } });
const visible = new Set();
const tools = (await client.listTools()).tools.filter((t) =>
  ["find_skills", "load_skill"].includes(t.name),
);
server.setRequestHandler(ListToolsRequestSchema, () => ({ tools }));
let calls = 0;
server.setRequestHandler(
  CallToolRequestSchema,
  async ({ params: { name, arguments: args } }) => {
    if (++calls > 6) throw Error("Trial tool limit reached");
    const search = name === "find_skills";
    if (!search && (name !== "load_skill" || !visible.has(args?.id)))
      throw Error("Only returned project reports are available.");
    if (search && (typeof args?.task !== "string" || args.task.length > 512))
      throw Error("Expected short task");
    const reply = await client.callTool({
      name,
      arguments: search ? { task: args.task } : { id: args.id },
    });
    if (reply.isError) throw Error("Skillpick tool failed");
    const value = JSON.parse(reply.content[0].text);
    if (search) {
      const picks = value.results.map((r) => r.id);
      for (const id of picks) if (ids.includes(id)) visible.add(id);
      appendFileSync(log, JSON.stringify({ picks }) + "\n");
    } else {
      appendFileSync(log, JSON.stringify({ load: args.id }) + "\n");
    }
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify(search ? value : { body: value.body }),
        },
      ],
    };
  },
);
server.onclose = () => client.close();
await server.connect(new StdioServerTransport());
