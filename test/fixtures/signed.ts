import { index, sha } from "../../packages/core/src/router";
import { atomic } from "../../packages/core/src/store";
import { fixtures, body } from "./catalog";
import { join } from "node:path";
import { fake } from "./home";

// A catalog laid out like an activated release: the directory is named after
// the manifest digest, which lists the digest of catalog.json.
export function signed() {
  const f = fake();
  const files = {
    "catalog.json": JSON.stringify({
      schema: 1,
      skills: fixtures,
      tools: [],
      core: fixtures.slice(0, 8).map((s) => s.id),
    }),
    "bm25.json": JSON.stringify(index(fixtures)),
    "vectors.f32": "",
  };
  const manifest = JSON.stringify({
    files: Object.entries(files).map(([path, data]) => ({
      path,
      sha256: sha(data),
      bytes: Buffer.byteLength(data),
    })),
  });
  const id = sha(manifest),
    root = join(f.home, "versions", id);
  for (const [path, data] of Object.entries(files))
    atomic(join(root, path), data);
  atomic(join(root, "manifest.json"), manifest);
  for (const s of fixtures)
    atomic(join(root, "skills", s.id, "SKILL.md"), body);
  atomic(join(f.home, "current"), id);
  return { ...f, root, skill: fixtures[0].id };
}
