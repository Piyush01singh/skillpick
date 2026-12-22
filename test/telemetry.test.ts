import { it, expect, vi } from "vitest";
import { readFileSync } from "node:fs";
import { signed } from "./fixtures/signed";
import { record, telemetry, day } from "../packages/core/src/telemetry";
import { event, type Event } from "../packages/core/src/event";
import { version } from "../package.json";
import worker from "../packages/telemetry-worker/src";

const url = "https://example.invalid";
const rows = (dir: string) => telemetry("show", dir) as Event[];
function setup() {
  const f = signed();
  const fetch = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response(null, { status: 204 }));
  return {
    ...f,
    fetch,
    sent: (n: number) =>
      JSON.parse(fetch.mock.calls[n][1]!.body as string) as Event[],
    done: () => {
      fetch.mockRestore();
      f.cleanup();
    },
  };
}

it("collects and sends nothing until the user opts in", async () => {
  const t = setup();
  try {
    expect(telemetry("status", t.home)).toBe("off");
    await record({ action: "find", skill_id: t.skill }, t.home, day, url);
    await record({ action: "setup" }, t.home, day * 3, url);
    expect(rows(t.home)).toEqual([]);
    expect(t.fetch).not.toHaveBeenCalled();
  } finally {
    t.done();
  }
});

it("reports the package version, the day and the first successful search", async () => {
  const t = setup();
  try {
    telemetry("on", t.home);
    await record({ action: "find", skill_id: t.skill }, t.home, day * 5, url);
    expect(t.sent(0).map((r) => r.action)).toEqual(["find", "first_search"]);
    expect(t.sent(0)[0]).toMatchObject({
      version,
      day: 5,
      skill_id: t.skill,
    });
    expect(t.sent(0)[1].skill_id).toBeUndefined();
    expect(rows(t.home)).toEqual([]);
    await record(
      { action: "find", skill_id: t.skill },
      t.home,
      day * 5 + 1,
      url,
    );
    expect(rows(t.home).map((r) => r.action)).toEqual(["find"]);
    expect(t.fetch).toHaveBeenCalledOnce();
    await record(
      { action: "load", skill_id: t.skill },
      t.home,
      day * 6 + 2,
      url,
    );
    expect(t.sent(1).map((r) => r.action)).toEqual(["find", "load"]);
  } finally {
    t.done();
  }
});

it("sends setup milestones without waiting a day", async () => {
  const t = setup();
  try {
    telemetry("on", t.home);
    await record({ action: "setup_start" }, t.home, day, url);
    await record({ action: "setup" }, t.home, day + 1, url);
    await record({ action: "failure", stage: "setup" }, t.home, day + 2, url);
    await record({ action: "failure", stage: "search" }, t.home, day + 3, url);
    expect(t.fetch).toHaveBeenCalledTimes(3);
    expect(rows(t.home).map((r) => r.stage)).toEqual(["search"]);
  } finally {
    t.done();
  }
});

it("drops ids outside the signed public catalog", async () => {
  const t = setup();
  try {
    telemetry("on", t.home);
    const secret = "acme-private/internal/payroll";
    await record({ action: "load", skill_id: secret }, t.home, day, url);
    expect(t.sent(0)[0].action).toBe("load");
    expect(t.sent(0)[0].skill_id).toBeUndefined();
    expect(JSON.stringify(t.fetch.mock.calls)).not.toContain("payroll");
    // An unsigned or edited catalog vouches for nothing.
    const fs = await import("node:fs");
    fs.writeFileSync(
      t.root + "/catalog.json",
      readFileSync(t.root + "/catalog.json", "utf8") + " ",
    );
    vi.resetModules();
    const fresh = await import("../packages/core/src/telemetry");
    await fresh.record(
      { action: "load", skill_id: t.skill },
      t.home,
      day * 3,
      url,
    );
    expect(t.sent(1)[0].skill_id).toBeUndefined();
  } finally {
    t.done();
  }
});

it("copies no field the caller adds by mistake", async () => {
  const t = setup();
  try {
    telemetry("on", t.home);
    await record(
      { action: "find", task: "SECRET-PROMPT", path: "C:/SECRET" } as any,
      t.home,
      day,
      url,
    );
    expect(t.sent(0).length).toBe(2);
    expect(JSON.stringify(t.fetch.mock.calls)).not.toContain("SECRET");
  } finally {
    t.done();
  }
});

it("lets users delete the queue and revoke consent", async () => {
  const t = setup();
  try {
    telemetry("on", t.home);
    await record({ action: "find" }, t.home, day);
    const id = rows(t.home)[0].install_id;
    telemetry("delete", t.home);
    expect(rows(t.home)).toEqual([]);
    expect(telemetry("status", t.home)).toBe("on");
    await record({ action: "find" }, t.home, day);
    expect(rows(t.home)[0].install_id).toBe(id);
    telemetry("off", t.home);
    expect(rows(t.home)).toEqual([]);
    telemetry("on", t.home);
    await record({ action: "find" }, t.home, day);
    expect(rows(t.home)[0].install_id).not.toBe(id);
    expect(rows(t.home).map((r) => r.action)).toContain("first_search");
  } finally {
    t.done();
  }
});

it("expires queued events after 30 days and skips damaged lines", async () => {
  const t = setup();
  try {
    telemetry("on", t.home);
    await record({ action: "load" }, t.home, day);
    const fs = await import("node:fs");
    fs.appendFileSync(t.home + "/pending.jsonl", "{broken\n");
    expect(rows(t.home)).toHaveLength(1);
    await record({ action: "load" }, t.home, day * 40);
    expect(rows(t.home).map((r) => r.day)).toEqual([40]);
  } finally {
    t.done();
  }
});

it("keeps the queue when delivery fails and keeps events recorded meanwhile", async () => {
  const t = setup();
  try {
    telemetry("on", t.home);
    t.fetch.mockRejectedValueOnce(Error("offline"));
    await record({ action: "load" }, t.home, day, url);
    expect(rows(t.home)).toHaveLength(1);
    let release!: (r: Response) => void;
    t.fetch.mockReturnValueOnce(new Promise((r) => (release = r)));
    const sending = record({ action: "load" }, t.home, day * 3, url);
    await record({ action: "load" }, t.home, day * 3 + 1, url);
    release(new Response(null, { status: 204 }));
    await sending;
    expect(rows(t.home)).toHaveLength(1);
  } finally {
    t.done();
  }
});

it("only sends to HTTPS or to this machine", async () => {
  const t = setup();
  try {
    telemetry("on", t.home);
    await record({ action: "load" }, t.home, day, "http://example.invalid");
    expect(t.fetch).not.toHaveBeenCalled();
    await record({ action: "load" }, t.home, day, "http://127.0.0.1:9/");
    expect(t.fetch).toHaveBeenCalledOnce();
  } finally {
    t.done();
  }
});

it("validates events strictly and still accepts the earlier shape", () => {
  const base = {
    install_id: "6f1f8a53-58c4-4a5c-9c7e-0d0f3b5a0c11",
    agent: "codex",
    os: "linux",
    version: "1.0.0",
    skill_id: "a/b/c",
    action: "find",
    outcome: "unknown",
    engine: "hybrid",
    latency_ms: 3,
  };
  const ok = (x: object) => event.safeParse({ ...base, ...x }).success;
  expect(ok({})).toBe(true);
  expect(ok({ version: "1.0.0-preview.4", day: 20000 })).toBe(true);
  expect(ok({ version: "my project" })).toBe(false);
  expect(ok({ task: "fix login" })).toBe(false);
  expect(ok({ action: "failure", stage: "load", skill_id: undefined })).toBe(
    true,
  );
  expect(ok({ action: "failure", skill_id: undefined })).toBe(false);
  expect(ok({ action: "setup" })).toBe(false);
  expect(ok({ stage: "load" })).toBe(false);
});

it("rejects unexpected fields at the worker", async () => {
  const env = {
    DB: {
      prepare: () => ({
        bind: () => ({ first: async () => ({ day: 1 }), run: async () => 0 }),
      }),
    },
  };
  const post = async (body: string, method = "POST") =>
    (
      await worker.fetch(
        new Request(url, { method, ...(method === "POST" ? { body } : {}) }),
        env,
      )
    ).status;
  expect(await post('[{"task":"x"}]')).toBe(400);
  expect(await post("x".repeat(70000))).toBe(413);
  expect(await post("", "GET")).toBe(405);
});
