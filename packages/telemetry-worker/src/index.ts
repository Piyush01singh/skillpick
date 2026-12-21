import { batch } from "../../core/src/event";
interface Env {
  DB: {
    prepare(sql: string): {
      bind(...args: (string | number)[]): {
        first(): Promise<unknown>;
        run(): Promise<unknown>;
      };
    };
  };
  RETENTION_DAYS?: string;
}
// One row per installation per received day. Later batches that day are
// appended until the row holds maxEvents.
const maxEvents = 500;
const insert = `INSERT INTO batches (install_id, day, events) VALUES (?, ?, ?)
ON CONFLICT (install_id, day) DO UPDATE SET events = (
  SELECT json_group_array(json(value)) FROM (
    SELECT value FROM json_each(batches.events)
    UNION ALL
    SELECT value FROM json_each(excluded.events)
  )
)
WHERE json_array_length(batches.events) + json_array_length(excluded.events) <= ${maxEvents}
RETURNING day`;
const utcDay = () => Math.floor(Date.now() / 86400000);

export default {
  async fetch(request: Request, env: Env) {
    if (request.method !== "POST") return new Response(null, { status: 405 });
    if (Number(request.headers.get("content-length")) > 65536)
      return new Response(null, { status: 413 });
    const raw = await request.text();
    if (raw.length > 65536) return new Response(null, { status: 413 });
    let rows;
    try {
      rows = batch.parse(JSON.parse(raw));
    } catch {
      return new Response(null, { status: 400 });
    }
    const today = utcDay();
    // Reports trust the stored day, so replace missing or implausible ones.
    const stored = rows.map((r) => ({
      ...r,
      day:
        r.day !== undefined && r.day <= today && r.day >= today - 31
          ? r.day
          : today,
    }));
    const saved = await env.DB.prepare(insert)
      .bind(rows[0].install_id, today, JSON.stringify(stored))
      .first();
    return new Response(null, { status: saved ? 204 : 429 });
  },
  // Daily cron trigger. See wrangler.toml.
  async scheduled(_controller: unknown, env: Env) {
    const configured = Number(env.RETENTION_DAYS);
    const days =
      Number.isInteger(configured) && configured >= 1 && configured <= 400
        ? configured
        : 90;
    await env.DB.prepare("DELETE FROM batches WHERE day < ?")
      .bind(utcDay() - days)
      .run();
  },
};
