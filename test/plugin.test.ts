import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import pkg from "../package.json";
import server from "../server.json";

const json = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const root = "plugins/skillpick/";

it("keeps the plugin in step with the package", () => {
  const plugin = json(root + ".claude-plugin/plugin.json");
  const market = json(".claude-plugin/marketplace.json");
  expect(plugin.version).toBe(pkg.version);
  expect(server.version).toBe(pkg.version);
  expect(market.plugins).toHaveLength(1);
  expect(market.plugins[0].name).toBe(plugin.name);
  expect(market.plugins[0].source).toBe("./plugins/skillpick");
  const { skillpick } = json(root + ".mcp.json").mcpServers;
  expect(skillpick).toEqual({
    command: "npx",
    args: ["-y", `${pkg.name}@${pkg.version.split(".")[0]}`, "serve"],
  });
  expect(readFileSync(root + "skills/skillpick-router/SKILL.md", "utf8")).toBe(
    readFileSync("router-skill/SKILL.md", "utf8"),
  );
});
