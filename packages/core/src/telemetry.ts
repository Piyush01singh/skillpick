import { createHash, randomUUID } from "node:crypto";
import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { lockSync } from "proper-lockfile";
import { version } from "../../../package.json";
import { event, type Event } from "./event";
import { catalogAgent, type Agent } from "./schema";
import { home, atomic, read } from "./store";
export const day = 86400000;
const queueDays = 30;

function queued(path: string) {
  if (!existsSync(path)) return [];
  return read(path)
    .split("\n")
    .flatMap((line) => {
      try {
        const row = event.safeParse(JSON.parse(line));
        return row.success ? [row.data] : [];
      } catch {
        return [];
      }
    });
}
function save(path: string, rows: Event[]) {
  if (!rows.length) rmSync(path, { force: true });
  else atomic(path, rows.map((row) => JSON.stringify(row)).join("\n") + "\n");
}

export function telemetry(action: string, dir = home) {
  const flag = join(dir, "telemetry"),
    path = join(dir, "pending.jsonl");
  if (action === "on" || action === "off") {
    atomic(flag, action);
    if (action === "off")
      for (const name of [
        "pending.jsonl",
        "install-id",
        "last-sent",
        "first-search",
      ])
        rmSync(join(dir, name), { force: true });
  } else if (action === "delete") rmSync(path, { force: true });
  else if (action === "show") return queued(path);
  else if (action !== "status")
    throw Error("Use telemetry on, off, status, show or delete");
  return existsSync(flag) ? read(flag) : "off";
}

// Skill IDs leave this machine only when the active signed catalog lists them.
// Private, local and imported skills are never in that file.
const catalogs = new Map<string, Set<string>>();
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
function publicSkill(dir: string, id: string) {
  try {
    const name = read(join(dir, "current")).trim();
    if (!/^[a-f0-9]{64}$/.test(name)) return false;
    const root = join(dir, "versions", name);
    let ids = catalogs.get(root);
    if (!ids) {
      const manifest = read(join(root, "manifest.json")),
        catalog = read(join(root, "catalog.json"));
      const files: { path: string; sha256: string }[] =
        JSON.parse(manifest).files;
      if (
        sha(manifest) !== name ||
        sha(catalog) !== files.find((f) => f.path === "catalog.json")?.sha256
      )
        return false;
      ids = new Set(
        JSON.parse(catalog).skills.map((s: { id: string }) => s.id),
      );
      catalogs.set(root, ids!);
    }
    return ids!.has(id);
  } catch {
    return false;
  }
}

function allowedEndpoint(endpoint: string | undefined) {
  if (!endpoint) return false;
  const url = new URL(endpoint);
  return (
    url.protocol === "https:" ||
    (url.protocol === "http:" &&
      ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname))
  );
}

export type Activity = Pick<Event, "action"> &
  Partial<
    Pick<Event, "skill_id" | "stage" | "outcome" | "engine" | "latency_ms">
  > & { agent?: Agent | "unknown" };

export async function record(
  data: Activity,
  dir = home,
  now = Date.now(),
  endpoint = process.env.SKILLPICK_TELEMETRY_URL,
) {
  try {
    if (telemetry("status", dir) !== "on") return;
    const lock = () =>
      lockSync(dir, { lockfilePath: join(dir, "telemetry.lock") });
    const id = join(dir, "install-id"),
      last = join(dir, "last-sent"),
      marker = join(dir, "first-search"),
      path = join(dir, "pending.jsonl");
    let rows: Event[];
    let unlock = lock();
    try {
      if (telemetry("status", dir) !== "on") return;
      if (!existsSync(id)) atomic(id, randomUUID());
      const today = Math.floor(now / day);
      // Fields are copied one by one so nothing else a caller holds is stored.
      const build = (a: Activity) =>
        event.parse({
          install_id: read(id),
          os: process.platform,
          version,
          day: today,
          action: a.action,
          stage: a.stage,
          skill_id:
            a.skill_id && publicSkill(dir, a.skill_id) ? a.skill_id : undefined,
          // Assistants the collector does not list are counted as unknown.
          agent: catalogAgent.safeParse(a.agent).data ?? "unknown",
          outcome: a.outcome ?? "unknown",
          engine: a.engine ?? "unknown",
          latency_ms: Math.min(600000, Math.max(0, a.latency_ms ?? 0)),
        });
      const added = [build(data)];
      if (data.action === "find" && !existsSync(marker))
        added.push(
          build({ ...data, action: "first_search", skill_id: undefined }),
        );
      rows = [...queued(path), ...added]
        .filter((r) => today - (r.day ?? today) <= queueDays)
        .slice(-100);
      save(path, rows);
      if (added.length > 1) atomic(marker, String(today));
      // Setup and first-search results cannot wait for a later day. A user
      // who never returns would otherwise be missing from those figures.
      const milestone = added.some(
        (r) =>
          r.action === "setup" ||
          r.action === "first_search" ||
          r.stage === "setup",
      );
      if (
        !allowedEndpoint(endpoint) ||
        (!milestone && existsSync(last) && now - Number(read(last)) < day)
      )
        return;
      atomic(last, String(now));
    } finally {
      unlock();
    }
    // The lock is released so events recorded during a slow request are kept.
    const response = await fetch(endpoint!, {
      method: "POST",
      redirect: "error",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(rows),
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return;
    unlock = lock();
    try {
      const sent = rows.map((r) => JSON.stringify(r));
      save(
        path,
        queued(path).filter((r) => {
          const i = sent.indexOf(JSON.stringify(r));
          if (i < 0) return true;
          sent.splice(i, 1);
          return false;
        }),
      );
    } finally {
      unlock();
    }
  } catch {
    return;
  }
}
