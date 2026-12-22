import { z } from "zod";
import { catalogAgents, id } from "./schema";
// The strict schema is the whole allowlist. There is no free-text field.
export const event = z
  .object({
    install_id: z.string().uuid(),
    agent: z.enum([...catalogAgents, "unknown"]),
    os: z.enum(["win32", "darwin", "linux"]),
    version: z
      .string()
      .max(32)
      .regex(/^\d{1,4}\.\d{1,4}\.\d{1,4}(-(alpha|beta|preview|rc)\.\d{1,4})?$/),
    // Absent for skills outside the public catalog.
    skill_id: id.and(z.string().max(200)).optional(),
    action: z.enum([
      "find",
      "feedback",
      "load",
      "first_search",
      "setup_start",
      "setup",
      "failure",
    ]),
    stage: z.enum(["setup", "search", "load"]).optional(),
    outcome: z.enum(["helped", "not_helpful", "wrong_skill", "unknown"]),
    engine: z.enum(["cache", "keyword-only", "hybrid", "unknown"]),
    latency_ms: z.number().int().min(0).max(600000),
    // UTC days since 1970. Older clients omit it.
    day: z.number().int().min(0).max(1000000).optional(),
  })
  .strict()
  .refine((e) => (e.action === "failure") === !!e.stage)
  .refine(
    (e) => !e.skill_id || ["find", "feedback", "load"].includes(e.action),
  );
export type Event = z.infer<typeof event>;
export const batch = event
  .array()
  .min(1)
  .max(100)
  .refine((rows) => rows.every((r) => r.install_id === rows[0].install_id));
