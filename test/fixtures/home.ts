import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { atomic } from "../../packages/core/src/store";
import { fixtures, body } from "./catalog";
export function fake() {
  const dir = mkdtempSync(join(tmpdir(), "skp ü ")),
    home = join(dir, ".skillpick"),
    root = join(home, "versions/fixture");
  atomic(join(home, "current"), "fixture");
  atomic(
    join(root, "catalog.json"),
    JSON.stringify({
      schema: 1,
      skills: fixtures,
      tools: [],
      core: fixtures.slice(0, 8).map((s) => s.id),
    }),
  );
  for (const s of fixtures)
    atomic(join(root, "skills", s.id, "SKILL.md"), body);
  return {
    dir,
    home,
    root,
    // The folder variables matter as much as HOME: several assistants keep
    // their settings in them, and a real value would point at this machine.
    env: {
      HOME: dir,
      USERPROFILE: dir,
      CODEX_HOME: join(dir, ".codex"),
      CLAUDE_CONFIG_DIR: join(dir, ".claude"),
      APPDATA: join(dir, "AppData/Roaming"),
      LOCALAPPDATA: join(dir, "AppData/Local"),
      XDG_CONFIG_HOME: join(dir, ".config"),
    },
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}
