import { describe, expect, it } from "vitest";
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  copyFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, posix } from "node:path";
import { ORIGIN, PUBLISHED_VERSION } from "../scripts/site-config";
import {
  COLLECTIONS,
  SECTIONS,
  readCollections,
  renderSite,
} from "../scripts/site-pages";

const text = (file: string) =>
  readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const files = renderSite();
const pages = readdirSync("site", { recursive: true })
  .map((f) => String(f).replaceAll("\\", "/"))
  .filter((f) => f === "index.html" || f.endsWith("/index.html"))
  .sort();
const meta = (html: string, pattern: RegExp) => {
  const found = [...html.matchAll(pattern)].map((m) => m[1]);
  expect(found).toHaveLength(1);
  return found[0];
};
const route = (file: string) => file.replace(/index\.html$/, "");

describe("generated site", () => {
  it("matches the committed files; run pnpm site:build if not", () => {
    for (const [name, content] of files)
      expect(text("site/" + name), name).toBe(content);
    const generated = pages.filter((p) => p !== "index.html");
    expect(
      [...files.keys()].filter((k) => k.endsWith("/index.html")).sort(),
    ).toEqual(generated);
  });

  it("keeps the original library and publishes 20 searchable tutorials", () => {
    expect(pages.length - 1).toBeGreaterThanOrEqual(30);
    const guides = pages.filter((p) => /^guides\/[^/]+\/index.html$/.test(p));
    expect(guides).toHaveLength(20);
    for (const path of guides) {
      const html = text("site/" + path);
      const json = JSON.parse(
        meta(html, /<script type="application\/ld\+json">([^<]+)<\/script>/g),
      );
      expect(json["@graph"][0]["@type"]).toBe("TechArticle");
      expect(html).toContain("<pre data-copy><code>");
      expect(files.get("llms-full.txt")).toContain(json["@graph"][0].headline);
      expect(files.get("llms.txt")).toContain(ORIGIN + "/" + route(path));
      expect(files.get("guides/index.html")).toContain(
        'href="' + route(path).slice(7) + '"',
      );
    }
  });

  it("gives every page unique metadata, a canonical URL and real content", () => {
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    for (const file of pages) {
      const html = text("site/" + file);
      titles.add(meta(html, /<title>([^<]+)<\/title>/g));
      descriptions.add(
        meta(html, /<meta\s+name="description"\s+content="([^"]+)"/g),
      );
      expect(meta(html, /<link rel="canonical" href="([^"]+)"/g), file).toBe(
        `${ORIGIN}/${route(file)}`,
      );
      expect(meta(html, /property="og:url"\s+content="([^"]+)"/g)).toBe(
        `${ORIGIN}/${route(file)}`,
      );
      expect(html).toContain(`${ORIGIN}/social.png`);
      expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
      expect(html).not.toContain("noindex");
      JSON.parse(
        meta(
          html,
          /<script type="application\/ld\+json">([\s\S]+?)<\/script>/g,
        ),
      );
      const words = html
        .slice(html.indexOf("<main"), html.indexOf("</main>"))
        .replace(/<[^>]+>/g, " ")
        .split(/\s+/)
        .filter(Boolean).length;
      expect(words, file + " is thin").toBeGreaterThan(90);
    }
    expect(titles.size).toBe(pages.length);
    expect(descriptions.size).toBe(pages.length);
  });

  it("resolves every internal link and asset", () => {
    for (const file of [...pages, "404.html"]) {
      const html = text("site/" + file);
      const ids = new Set([...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
      for (const [, url] of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
        if (url.startsWith("#")) expect(ids, file).toContain(url.slice(1));
        else if (!url.startsWith("https://")) {
          const [path] = url.split("#");
          let target = path.startsWith("/")
            ? "site" + path
            : posix.join("site", posix.dirname(file), path);
          if (target.endsWith("/") || target === "site" || target === ".")
            target = posix.join(target, "index.html");
          expect(existsSync(target), `${file} -> ${url}`).toBe(true);
        }
      }
    }
  });

  it("lists exactly the indexable pages in the sitemap", () => {
    const xml = text("site/sitemap.xml");
    expect(xml).toMatch(
      /^<\?xml [^>]+\?>\n<urlset xmlns="[^"]+">\n(<url><loc>[^<&]+<\/loc><\/url>\n)+<\/urlset>\n$/,
    );
    const listed = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(listed.sort()).toEqual(
      pages.map((p) => `${ORIGIN}/${route(p)}`).sort(),
    );
    expect(text("site/robots.txt")).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
  });

  it("uses one production origin everywhere", () => {
    for (const file of readdirSync("site", { recursive: true }).map(String)) {
      if (!/\.(html|xml|txt|js|json)$/.test(file)) continue;
      if (file.endsWith("search-index.json")) continue;
      const source = text(join("site", file));
      expect(source, file).not.toContain("github.io/skillpick");
      for (const [url] of source.matchAll(/https:\/\/[\w.-]+\.vercel\.app/g))
        if (!file.endsWith("vercel.json")) expect(url, file).toBe(ORIGIN);
    }
  });

  it("keeps non-production hosts out of search engines", () => {
    const config = JSON.parse(text("site/vercel.json"));
    expect(config.headers[0]).toEqual({
      source: "/(.*)",
      missing: [{ type: "host", value: new URL(ORIGIN).host }],
      headers: [{ key: "X-Robots-Tag", value: "noindex" }],
    });
    expect(files.get("404.html")).toContain('content="noindex"');
  });

  it("labels commands that are not in the published version", () => {
    if (!PUBLISHED_VERSION.includes("-")) return;
    for (const name of COLLECTIONS) {
      const html = files.get(`collections/${name}/index.html`)!;
      expect(html).toContain("skillpick collection add " + name);
      expect(html).toContain("Not released yet.");
    }
  });

  it("links every section from each page footer", () => {
    for (const section of SECTIONS)
      expect(files.has(section + "/index.html")).toBe(true);
  });
});

describe("collection manifests", () => {
  const root = () => {
    const dir = mkdtempSync(join(tmpdir(), "skp-site-"));
    mkdirSync(join(dir, "site"));
    mkdirSync(join(dir, "collections"));
    mkdirSync(join(dir, "docs/comparison"), { recursive: true });
    copyFileSync(
      "docs/comparison/summary.json",
      join(dir, "docs/comparison/summary.json"),
    );
    copyFileSync("site/search-index.json", join(dir, "site/search-index.json"));
    return dir;
  };
  const write = (dir: string, data: unknown) =>
    writeFileSync(join(dir, "collections/saas.json"), JSON.stringify(data));

  it("replaces the draft and escapes manifest text", () => {
    const dir = root();
    write(dir, {
      name: "saas",
      title: "SaaS <set>",
      description: "Reviewed set & more.",
      skills: [{ id: "owner/repo/unknown-skill", reason: "<b>why</b>" }],
    });
    const html = renderSite(dir).get("collections/saas/index.html")!;
    expect(html).toContain("SaaS &lt;set&gt;");
    expect(html).toContain("&lt;b&gt;why&lt;/b&gt;");
    expect(html).toContain("https://github.com/owner/repo");
    expect(html).not.toContain("proposed selection");
    expect(readCollections(dir).filter((c) => c.published)).toHaveLength(1);
    rmSync(dir, { recursive: true, force: true });
  });

  it.each([
    { name: "other", title: "t", description: "d", skills: [] },
    {
      name: "saas",
      title: "t",
      description: "d",
      skills: [{ id: 'a/b/c"><x', reason: "r" }],
    },
    {
      name: "saas",
      title: "t",
      description: "d",
      skills: [{ id: "a/b/c", reason: "r", url: "javascript:alert(1)" }],
    },
  ])("rejects an invalid manifest", (data) => {
    const dir = root();
    write(dir, data);
    expect(() => readCollections(dir)).toThrow("Invalid collection manifest");
    rmSync(dir, { recursive: true, force: true });
  });
});
