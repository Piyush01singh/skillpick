import type { Command } from "commander";
import { existsSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { version } from "../../../package.json";
import { stack } from "../../core/src/router";
import { home, project, read, Store } from "../../core/src/store";
import { record } from "../../core/src/telemetry";
import { onlineCatalog } from "./catalog";
import { formatTry } from "./format";

export function directoryBytes(path: string): number {
  if (!existsSync(path)) return 0;
  return readdirSync(path, { withFileTypes: true }).reduce((sum, item) => {
    const child = join(path, item.name);
    if (item.isDirectory()) return sum + directoryBytes(child);
    return item.isFile() ? sum + statSync(child).size : sum;
  }, 0);
}

export async function ensureTrialCatalog() {
  const cached = existsSync(join(home, "current"));
  if (!cached) {
    console.error("Downloading the signed catalog once, without models…");
    await onlineCatalog(true);
  }
  return cached;
}

// Search only: it never touches assistant settings or project files.
export function registerTry(cli: Command, print: (value: unknown) => void) {
  cli
    .command("try [task...]")
    .description(
      "Try a task or the Playwright example without connecting assistants",
    )
    .action(async (words: string[]) => {
      const cached = await ensureTrialCatalog();
      const db = new Store();
      const start = Date.now();
      const manifest = join(db.root, "manifest.json");
      const { router, model } = await db.router();
      try {
        const query =
          words.join(" ").trim() || "Test a login form with Playwright";
        const reply = await router.find(query, {
          ...project(),
          stack: stack(process.cwd()),
        });
        const connected =
          existsSync(join(home, "installed.json")) &&
          !/^\s*\{\s*\}\s*$/.test(read(join(home, "installed.json")));
        const result = {
          query,
          ...reply,
          catalog: {
            version: existsSync(manifest)
              ? String(JSON.parse(read(manifest)).version)
              : "unknown",
            cliVersion: version,
            skills: db.data.skills.length,
            source: cached ? "cached" : "downloaded",
          },
          cache: {
            path: home,
            bytes: directoryBytes(home),
            remove: "npx -y @piyush01singh/skillpick@latest uninstall",
          },
          assistantsChanged: false,
          nextSteps: connected
            ? ["skillpick doctor", "skillpick recommend --human"]
            : [
                "npm install -g @piyush01singh/skillpick@latest",
                "skillpick setup --light",
                "skillpick doctor",
              ],
        };
        print(
          cli.opts().json ? result : formatTry(result, { cached, connected }),
        );
        // Sends nothing unless the user turned telemetry on.
        if (reply.results.length)
          await record({
            action: "find",
            skill_id: reply.results[0].id,
            engine: reply.engine,
            latency_ms: Date.now() - start,
          });
      } finally {
        await model?.close();
      }
    });
}
