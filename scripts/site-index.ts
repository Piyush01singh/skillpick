// Extracts the browser playground's index from a built catalog.
//   pnpm exec tsx scripts/site-index.ts [catalog-directory]
// Only names, descriptions and provenance of skills whose license permits
// redistribution are copied. Guide bodies never leave the catalog.
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { REDISTRIBUTABLE } from "./site-config";

export interface CatalogSkill {
  id: string;
  name: string;
  description: string;
  tier: string;
  link_only?: boolean;
  license: string;
  category: string;
  has_scripts: boolean;
  source: { repo: string; path: string; commit: string };
}

export const redistributable = (s: CatalogSkill) =>
  !s.link_only &&
  (s.tier === "standard" || s.tier === "caution") &&
  REDISTRIBUTABLE.includes(s.license);

const LIMIT = 500;
export const clip = (text: string) => {
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= LIMIT) return flat;
  return flat.slice(0, flat.lastIndexOf(" ", LIMIT)) + " …";
};
// Translated copies of a guide would only crowd out the English original.
const mostlyLatin = (text: string) =>
  (text.match(/[^\x20-\x7e\u2010-\u2027]/g)?.length ?? 0) < text.length * 0.02;

export function buildIndex(skills: CatalogSkill[]) {
  // One entry per repository and name: translations and editor specific
  // copies of a guide would only crowd the results. Ids without a hash suffix
  // sort first, which keeps the original.
  const names = new Set<string>();
  const picked = skills
    .filter((s) => redistributable(s) && mostlyLatin(s.description))
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .filter((s) => {
      const key = s.source.repo + " " + s.name;
      return !names.has(key) && !!names.add(key);
    });
  const repos: [string, string][] = [];
  const rows = picked.map((s) => {
    let repo = repos.findIndex(
      ([name, commit]) => name === s.source.repo && commit === s.source.commit,
    );
    if (repo < 0) repo = repos.push([s.source.repo, s.source.commit]) - 1;
    return [
      s.id.slice(s.source.repo.length + 1),
      s.name,
      clip(s.description),
      repo,
      s.source.path,
      s.license,
      (s.has_scripts ? 1 : 0) | (s.tier === "caution" ? 2 : 0),
    ];
  });
  return { schema: 1, catalog: skills.length, repos, skills: rows };
}

export const serialize = (index: ReturnType<typeof buildIndex>) =>
  "{" +
  `"schema":1,"catalog":${index.catalog},\n` +
  `"repos":${JSON.stringify(index.repos)},\n` +
  `"skills":[\n${index.skills.map((row) => JSON.stringify(row)).join(",\n")}\n]}\n`;

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const directory = resolve(process.argv[2] ?? "catalog/build");
  const { skills } = JSON.parse(
    readFileSync(join(directory, "catalog.json"), "utf8"),
  );
  const index = buildIndex(skills);
  writeFileSync("site/search-index.json", serialize(index));
  console.log(
    `Indexed ${index.skills.length} of ${skills.length} skills from ${index.repos.length} repositories.`,
  );
}
