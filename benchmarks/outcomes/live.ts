// Explicit opt-in only. Uses the caller's authenticated Codex CLI.
import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { gradeReport } from "./grade-live";
import { execa } from "execa";
import { guides, tasks, records, extra } from "./fixtures";
import { activeSkills, scanLocal } from "../../packages/core/src/local";
const cases = [0, 1, 2, 3, 4, 5];
const modes = ["none", "routed", "supplied"] as const;
const [flag, condition = "all", count = "6"] = process.argv.slice(2);
assert(
  flag === "--run" &&
    [...modes, "all"].includes(condition) &&
    /^[1-6]$/.test(count),
  "Use --run [all|none|routed|supplied] [1..6]",
);
const index = resolve("catalog/build");
const app = resolve("dist/server.js");
const bridge = resolve("benchmarks/outcomes/live-bridge.mjs");
for (const i of cases.slice(0, +count)) {
  const t = tasks[i];
  const target = "local/project/" + t.reference;
  const labels = ["J7", "Q3", "V9"];
  const codes = {
    paid: labels[i % 3],
    pending: labels[(i + 1) % 3],
    refund: labels[(i + 2) % 3],
    all: "all",
  };
  const rows = [...records, ...extra].map(
    ([region, method, channel, status, amount]) => [
      region,
      method,
      channel,
      codes[status],
      amount,
    ],
  );
  const base = mkdtempSync(join(tmpdir(), "skillpick-trial-"));
  const cwd = join(base, "project"),
    client = join(base, "client"),
    state = join(base, ".skillpick");
  try {
    mkdirSync(client);
    mkdirSync(join(cwd, ".git"), { recursive: true });
    mkdirSync(join(state, "versions"), { recursive: true });
    writeFileSync(join(state, "current"), "local");
    symlinkSync(index, join(state, "versions/local"), "junction");
    let supplied = "";
    for (const [name, description, group, measure, include] of guides) {
      const folder = join(cwd, ".agents/skills", name);
      mkdirSync(folder, { recursive: true });
      const body =
        "Report spec " +
        JSON.stringify({ group, measure, include: codes[include] });
      if (name === t.reference) supplied = body;
      writeFileSync(
        join(folder, "SKILL.md"),
        [
          "---",
          "name: " + name,
          "description: " + description,
          "---",
          body,
          "",
        ].join("\n"),
      );
    }
    scanLocal({ base, state, cwd, env: {} });
    const ids = activeSkills(cwd, state, base).map((s) => s.id);
    assert(ids.includes(target) && ids.length === guides.length);
    const config = join(base, "bridge.json"),
      log = join(base, "tools.jsonl");
    writeFileSync(
      config,
      JSON.stringify({ entry: app, cwd, base, ids, log, host: "codex" }),
    );
    for (const mode of modes) {
      if (condition !== "all" && mode !== condition) continue;
      writeFileSync(log, "");
      const prompt = [
        "Return only one JSON object mapping each nonempty group to the numeric total. Use exact lowercase group values. Our internal report rules determine which status to include. If the status rule cannot be established return {}. Do not guess.",
        "Request: " +
          t.prompts[i % 2] +
          ". Output columns: " +
          t.columns.join(", ") +
          ".",
        "Rows in order [region,method,channel,status,amount]: " +
          JSON.stringify(rows),
        mode === "supplied"
          ? supplied
          : mode === "routed"
            ? "Skillpick is available for finding and loading local/project report guides. Only returned local/project guides can be loaded."
            : "",
      ].join("\n");
      const start = performance.now();

      const args = [
        "exec",
        "--ignore-user-config",
        "--skip-git-repo-check",
        "--ephemeral",
        "--sandbox",
        "read-only",
        "--json",
        "-c",
        "features.shell_tool=false",
        "-c",
        'model_reasoning_effort="low"',
        ...(mode === "routed"
          ? [
              "-c",
              "mcp_servers.skillpick.command=" +
                JSON.stringify(process.execPath),
              "-c",
              "mcp_servers.skillpick.args=" + JSON.stringify([bridge, config]),
              "-c",
              "mcp_servers.skillpick.required=true",
            ]
          : []),
        "-",
      ];
      const response = await execa("codex", args, {
        cwd: client,
        input: prompt,
        timeout: 90000,
        reject: false,
      });
      if (response.exitCode !== 0)
        throw Error(
          "Codex execution failed: " +
            (response.timedOut ? "timeout" : response.exitCode),
        );
      const stream = response.stdout
        .trim()
        .split(/\r?\n/)
        .map((line) => JSON.parse(line));
      assert(
        !stream.some(
          (e) =>
            e.item?.type === "command_execution" ||
            e.item?.type === "file_change",
        ),
        "unexpected tool",
      );
      const message = stream
        .filter(
          (e) =>
            e.item?.type === "agent_message" && e.type === "item.completed",
        )
        .at(-1)?.item.text;
      const usage = stream.find((e) => e.type === "turn.completed")?.usage;
      assert(typeof message === "string" && usage, "Incomplete Codex turn");
      const events = readFileSync(log, "utf8")
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line));
      const searches = events.filter((e) => e.picks);
      console.log(
        JSON.stringify({
          i,
          mode,
          ...gradeReport(message, t.extended),
          searches: searches.length,
          first: searches[0]?.picks[0] === target,
          loads: events.filter((e) => e.load).length,
          loaded: events.some((e) => e.load === target),
          ms: Math.round(performance.now() - start),
          tokens: usage.output_tokens,
          input: usage.input_tokens,
        }),
      );
    }
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
}
