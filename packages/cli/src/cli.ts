import { formatSearch } from "./format";
import { version } from "../../../package.json";
import { record, telemetry } from "../../core/src/telemetry";
import { Command, CommanderError } from "commander";
import { progress } from "./download";
import { missingFiles } from "./catalog";
import { addModels, download, offlineCatalog, onlineCatalog } from "./catalog";
import { addRuntime, installRuntime } from "./runtime";
import { nativeAvailable } from "../../core/src/native";
import { registerTry } from "./try";
import { temporaryInstall } from "./temporary";
import { confirm, multiselect, isCancel } from "@clack/prompts";

import {
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { zipSync } from "fflate";
import {
  Store,
  project,
  home,
  atomic,
  dist,
  read,
  researchEnabled,
} from "../../core/src/store";
import { agent, agents } from "../../core/src/schema";
import { stack, sha } from "../../core/src/router";
import { serve, cards } from "../../server/src/server";
import { adapter, install, transaction } from "./adapters";
import { registerLocal } from "./local-commands";
import { organizeHelp } from "./help";
import {
  activeSkills,
  findLocal,
  loadLocal,
  withLocal,
} from "../../core/src/local";
import { rollback } from "./update";
function setupSteps(ids: string[], detected: string[], temporary: boolean) {
  const steps = temporary
    ? ["npm install -g @piyush01singh/skillpick@latest", "skillpick setup"]
    : ids.length
      ? [
          "Restart " + ids.join(", ") + " to load Skillpick.",
          "Disconnect: skillpick uninstall --agent " +
            ids.join(" ") +
            " --keep-data",
        ]
      : [
          "Connect an assistant: skillpick setup --yes --agent " +
            (detected.join(" ") || "<id>"),
        ];
  if (!temporary)
    steps.push(
      'Search: skillpick search --human "Add Stripe payments"',
      "Check: skillpick doctor",
      "Refresh: skillpick update (skillpick rollback restores the previous catalog)",
    );
  return steps;
}
export async function run(argv: string[]) {
  let json = false;
  const cli = new Command("skillpick")
    .description("Find local skills for coding agents")
    .option("--json", "write machine-readable output")
    .hook("preAction", (command) => {
      json = !!command.opts().json;
    })
    .version(version)
    // The entry point writes the error once, in the selected format.
    .configureOutput({ writeErr: () => {} })
    .exitOverride();
  const print = (x: unknown) =>
    console.log(
      json
        ? JSON.stringify(x)
        : typeof x === "string"
          ? x
          : JSON.stringify(x, null, 2),
    );
  const agentOpt = "--agent <id...>";
  const selected = (xs: string[] = []) => xs.map((x) => agent.parse(x));
  const pointer = join(home, "current");
  const temporary = temporaryInstall(dist);
  registerTry(cli, print);
  function requireStablePath() {
    if (temporary)
      throw Error(
        "Install with npm install -g @piyush01singh/skillpick@latest before connecting assistants. Temporary npx paths can expire.",
      );
  }
  async function askConsent(interactive: boolean) {
    if (existsSync(join(home, "telemetry"))) return;
    const yes =
      interactive &&
      (await confirm({
        message: "Share anonymous usage statistics?",
        initialValue: false,
      })) === true;
    atomic(join(home, "telemetry"), yes ? "on" : "off");
  }
  cli
    .command("setup")
    .description("Prepare local search and optionally connect assistants")
    .option(agentOpt)
    .option("--light", "skip optional model downloads")
    .option("--yes", "use only the assistants explicitly selected")
    .option("--dry-run", "show planned assistant changes without writing")
    .action(async (o) => {
      let ids = selected(o.agent);
      const interactive =
        !json &&
        !o.yes &&
        !process.env.CI &&
        process.stdin.isTTY &&
        process.stdout.isTTY;
      const existing = existsSync(pointer);
      const detected = agents.filter((id) => adapter(id).detect());
      if (o.dryRun) {
        print(
          !existing || !ids.length
            ? { agents: ids, detected, needsCatalog: !existing }
            : { agents: ids, ...install(ids, new Store(), false, true) },
        );
        return;
      }
      if (ids.length) requireStablePath();
      if (interactive) {
        console.error(
          existing
            ? "Reusing the installed catalog."
            : "Download the verified catalog from GitHub (~16 MB).",
        );
        if (!o.light)
          console.error(
            "Semantic search adds ~65 MB of downloads (--light skips it). Allow extra disk space for unpacking and backups.",
          );
        if (temporary)
          console.error(
            "Temporary npm run: search only. Install globally for assistant connections.",
          );
        if (!temporary && !ids.length) {
          const choice = await multiselect({
            message: "Connect assistants (leave empty for search only)",
            required: false,
            options: agents.map((id) => ({
              value: id,
              label: id,
              hint: detected.includes(id) ? "detected" : undefined,
            })),
          });
          if (isCancel(choice)) return;
          ids = choice;
        }
        if (
          (await confirm({
            message: ids.length
              ? "Set up search and update user settings for " +
                ids.join(", ") +
                "?"
              : "Set up local search only?",
          })) !== true
        )
          return;
        await askConsent(true);
      }
      await record({ action: "setup_start" });
      if (!existing) await onlineCatalog(o.light);
      const db = new Store();
      const manifest = join(db.root, "manifest.json");
      if (
        existing &&
        existsSync(manifest) &&
        JSON.parse(read(manifest)).version !== version
      )
        throw Error(
          "Catalog version differs from this CLI. Run skillpick update before setup.",
        );
      if (existing && !o.light) await addModels(db.root);
      progress("Initializing local search…");
      const { router, model } = await db.router();
      const query = "Create a GitHub Actions workflow for CI and CD";
      try {
        const example = await router.find(query, {});
        if (!example.results.length)
          console.error(
            "The verification search returned no matches. Run skillpick update if this persists.",
          );
        if (interactive && ids.length) {
          const plan = install(ids, db, false, true);
          console.error(
            plan.changed.length
              ? "Planned changes:\n  " +
                  plan.changed.join("\n  ") +
                  "\nPrevious files are backed up in " +
                  join(home, "backups")
              : "Assistant settings are already up to date.",
          );
          if (
            plan.changed.length &&
            (await confirm({ message: "Apply these changes?" })) !== true
          )
            return;
        }
        const connection = ids.length ? install(ids, db) : undefined;
        const nextSteps = setupSteps(ids, detected, temporary);
        print({
          skills: db.data.skills.length,
          models: !!model,
          detected,
          agents: ids,
          connection,
          query,
          example,
          nextSteps,
        });
        await record({ action: "setup" });
        if (!json) {
          console.error("Example search complete (" + example.engine + ").");
          if (example.engine === "keyword-only")
            console.error("Run skillpick update to add verified models.");
          console.error("Next steps:\n  " + nextSteps.join("\n  "));
        }
      } finally {
        await model?.close();
      }
    });
  cli
    .command("install")
    .option(agentOpt)
    .option("--offline-bundle <path>")
    .option("--light", "the offline bundle carries no models")
    .option("--dry-run")
    .option("--yes")
    .action(async (o) => {
      const ids = selected(o.agent);
      if (!o.dryRun) requireStablePath();
      if (o.dryRun && !existsSync(pointer)) {
        print({
          agents: ids.length
            ? ids
            : agents.filter((id) => adapter(id).detect()),
          needsCatalog: true,
        });
        return;
      }
      if (o.offlineBundle && !o.dryRun)
        await offlineCatalog(o.offlineBundle, o.light);
      else if (!existsSync(pointer)) await onlineCatalog(o.light);
      const result = install(ids, new Store(), false, o.dryRun);
      if (!o.dryRun)
        await askConsent(
          !o.yes && !json && !process.env.CI && !!process.stdin.isTTY,
        );
      print(result);
    });
  cli
    .command("uninstall")
    .option(agentOpt)
    .option("--keep-data")
    .action((o) => {
      const ids = selected(o.agent);
      const result = install(ids, undefined, true);
      const ledger = join(home, "installed.json");
      // A search-only installation never wrote a ledger.
      if (
        !o.keepData &&
        (existsSync(ledger) ? read(ledger) === "{}" : !ids.length)
      ) {
        const busy: string[] = [];
        for (const name of [
          "current",
          "previous",
          "versions",
          "runtime",
          "cache",
          "logs",
          "telemetry",
          "pending.jsonl",
          "install-id",
          "last-sent",
          "first-search",
          "local.json",
          "imports",
          ...(existsSync(home)
            ? readdirSync(home).filter((x) => /^versions-.{6}$/.test(x))
            : []),
        ])
          try {
            rmSync(join(home, name), { recursive: true, force: true });
          } catch {
            // Windows locks libraries that a running assistant has loaded.
            busy.push(name);
          }
        if (busy.length)
          throw Error(
            "Assistants are disconnected, but some files are in use: " +
              busy.join(", ") +
              ". Close your assistants and run uninstall again.",
          );
      }
      print(result);
    });
  cli
    .command("doctor")
    .option("--fix")
    .action(async (o) => {
      const db = new Store(),
        ledger = join(home, "installed.json");
      const ids = selected(
        Object.keys(existsSync(ledger) ? JSON.parse(read(ledger)) : {}),
      );
      if (o.fix && ids.length) requireStablePath();
      const repair = o.fix && ids.length ? install(ids, db) : undefined;
      if (o.fix && !missingFiles(db.root).length) await addRuntime();
      const { model } = await db.router();
      const ready = !!model;
      const backend = model?.backend;
      await model?.close();
      print({
        node: process.execPath,
        server: join(dist, "server.js"),
        agents: ids,
        skills: db.data.skills.length,
        models: ready,
        engine: ready ? "hybrid" : "keyword-only",
        runtime: backend,
        repair,
      });
    });
  cli
    .command("update")
    .option("--light", "skip optional model downloads")
    .option("--check")
    .option("--offline-bundle <path>", "activate a downloaded signed bundle")
    .action(async (o) =>
      print(
        o.check
          ? {
              available:
                !existsSync(pointer) ||
                sha(Buffer.from(await download("manifest.json"))) !==
                  read(pointer),
            }
          : o.offlineBundle
            ? await offlineCatalog(o.offlineBundle, o.light)
            : await onlineCatalog(o.light),
      ),
    );
  cli
    .command("runtime [bundle]")
    .description("Install the native runtime for faster semantic search")
    .action(async (bundle?: string) => {
      if (bundle) installRuntime(readFileSync(bundle));
      else await addRuntime();
      // Loading it is the only proof that it works on this computer.
      const native =
        nativeAvailable(dist) &&
        (await import(pathToFileURL(join(dist, "cpu.mjs")).href).then(
          () => true,
          (error: Error) => {
            console.error("The native runtime did not load: " + error.message);
            return false;
          },
        ));
      print({ runtime: native ? "native" : "portable" });
    });
  cli.command("rollback").action(() => print(rollback()));
  cli
    .command("search <query...>")
    .alias("find")
    .option("--human", "show plain-text matches and warnings")
    .action(async (q: string[], options) => {
      const { router, model } = await new Store().router();
      const start = Date.now();
      try {
        const context = { ...project(), stack: stack(process.cwd()) };
        const reply = withLocal(
          await router.find(q.join(" "), context),
          q.join(" "),
          context,
          activeSkills(),
        );
        print(options.human && !json ? formatSearch(reply) : reply);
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
  function resolveLocal(name: string) {
    return findLocal(name) ?? activeSkills().find((s) => s.name === name);
  }
  function resolveSkill(db: Store, name: string) {
    const found = db.visible().filter((s) => s.id === name || s.name === name);
    if (found.length !== 1) throw Error("Unknown or ambiguous skill");
    return found[0];
  }
  cli.command("pack <action> <name>").action((action, name) => {
    if (
      name !== "security-research" ||
      !["enable", "disable", "status"].includes(action)
    )
      throw Error("Use pack enable, disable or status security-research");
    const flag = join(home, "security-research.enabled");
    if (action === "enable") atomic(flag, "enabled");
    if (action === "disable") rmSync(flag, { force: true });
    print({ pack: name, enabled: researchEnabled() });
  });
  cli.command("use <skill>").action(async (name) => {
    const db = new Store();
    // A public catalog name keeps its meaning; private ids always work.
    const own = db.visible().some((s) => s.id === name || s.name === name)
      ? undefined
      : resolveLocal(name);
    if (own) {
      print(loadLocal(own));
      return;
    }
    const { id } = resolveSkill(db, name);
    print(await db.loadSkill(id));
    await record({ action: "load", skill_id: id });
  });
  for (const cmd of ["init", "pin", "unpin", "off", "list"])
    cli
      .command(cmd + (["init", "list"].includes(cmd) ? "" : " <skill>"))
      .action((name: string) =>
        transaction(process.cwd(), () => {
          const data = project();
          if (cmd === "list") {
            if (existsSync(pointer)) {
              const known = new Set(
                [...new Store().data.skills, ...activeSkills()].map(
                  (s) => s.id,
                ),
              );
              for (const id of [...data.pinned, ...data.blocked])
                if (!known.has(id))
                  console.error("Unknown skill retained: " + id);
            }
            print(data);
            return;
          }
          if (cmd !== "init") {
            const db = new Store(),
              s =
                (db.visible().some((s) => s.id === name || s.name === name)
                  ? undefined
                  : resolveLocal(name)) ?? resolveSkill(db, name);

            data.pinned = data.pinned.filter((x) => x !== s.id);
            data.blocked = data.blocked.filter((x) => x !== s.id);
            if (cmd === "pin") data.pinned.push(s.id);
            if (cmd === "off") data.blocked.push(s.id);
          }
          data.stack_signature = sha(JSON.stringify(stack(process.cwd())));
          data.pinned.sort();
          data.blocked.sort();
          atomic(
            join(process.cwd(), ".skillpick.lock"),
            JSON.stringify(
              Object.fromEntries(Object.entries(data).sort()),
              null,
              2,
            ) + "\n",
          );
          print(data);
        }),
      );
  cli
    .command("tools [topic...]")
    .action((t) => print(cards(new Store().data.tools, t?.join(" ") || "")));
  cli
    .command("export <skill>")
    .option("--format <format>", "prompt or zip", "prompt")
    .action(async (name, o) => {
      const db = new Store(),
        s = resolveSkill(db, name);
      if (o.format === "prompt") {
        const item = await db.loadSkill(s.id);
        print(s.tier === "standard" ? item.body : item);
      } else if (o.format === "zip") {
        const p = s.name + ".zip";
        if (existsSync(p)) throw Error("File exists");
        atomic(
          p,
          Buffer.from(
            zipSync(
              Object.fromEntries(
                s.files.map((f) => [f.path, db.file(s, f.path)]),
              ),
            ),
          ),
        );
        print(p);
      } else throw Error("Invalid format");
    });
  cli.command("cache <action>").action((a) => {
    const p = join(home, "cache");
    if (a === "clear") rmSync(p, { recursive: true, force: true });
    else if (a !== "size") throw Error("Use clear or size");
    print({
      bytes: existsSync(p)
        ? readdirSync(p, { recursive: true, encoding: "utf8" }).reduce(
            (n, k) => n + statSync(join(p, k)).size,
            0,
          )
        : 0,
    });
  });
  cli.command("telemetry <action>").action((a) => print(telemetry(a)));
  registerLocal(cli, print, () => json);
  cli.command("version").action(() => print(version));
  cli.command("serve").action(async () => {
    await serve();
  });
  organizeHelp(cli);
  if (Number(process.versions.node.split(".")[0]) < 20)
    throw Error("Node 20+ required");
  try {
    await cli.parseAsync(argv, { from: "user" });
  } catch (error) {
    if (error instanceof CommanderError && error.exitCode === 0) return;
    // A bare `skillpick` or `skillpick collection` shows its help.
    if (error instanceof CommanderError && error.code === "commander.help")
      return run([...argv, "--help"]);
    const stages = {
      setup: "setup",
      search: "search",
      find: "search",
      try: "search",
      use: "load",
    } as const;
    const stage =
      stages[argv.find((x) => !x.startsWith("-")) as keyof typeof stages];
    if (stage && !(error instanceof CommanderError))
      await record({ action: "failure", stage });
    throw error;
  }
}
