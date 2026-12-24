import { expect, it } from "vitest";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { zipSync } from "fflate";
import { execa } from "execa";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { Lexicon } from "../packages/core/src/lexicon";
import { fake } from "./fixtures/home";
import {
  activeSkills,
  findLocal,
  loadLocal,
  rankLocal,
  scanLocal,
  withLocal,
} from "../packages/core/src/local";
import {
  applyImport,
  parseSource,
  planImport,
  removeImport,
} from "../packages/cli/src/import";
import { recommend, stackQueries } from "../packages/cli/src/local-commands";

const skillMd = (name: string, description: string, extra = "") =>
  "---\nname: " +
  name +
  "\ndescription: " +
  description +
  "\n" +
  extra +
  "---\n# " +
  name +
  "\nBody of " +
  name +
  "\n";
function put(path: string, data: string) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, data);
}
const link = (target: string, path: string) => {
  mkdirSync(dirname(path), { recursive: true });
  symlinkSync(target, path, process.platform === "win32" ? "junction" : "dir");
};
function workspace() {
  const dir = mkdtempSync(join(tmpdir(), "skp local ü "));
  const base = join(dir, "home"),
    state = join(base, ".skillpick"),
    repo = join(dir, "repo");
  mkdirSync(join(repo, ".git"), { recursive: true });
  mkdirSync(base, { recursive: true });
  return {
    dir,
    base,
    state,
    repo,
    scan: (cwd = repo) => scanLocal({ cwd, base, state, env: {} }),
    active: (cwd = repo) => activeSkills(cwd, state, base),
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}

it("discovers project, user and Skills CLI installs within boundaries", () => {
  const w = workspace();
  try {
    const canonical = join(w.base, ".agents/skills/invoice-export");
    put(
      join(canonical, "SKILL.md"),
      skillMd("invoice-export", "Export quarterly invoice ledgers to CSV"),
    );
    link(canonical, join(w.base, ".claude/skills/invoice-export"));
    put(
      join(w.base, ".agents/.skill-lock.json"),
      JSON.stringify({
        version: 3,
        skills: {
          "invoice-export": {
            source: "acme/skills",
            sourceType: "github",
            commit: "a".repeat(40),
          },
        },
      }),
    );
    put(
      join(w.repo, ".claude/skills/deploy-runbook/SKILL.md"),
      skillMd("deploy-runbook", "Roll out the payments service safely"),
    );
    put(
      join(w.repo, ".github/skills/deploy-runbook/SKILL.md"),
      skillMd("deploy-runbook", "A different guide with the same name"),
    );
    put(
      join(w.base, ".cursor/skills/skillpick-router/SKILL.md"),
      skillMd("skillpick-router", "router"),
    );
    put(join(w.base, ".cursor/skills/broken/SKILL.md"), "no frontmatter");
    const outside = join(w.dir, "outside/secret-skill");
    put(join(outside, "SKILL.md"), skillMd("secret-skill", "Must not be read"));
    link(outside, join(w.repo, ".cursor/skills/secret-skill"));
    link(outside, join(w.base, ".copilot/skills/secret-skill"));

    const result = w.scan();
    expect(result.skills.map((s) => s.id).sort()).toEqual([
      "local/project/deploy-runbook",
      "local/user/invoice-export",
    ]);
    const invoice = result.skills.find((s) => s.name === "invoice-export")!;
    expect(invoice.via).toBe("skills-cli");
    expect(invoice.source?.repo).toBe("acme/skills");
    expect(invoice.agents).toEqual(
      expect.arrayContaining(["claude-code", "codex"]),
    );
    expect(result.conflicts).toHaveLength(1);
    expect(result.skipped.map((s) => s.reason).join()).toContain("link leaves");
    expect(result.skipped.map((s) => s.reason)).toContain(
      "Missing description",
    );

    // Another project never sees this project's skills.
    const other = join(w.dir, "other");
    mkdirSync(join(other, ".git"), { recursive: true });
    expect(w.active(other).map((s) => s.name)).toEqual(["invoice-export"]);
    expect(
      findLocal("local/project/deploy-runbook", other, w.state, w.base),
    ).toBeUndefined();

    // Refresh reports edits and removals; stale content is refused.
    put(
      join(canonical, "SKILL.md"),
      skillMd("invoice-export", "Export invoices differently"),
    );
    expect(() => loadLocal(invoice)).toThrow("changed since scan");
    rmSync(join(w.repo, ".claude"), { recursive: true });
    rmSync(join(w.repo, ".github"), { recursive: true });
    expect(w.scan().changes).toEqual({
      added: [],
      changed: ["local/user/invoice-export"],
      removed: ["local/project/deploy-runbook"],
    });
  } finally {
    w.cleanup();
  }
});

it("routes private skills without touching unrelated public replies", () => {
  const w = workspace();
  try {
    put(
      join(w.base, ".claude/skills/ledger-export/SKILL.md"),
      skillMd(
        "ledger-export",
        "Export quarterly invoice ledgers to CSV for finance",
      ),
    );
    w.scan();
    const skills = w.active();
    const publicReply = {
      engine: "keyword-only" as const,
      results: [1, 2, 3].map((n) => ({
        id: "o/r/p" + n,
        name: "p" + n,
        why: "x",
        confidence: 0.9,
        order: n,
        tier: "standard" as const,
        has_scripts: false,
        light: false,
      })),
    };
    for (const q of [
      "write a haiku",
      "build a react app",
      "export",
      "without ledger export",
    ])
      expect(withLocal(publicReply, q, {}, skills)).toBe(publicReply);
    const merged = withLocal(
      publicReply,
      "export the quarterly invoice ledgers",
      {},
      skills,
    );
    expect(merged.results.map((x) => x.id)).toContain(
      "local/user/ledger-export",
    );
    expect(merged.results).toHaveLength(3);
    expect(merged.results.map((x) => x.order)).toEqual([1, 2, 3]);
    expect(
      rankLocal("ledger export", skills, {
        blocked: ["local/user/ledger-export"],
      }),
    ).toEqual([]);
    expect(rankLocal("use ledger-export", skills)[0].score).toBeGreaterThan(
      0.9,
    );
  } finally {
    w.cleanup();
  }
});

it("finds a private skill by meaning when keywords miss", () => {
  const w = workspace();
  try {
    const add = (name: string, description: string) =>
      put(
        join(w.base, ".claude/skills", name, "SKILL.md"),
        skillMd(name, description),
      );
    add("ledger-export", "Export quarterly invoice ledgers to CSV for finance");
    add("on-call-handover", "Summarize open incidents for the next engineer");
    w.scan();
    const skills = w.active();
    const words = new Lexicon(readFileSync("packages/core/lexicon.bin"));
    const find = (task: string, c = {}) =>
      rankLocal(task, skills, c, words).map((x) => x.s.name);
    const task = "give me our invoices as an excel file";
    expect(rankLocal(task, skills)).toEqual([]);
    expect(find(task)).toEqual(["ledger-export"]);
    // Naming a skill still wins, and unrelated tasks still find nothing.
    expect(find("use on-call-handover")[0]).toBe("on-call-handover");
    expect(find("who painted the Mona Lisa")).toEqual([]);
    expect(find("build a react app")).toEqual([]);
    expect(find(task, { blocked: ["local/user/ledger-export"] })).toEqual([]);
  } finally {
    w.cleanup();
  }
});

const commit = "b".repeat(40);
function github(files: Record<string, string>) {
  const zip = zipSync(
    Object.fromEntries(
      Object.entries(files).map(([p, v]) => [
        "repo-" + commit + "/" + p,
        Buffer.from(v),
      ]),
    ),
  );
  return (async (url: string | URL) =>
    new Response(
      String(url).includes("api.github.com") ? commit : zip,
    )) as typeof fetch;
}

it("imports at a pinned commit with provenance, license and conflicts", async () => {
  const w = workspace();
  try {
    const license =
      "Permission is hereby granted, free of charge, to any person";
    const fetch = github({
      LICENSE: license,
      "skills/alpha/SKILL.md": skillMd("alpha", "Alpha release checklist"),
      "skills/alpha/scripts/run.sh": "exit 99",
      "skills/beta/SKILL.md": skillMd(
        "beta",
        "Beta guide",
        "license: Proprietary\n",
      ),
      "README.md": "ignored",
    });
    const plan = await planImport("acme/tools@main", { fetch, state: w.state });
    expect(plan.commit).toBe(commit);
    expect(plan.review.map((x) => [x.name, x.license, x.change])).toEqual([
      ["alpha", "MIT", "new"],
      ["beta", "Proprietary", "new"],
    ]);
    expect(plan.review[0].scripts).toEqual(["scripts/run.sh"]);
    expect(w.active()).toEqual([]); // planning records nothing
    applyImport(plan);
    const alpha = w.active().find((s) => s.name === "alpha")!;
    expect(alpha.source).toMatchObject({
      repo: "acme/tools",
      commit,
      ref: "main",
    });
    expect(loadLocal(alpha).body).toContain("Body of alpha");
    const again = await planImport("acme/tools", { fetch, state: w.state });
    expect(again.review.every((x) => x.change === "unchanged")).toBe(true);
    // A later import updates what was chosen and only lists the rest.
    removeImport("beta", w.state);
    const update = await planImport("acme/tools", { fetch, state: w.state });
    expect(update.review.map((x) => x.name)).toEqual(["alpha"]);
    expect(update.available).toEqual(["beta"]);
    const all = await planImport("acme/tools", {
      fetch,
      state: w.state,
      all: true,
    });
    expect(all.review.map((x) => x.name)).toEqual(["alpha", "beta"]);
    const gone = await planImport("acme/tools", {
      fetch: github({
        LICENSE: license,
        "skills/beta/SKILL.md": skillMd("beta", "Beta guide"),
      }),
      state: w.state,
    });
    expect(gone.items).toEqual([]);
    expect(gone.skipped).toEqual([
      { path: "alpha", reason: "not updated; the earlier copy is kept" },
    ]);
    const other = await planImport("zed/tools", {
      fetch,
      state: w.state,
      skills: ["alpha"],
    });
    expect(other.review.map((x) => x.id)).toEqual(["local/import/alpha-zed"]);
    const unlicensed = await planImport("acme/bare", {
      fetch: github({ "SKILL.md": skillMd("bare", "Unlicensed") }),
      state: w.state,
    });
    expect(unlicensed.items).toEqual([]);
    expect(unlicensed.skipped[0].reason).toContain("license");
    removeImport("acme/tools", w.state);
    expect(w.active()).toEqual([]);
    expect(existsSync(alpha.dir)).toBe(false);
    for (const bad of ["../x", "a/..", "https://evil.test/a/b", "a"])
      expect(() => parseSource(bad)).toThrow();
  } finally {
    w.cleanup();
  }
});

it("reports a skill with an oversized file instead of importing part of it", async () => {
  const w = workspace();
  try {
    const fetch = github({
      LICENSE: "MIT License\n\nPermission is hereby granted, free of charge",
      "skills/big/SKILL.md": "---\nname: big\ndescription: Big one\n---\nBody",
      "skills/big/data.bin": "x".repeat(10485761),
    });
    const plan = await planImport("acme/big", { fetch, state: w.state });
    expect(plan.items).toEqual([]);
    expect(plan.skipped).toEqual([
      { path: "skills/big", reason: "exceeds size limits" },
    ]);
  } finally {
    w.cleanup();
  }
});

it("recommends from project files", async () => {
  const w = workspace();
  try {
    put(
      join(w.repo, "package.json"),
      JSON.stringify({ dependencies: { next: "1", stripe: "1" } }),
    );
    put(
      join(w.base, ".claude/skills/stripe-webhooks/SKILL.md"),
      skillMd(
        "stripe-webhooks",
        "Stripe payments and subscriptions webhooks for our team",
      ),
    );
    w.scan();
    const result = await recommend(w.repo, w.state);
    expect(result.signals).toEqual(["next", "stripe"]);
    expect(result.collections).toEqual(["frontend", "saas"]);
    expect(result.recommendations.map((x) => x.name)).toContain(
      "stripe-webhooks",
    );
    expect(stackQueries([])).toEqual([]);
  } finally {
    w.cleanup();
  }
});

it("serves private skills through the CLI and MCP", async () => {
  const f = fake();
  const cwd = join(f.dir, "repo");
  mkdirSync(join(cwd, ".git"), { recursive: true });
  put(
    join(cwd, ".claude/skills/zebra-migration/SKILL.md"),
    skillMd("zebra-migration", "Migrate the zebra warehouse tables"),
  );
  const run = async (...args: string[]) =>
    JSON.parse(
      (
        await execa(
          process.execPath,
          [resolve("dist/cli.js"), ...args, "--json"],
          { env: f.env, cwd },
        )
      ).stdout,
    );
  const client = new Client({ name: "test", version: "1" });
  try {
    const task = "migrate the zebra warehouse tables";
    expect(
      (await run("search", task)).results.map((x: any) => x.id),
    ).not.toContain("local/project/zebra-migration");
    expect((await run("scan")).skills).toHaveLength(1);
    expect((await run("search", task)).results[0].id).toBe(
      "local/project/zebra-migration",
    );
    expect((await run("use", "zebra-migration")).body).toContain(
      "Body of zebra",
    );
    expect((await run("refresh")).total).toBe(1);
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [resolve("dist/server.js")],
        env: { ...(process.env as Record<string, string>), ...f.env },
        cwd,
      }),
    );
    const call = async (name: string, args: Record<string, unknown>) =>
      JSON.parse(
        ((await client.callTool({ name, arguments: args })) as any).content[0]
          .text,
      );
    expect((await call("find_skills", { task })).results[0].id).toBe(
      "local/project/zebra-migration",
    );
    expect(
      (await call("load_skill", { id: "local/project/zebra-migration" })).body,
    ).toContain("Body of zebra");
    expect(
      await call("skill_feedback", {
        id: "local/project/zebra-migration",
        outcome: "helped",
      }),
    ).toEqual({ saved: true });
    await run("off", "zebra-migration");
    expect(
      (await run("search", task)).results.map((x: any) => x.id),
    ).not.toContain("local/project/zebra-migration");
  } finally {
    await client.close();
    f.cleanup();
  }
}, 60000);
