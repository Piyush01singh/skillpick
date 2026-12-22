import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import worker from "../packages/telemetry-worker/src";

// node:sqlite stands in for D1. It exists from Node 22.
const sqlite = process.getBuiltinModule?.("node:sqlite");
const at = 86400000;
const read = (name: string) =>
  readFileSync("packages/telemetry-worker/" + name, "utf8");
const install = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const row = (n: number, action: string, day: number, extra = {}) => ({
  install_id: install(n),
  agent: "codex",
  os: "linux",
  version: "1.0.0",
  action,
  outcome: "unknown",
  engine: "keyword-only",
  latency_ms: 1,
  day,
  ...extra,
});

function d1() {
  const db = new sqlite!.DatabaseSync(":memory:");
  db.exec(read("schema.sql"));
  const env = {
    DB: {
      prepare: (sql: string) => ({
        bind: (...args: (string | number)[]) => ({
          first: async () => db.prepare(sql).get(...args) ?? null,
          run: async () => db.prepare(sql).run(...args),
        }),
      }),
    },
  } as { DB: any; RETENTION_DAYS?: string };
  return { db, env };
}
const post = (env: any, body: unknown) =>
  worker.fetch(
    new Request("https://example.invalid", {
      method: "POST",
      body: JSON.stringify(body),
    }),
    env,
  );

it.skipIf(!sqlite)("merges same-day batches up to a cap", async () => {
  const { db, env } = d1();
  const today = Math.floor(Date.now() / at);
  expect((await post(env, [row(1, "setup_start", today)])).status).toBe(204);
  expect((await post(env, [row(1, "setup", today)])).status).toBe(204);
  const stored = db.prepare("SELECT events FROM batches").all();
  expect(stored).toHaveLength(1);
  expect(
    JSON.parse(stored[0].events as string).map((e: any) => e.action),
  ).toEqual(["setup_start", "setup"]);
  const full = Array.from({ length: 100 }, () => row(1, "load", today));
  for (let i = 0; i < 4; i++) await post(env, full);
  expect((await post(env, full)).status).toBe(429);
});

it.skipIf(!sqlite)("replaces implausible event days", async () => {
  const { db, env } = d1();
  const today = Math.floor(Date.now() / at);
  await post(env, [row(1, "load", 5), row(1, "load", today + 9)]);
  const [{ events }] = db.prepare("SELECT events FROM batches").all();
  expect(JSON.parse(events as string).map((e: any) => e.day)).toEqual([
    today,
    today,
  ]);
});

it.skipIf(!sqlite)("deletes batches past retention on schedule", async () => {
  const { db, env } = d1();
  const today = Math.floor(Date.now() / at);
  const add = db.prepare("INSERT INTO batches VALUES (?, ?, '[]')");
  for (const age of [0, 30, 90, 91, 400]) add.run(install(1), today - age);
  const left = () =>
    db
      .prepare("SELECT day FROM batches ORDER BY day DESC")
      .all()
      .map((r) => today - Number(r.day));
  await worker.scheduled({}, env);
  expect(left()).toEqual([0, 30, 90]);
  await worker.scheduled({}, { ...env, RETENTION_DAYS: "7" });
  expect(left()).toEqual([0]);
  // A bad setting falls back to 90 days instead of wiping the table.
  add.run(install(1), today - 30);
  await worker.scheduled({}, { ...env, RETENTION_DAYS: "-1" });
  expect(left()).toEqual([0, 30]);
});

it.skipIf(!sqlite)("reports each metric with its denominator", async () => {
  const { db } = d1();
  const today = 20000;
  const add = db.prepare("INSERT INTO batches VALUES (?, ?, ?)");
  const save = (n: number, events: ReturnType<typeof row>[]) =>
    add.run(install(n), events[0].day, JSON.stringify(events));
  const start = today - 20;
  save(1, [
    row(1, "setup_start", start),
    row(1, "setup", start),
    row(1, "first_search", start),
    row(1, "find", start),
  ]);
  save(1, [row(1, "load", today - 13, { skill_id: "a/b/c" })]);
  save(2, [
    row(2, "setup_start", start),
    row(2, "failure", start, { stage: "setup" }),
  ]);
  save(3, [row(3, "find", today - 1)]);
  const reports = read("reports.sql")
    .replaceAll("CAST(unixepoch('now') / 86400 AS INTEGER)", String(today))
    .split(";")
    .filter((s) => /\bSELECT\b/.test(s));
  const out = Object.fromEntries(
    reports.map((sql) => {
      const found = db.prepare(sql).all() as any[];
      return [found[0].report, found];
    }),
  );
  expect(out.setup_completion[0]).toMatchObject({
    started: 2,
    completed: 1,
    failed: 1,
    rate: 0.5,
  });
  expect(out.first_search[0]).toMatchObject({
    installations: 3,
    searched: 2,
    rate: 0.667,
  });
  expect(out.weekly_active[0]).toMatchObject({
    weekly_active_installations: 1,
  });
  expect(out.retention_7d[0]).toMatchObject({
    cohort: 2,
    returned_days_1_to_7: 1,
    active_on_day_7: 1,
    rate: 0.5,
  });
  expect(out.skill_loads[0]).toMatchObject({
    skill_id: "a/b/c",
    loads: 1,
    installations: 1,
  });
  expect(out.failures[0]).toMatchObject({
    stage: "setup",
    failures: 1,
    installations: 1,
  });
});
