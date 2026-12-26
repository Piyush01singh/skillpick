// CLI surface for private skills, recommendations and collections.
import type { Command } from "commander";
import { confirm } from "@clack/prompts";
import { existsSync, lstatSync, readFileSync } from "node:fs";
import { parse as toml } from "smol-toml";
import { plain } from "./format";
import { ensureTrialCatalog } from "./try";
import { join } from "node:path";
import { current, home, project, Store } from "../../core/src/store";
import { agent } from "../../core/src/schema";
import { stack } from "../../core/src/router";
import {
  activeSkills,
  loadRegistry,
  projectRoot,
  scanLocal,
  saveRegistry,
  withLocal,
} from "../../core/src/local";
import { applyImport, parseSource, planImport, removeImport } from "./import";
import {
  addCollection,
  listCollections,
  removeCollection,
} from "./collections";

const hints: [RegExp, string, string?][] = [
  [/^next$/, "Build a Next.js application with the App Router", "frontend"],
  [/^react$/, "Build React components and manage state", "frontend"],
  [/^vue$/, "Build a Vue application", "frontend"],
  [/^(react-native|expo)$/, "Build a React Native mobile app", "mobile"],
  [/^pubspec\.yaml$/, "Build a Flutter mobile app", "mobile"],
  [/^tailwindcss$/, "Style a user interface with Tailwind CSS", "frontend"],
  [/^stripe$|^@stripe\//, "Add Stripe payments and subscriptions", "saas"],
  [
    /^(prisma|@prisma\/client)$/,
    "Design a database schema with Prisma ORM",
    "saas",
  ],
  [/^drizzle-orm$/, "Design a database schema with Drizzle ORM", "saas"],
  [
    /^(pg|postgres|@supabase\/supabase-js|supabase)$/,
    "Design a PostgreSQL database schema",
    "saas",
  ],
  [
    /^(@playwright\/test|playwright)$/,
    "Test a web application end to end with Playwright",
  ],
  [/^pytest$/, "Write Python tests with pytest", "code-quality"],
  [
    /^(vitest|jest)$/,
    "Write unit tests with test-driven development",
    "code-quality",
  ],
  [
    /^(express|fastify|hono|@nestjs\/core)$/,
    "Design and build a backend HTTP API",
  ],
  [/^django$/, "Build a Django web application"],
  [/^fastapi$/, "Build a FastAPI service"],
  [/^rails$/, "Build a Ruby on Rails application"],
  [/^laravel\/framework$/, "Build a Laravel application"],
  [
    /^dockerfile$/,
    "Containerize and deploy an application with Docker",
    "production-readiness",
  ],
  [/\.tf$/, "Manage infrastructure with Terraform", "production-readiness"],
  [/k8s.*\.ya?ml$/, "Deploy to Kubernetes", "production-readiness"],
  [/^go\.mod$/, "Write and test a Go service"],
  [/^cargo\.toml$/, "Write and test Rust code"],
  [/^typescript$/, "Review TypeScript code quality", "code-quality"],
];
export function stackQueries(signals: string[]) {
  return hints.flatMap(([pattern, query, collection]) => {
    const signal = signals.find((s) => pattern.test(s));
    return signal ? [{ signal, query, collection }] : [];
  });
}

// Never follow -r includes, resolve URLs or import project code.
export function pythonSignals(cwd: string) {
  const found = new Set<string>();
  function collect(entries: unknown) {
    if (!Array.isArray(entries)) return;
    for (const item of entries) {
      if (typeof item !== "string") continue;
      const match = /^\s*(fastapi|django|pytest)(?=$|[\s[<>=!~;@])/i.exec(item);
      if (match) found.add(match[1].toLowerCase());
    }
  }
  for (const name of ["requirements.txt", "pyproject.toml"]) {
    try {
      const path = join(cwd, name);
      const stat = lstatSync(path);
      if (!stat.isFile() || stat.size > 262144) continue;
      const data = readFileSync(path, "utf8");
      if (name === "requirements.txt") collect(data.split(/\r?\n/));
      else {
        const manifest = toml(data);
        const project = manifest.project;
        if (project && typeof project === "object" && "dependencies" in project)
          collect(project.dependencies);
        const groups = manifest["dependency-groups"];
        if (groups && typeof groups === "object")
          for (const group of Object.values(groups)) collect(group);
      }
    } catch {
      // Missing or malformed manifests don't prevent other hints.
    }
  }
  return [...found];
}

export async function recommend(
  cwd = process.cwd(),
  state = home,
  prepare?: () => Promise<unknown>,
) {
  const signals = [...new Set([...stack(cwd), ...pythonSignals(cwd)])];
  const queries = stackQueries(signals).slice(0, 8);
  const local = activeSkills(cwd, state);
  const context = { ...project(cwd), stack: signals };
  if (queries.length && !existsSync(join(state, "current"))) await prepare?.();
  const installed = existsSync(join(state, "current"));
  const loaded =
    installed && queries.length ? await new Store().router() : undefined;
  const found = new Map<
    string,
    {
      signal: string;
      id: string;
      name: string;
      why: string;
      confidence: number;
      warning?: string;
      linkOnly?: boolean;
      hasScripts?: boolean;
    }
  >();
  try {
    for (const { signal, query } of queries) {
      const empty = { results: [], engine: "keyword-only" as const };
      const reply = loaded ? await loaded.router.find(query, context) : empty;
      const pick = withLocal(reply, query, context, local).results.find(
        (x) => !found.has(x.id),
      );
      if (pick)
        found.set(pick.id, {
          signal,
          id: pick.id,
          name: pick.name,
          why: pick.why,
          confidence: pick.confidence,
          ...(pick.warning ? { warning: pick.warning } : {}),
          ...(pick.link_only || pick.tier === "link-only"
            ? { linkOnly: true }
            : {}),
          ...(pick.has_scripts ? { hasScripts: true } : {}),
        });
    }
  } finally {
    await loaded?.model?.close();
  }
  return {
    project: cwd,
    signals: queries.map((q) => q.signal),
    recommendations: [...found.values()].slice(0, 6),
    collections: [...new Set(queries.flatMap((q) => q.collection ?? []))],
    ...(!queries.length
      ? { tip: "No recognized project files. Run this from a project root." }
      : !installed
        ? {
            tip: "Run skillpick setup --light to include public catalog recommendations.",
          }
        : {}),
  };
}

export function formatRecommendations(
  report: Awaited<ReturnType<typeof recommend>>,
) {
  const lines = ["Project: " + plain(report.project)];
  if (report.signals.length)
    lines.push("Detected: " + report.signals.map(plain).join(", "));
  for (const [index, pick] of report.recommendations.entries()) {
    lines.push(
      "",
      index + 1 + ". " + plain(pick.name) + " (" + plain(pick.signal) + ")",
      "   " + plain(pick.why),
      "   " + plain(pick.id),
    );
    if (pick.linkOnly) lines.push("   Link only. Opening may contact GitHub.");
    if (pick.hasScripts)
      lines.push("   Contains scripts. Review before running.");
    if (pick.warning) lines.push("   Warning: " + plain(pick.warning));
  }
  if (report.collections.length)
    lines.push("", "Related collections: " + report.collections.join(", "));
  if (report.tip) lines.push("", report.tip);
  if (report.recommendations.length)
    lines.push(
      "",
      "Review a guide with skillpick use <id> before deciding whether to pin it.",
    );
  else
    lines.push(
      'No matching guides. Try a specific task with skillpick try "your task".',
    );
  lines.push("Preview only. No skills installed or settings changed.");
  return lines.join("\n");
}

export function registerLocal(
  cli: Command,
  print: (x: unknown) => void,
  isJson: () => boolean,
) {
  const interactive = () =>
    !isJson() &&
    !process.env.CI &&
    !!process.stdin.isTTY &&
    !!process.stdout.isTTY;
  cli
    .command("scan")
    .description("Find skills on this machine so search can use them")
    .option("--dry-run", "show what would be recorded")
    .option(
      "--allow-root <path...>",
      "trust links that point into these folders",
    )
    .option("--clear", "forget every discovered skill")
    .action((o) => {
      if (o.clear) {
        const registry = loadRegistry();
        saveRegistry({ ...registry, user: [], projects: {}, allow: [] });
        print({ cleared: true });
        return;
      }
      const result = scanLocal({ allow: o.allowRoot, dry: o.dryRun });
      print({
        ...result,
        skills: result.skills.map(
          ({ id, name, dir, license, via, hasScripts, flags }) => ({
            id,
            name,
            dir,
            license,
            via,
            hasScripts,
            ...(flags ? { warnings: flags } : {}),
          }),
        ),
        stored: o.dryRun ? "nothing (dry run)" : "this machine only",
      });
    });
  cli
    .command("refresh")
    .description("Rescan local skills and report changes")
    .option("--check-imports", "compare imports with their upstream revision")
    .action(async (o) => {
      const { changes, skills, skipped, conflicts } = scanLocal();
      const imports = [];
      if (o.checkImports)
        for (const repo of new Set(
          loadRegistry().imports.map((s) => s.source!.repo!),
        )) {
          const plan = await planImport(repo, { allowUnknownLicense: true });
          imports.push({
            repo,
            commit: plan.commit,
            updates: plan.review
              .filter((x) => x.change === "changed")
              .map((x) => x.id),
          });
        }
      print({
        total: skills.length,
        ...changes,
        skipped,
        conflicts,
        ...(o.checkImports ? { imports } : {}),
      });
    });
  cli
    .command("import <repository>")
    .alias("add")
    .description(
      "Import skills from a public GitHub repository at a pinned commit",
    )
    .option("--ref <ref>", "branch, tag or commit to pin")
    .option("-s, --skill <name...>", "import only these skills")
    .option("--all", "also import skills not chosen before")
    .option("-y, --yes", "confirm without prompting")
    .option("--dry-run", "show the review without importing")
    .option("--allow-unknown-license")
    .option("--remove", "delete previously imported skills")
    .action(async (repository, o) => {
      if (o.remove) return print({ removed: removeImport(repository) });
      const plan = await planImport(repository, {
        ref: o.ref,
        skills: o.skill,
        allowUnknownLicense: o.allowUnknownLicense,
        all: o.all,
      });
      const summary = {
        repo: plan.repo,
        commit: plan.commit,
        skills: plan.review,
        skipped: plan.skipped,
        // Importing again updates earlier choices only.
        ...(plan.available.length ? { available: plan.available } : {}),
      };
      if (o.dryRun) return print({ ...summary, imported: [] });
      if (!plan.items.length)
        throw Error(
          "No importable skills" +
            (plan.skipped.length
              ? ": " +
                plan.skipped.map((x) => x.path + " " + x.reason).join("; ")
              : ""),
        );
      if (!o.yes && plan.items.some((s) => s.change !== "unchanged")) {
        if (!interactive())
          throw Error(
            "Review required. Inspect with --dry-run, then rerun with --yes.",
          );
        console.error(JSON.stringify(summary, null, 2));
        const flagged = plan.items.filter((s) => s.flags).length;
        if (flagged)
          console.error(
            "Warnings on " + flagged + " of these. Read them before you agree.",
          );
        if (
          (await confirm({
            message:
              "Trust these " +
              plan.items.length +
              " skills from " +
              plan.repo +
              "?",
            initialValue: false,
          })) !== true
        )
          return;
      }
      print({ ...summary, imported: applyImport(plan) });
      if (!isJson())
        console.error(
          "Skillpick search can now suggest these. Assistant skill folders were not changed.",
        );
    });
  cli
    .command("remove <skill...>")
    .alias("rm")
    .description("Delete imported skills by name, ID or owner/repository")
    .action((targets: string[]) => {
      // With `skills`, owner/repo@name means one skill. Never widen that to all.
      for (const t of targets)
        if (t.includes("/") && !t.startsWith("local/") && parseSource(t).ref)
          throw Error("Use a skill name, or owner/repository without @: " + t);
      print({ removed: removeImport(targets) });
    });
  cli
    .command("local")
    .description("List your own skills that search can use here")
    .action(() => {
      const skills = activeSkills();
      print({
        skills: skills.map((s) => ({
          id: s.id,
          name: s.name,
          scope: s.scope,
          agents: s.agents,
          dir: s.dir,
          license: s.license,
          hasScripts: s.hasScripts,
          ...(s.flags ? { warnings: s.flags } : {}),
          ...(s.via ? { via: s.via } : {}),
          ...(s.source ? { source: s.source } : {}),
        })),
        ...(skills.length
          ? {}
          : {
              tip: "Run skillpick scan to add skills from this computer, or skillpick import owner/repository.",
            }),
      });
    });
  cli
    .command("recommend")
    .description("Suggest skills for the technologies in this project")
    .option("--human", "show a readable preview with review instructions")
    .option(
      "--download",
      "fetch the signed light catalog if missing and project signals match",
    )
    .action(async (options) => {
      const report = await recommend(
        projectRoot(process.cwd()) ?? process.cwd(),
        home,
        options.download ? ensureTrialCatalog : undefined,
      );
      print(
        options.human && !isJson() ? formatRecommendations(report) : report,
      );
    });
  const sets = cli
    .command("collection")
    .description("List, add or remove curated sets of public skills");
  sets
    .command("list")
    .description("Show each set and its skills")
    .action(() =>
      print(
        listCollections().map((c) => ({
          name: c.name,
          title: c.title,
          description: c.description,
          agents: c.compatibility,
          skills: c.skills.map((s) => ({
            id: s.id,
            reason: s.reason,
            license: s.license,
          })),
        })),
      ),
    );
  for (const action of ["add", "remove"] as const)
    sets
      .command(action + " <name>")
      .requiredOption("--agent <id...>")
      .option("--project", "use this project's skill folders")
      .option("--dry-run")
      .action(async (name, o) => {
        const options = {
          project: o.project
            ? (projectRoot(process.cwd()) ?? undefined)
            : undefined,
          dry: o.dryRun,
          catalog: existsSync(join(home, "current")) ? current() : undefined,
        };
        if (o.project && !options.project)
          throw Error(
            "Run --project from a project folder, not your home folder",
          );
        const ids = o.agent.map((x: string) => agent.parse(x));
        print(
          action === "add"
            ? await addCollection(name, ids, options)
            : removeCollection(name, ids, options),
        );
      });
}
