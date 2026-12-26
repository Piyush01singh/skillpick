import assert from "node:assert/strict";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { encode } from "gpt-tokenizer";
import { scanLocal, activeSkills } from "../../packages/core/src/local";
import { guides, tasks, unrelated } from "./fixtures";
import { parseRecipe, choose, verify, compatible as fits } from "./worker";
import { checkTrainingOverlap } from "../independence";

checkTrainingOverlap(
  [...tasks.flatMap((t) => t.prompts), ...unrelated].map((task) => ({ task })),
);
for (const host of ["codex", "claude-code"]) {
  const base = mkdtempSync(join(tmpdir(), "skillpick-outcomes-")),
    state = join(base, ".skillpick"),
    cwd = join(base, "project");
  const client = new Client({ name: "report-evaluation", version: "1" });
  try {
    mkdirSync(join(state, "versions"), { recursive: true });
    writeFileSync(join(state, "current"), "local");
    symlinkSync(
      resolve("catalog/build"),
      join(state, "versions/local"),
      "junction",
    );
    mkdirSync(join(cwd, ".git"), { recursive: true });
    for (const [name, description, group, measure, include] of guides) {
      const dir = join(cwd, ".agents/skills", name);
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "SKILL.md"),
        [
          "---",
          "name: " + name,
          "description: " + description,
          "---",
          "Report spec " + JSON.stringify({ group, measure, include }),
          "",
        ].join("\n"),
      );
    }
    scanLocal({ base, state, cwd, env: {} });
    const library = activeSkills(cwd, state, base);
    assert.equal(library.length, guides.length);
    const allowed = new Set(library.map((s) => s.id));
    await client.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [resolve("dist/server.js"), host],
        cwd,
        env: { HOME: base, USERPROFILE: base },
      }),
    );
    async function call(name: string, args: Record<string, string>) {
      const reply = await client.callTool({ name, arguments: args });
      assert(!reply.isError);
      const text = (reply.content as { text: string }[])[0].text;
      return { data: JSON.parse(text), tokens: encode(text).length };
    }
    async function find(task: string) {
      const { data, tokens } = await call("find_skills", { task });
      assert.equal(data.engine, "hybrid");
      return {
        ids: data.results.map((r: { id: string }) => r.id) as string[],
        tokens,
      };
    }
    async function load(id: string) {
      assert(allowed.has(id));
      const { data, tokens } = await call("load_skill", { id });
      const spec = parseRecipe(data.body);
      assert(spec);
      return { spec, tokens };
    }
    const stats = () => ({ passed: 0, loads: 0, tokens: 0 });
    const result = {
      none: stats(),
      first: stats(),
      checkedFirst: stats(),
      compatible: stats(),
      supplied: stats(),
    };
    let n = 0,
      strict = 0,
      topThree = 0,
      wins = 0,
      losses = 0,
      negativeHits = 0,
      negativeFirst = 0;
    const start = performance.now();
    for (const { reference, columns, expected, extended, prompts } of tasks) {
      const target = library.find((s) => s.name === reference)!.id;
      for (const task of prompts) {
        n++;
        const { ids, tokens } = await find(task);
        strict += +(ids[0] === target);
        topThree += +ids.includes(target);
        const pass = (spec: ReturnType<typeof parseRecipe>) =>
          verify(spec ?? choose(columns, []), columns, expected, extended);
        result.none.passed += +pass(undefined);
        // Share the same observed reply. Charge each strategy for its own reads.
        const supplied = await load(target);
        result.supplied.loads++;
        result.supplied.tokens += supplied.tokens;
        result.supplied.passed += +pass(supplied.spec);
        result.first.tokens += tokens;
        result.checkedFirst.tokens += tokens;
        result.compatible.tokens += tokens;
        let first, compatible;
        for (const [i, id] of ids.entries()) {
          if (!allowed.has(id)) continue;
          const { spec, tokens: cost } = await load(id);
          if (i === 0) {
            first = spec;
            result.first.loads++;
            result.first.tokens += cost;
            result.checkedFirst.tokens += cost;
            result.checkedFirst.loads++;
          }
          result.compatible.loads++;
          result.compatible.tokens += cost;
          if (fits(columns, spec)) {
            compatible = spec;
            break;
          }
        }
        const a = pass(first),
          b = pass(compatible);
        result.first.passed += +a;
        result.checkedFirst.passed += +pass(choose(columns, [first]));
        result.compatible.passed += +b;
        wins += +(!a && b);
        losses += +(a && !b);
      }
    }
    for (const task of unrelated) {
      const { ids } = await find(task);
      negativeHits += +ids.some((id) => allowed.has(id));
      negativeFirst += +allowed.has(ids[0]);
    }
    console.log(
      JSON.stringify({
        host,
        n,
        strict,
        topThree,
        result,
        wins,
        losses,
        negatives: unrelated.length,
        negativeHits,
        negativeFirst,
        elapsedMs: Math.round(performance.now() - start),
      }),
    );
    assert.equal(result.supplied.passed, n);
  } finally {
    await client.close();
    rmSync(base, { recursive: true, force: true });
  }
}
