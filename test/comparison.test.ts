// The comparison data file and everything generated from it.
import { describe, expect, it } from "vitest";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  compareRows,
  DOC_FILES,
  fillBlocks,
  markdownBlocks,
  readSummary,
  summarize,
  type Summary,
} from "../scripts/comparison";
import { PACKAGE, PUBLISHED_VERSION } from "../scripts/site-config";
import { renderSite } from "../scripts/site-pages";

const text = (file: string) =>
  readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const summary = readSummary();
const files = renderSite();
const page = files.get("compare/vercel-skills/index.html")!;
const cells = (html: string) => html.replace(/<[^>]+>/g, "");

describe("comparison data", () => {
  it("matches the run files and docs; run pnpm compare:summary if not", () => {
    expect(summary).toEqual(summarize());
    const blocks = markdownBlocks(summary);
    for (const file of DOC_FILES) {
      expect(text(file)).toContain("<!-- comparison:");
      expect(fillBlocks(text(file), blocks), file).toBe(text(file));
    }
  });

  it("records version, date, sample size and source run for each number", () => {
    for (const [id, m] of Object.entries(summary.metrics)) {
      expect(m.tool, id).toMatch(/@\d+\.\d+\.\d+/);
      expect(m.date, id).toMatch(/^\d{4}-\d\d-\d\d$/);
      expect(m.n, id).toBeGreaterThan(0);
      expect(summary.runs, id).toContain(m.run);
    }
  });

  it("uses the newest run for each section and names a missing one", () => {
    const dir = mkdtempSync(join(tmpdir(), "skp-compare-"));
    try {
      mkdirSync(join(dir, "docs/comparison"), { recursive: true });
      const put = (name: string, data: unknown) =>
        writeFileSync(join(dir, "docs/comparison", name), JSON.stringify(data));
      const old = JSON.parse(text("docs/comparison/run4.json"));
      put("run4.json", old);
      put("run5.json", {
        environment: {
          ...old.environment,
          date: "2027-01-05T00:00:00.000Z",
          candidateVersion: "1.2.3",
          candidateTarballBytes: 1000,
        },
        install: old.install,
      });
      const { metrics } = summarize(dir);
      expect(metrics["install.candidate.bytes"]).toMatchObject({
        value: old.install.candidate.bytes + 1000,
        date: "2027-01-05",
        tool: PACKAGE + "@1.2.3 (local pack)",
        run: "run5.json",
      });
      expect(metrics["setup.skills.ms"].run).toBe("run4.json");
      rmSync(join(dir, "docs/comparison/run4.json"));
      expect(() => summarize(dir)).toThrow('has a "bundles" section');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("decides who is ahead from the numbers", () => {
    const swapped: Summary = structuredClone(summary);
    const who = (s: Summary, id: string) =>
      compareRows(s).find((r) => r.id === id)!.ahead;
    const m = swapped.metrics;
    const a = m["install.skills.bytes"].value;
    m["install.skills.bytes"].value = m["install.candidate.bytes"].value;
    m["install.candidate.bytes"].value = a;
    expect(who(swapped, "install")).not.toBe(who(summary, "install"));
    m["install.candidate.bytes"].value = m["install.skills.bytes"].value;
    expect(who(swapped, "install")).toBe("Even");
  });

  it("rejects an unknown block", () => {
    expect(() =>
      fillBlocks("<!-- comparison:nope -->\n<!-- /comparison -->", {}),
    ).toThrow("Unknown comparison block");
  });
});

describe("comparison page", () => {
  it("shows every row and marks the leading cell", () => {
    const rows = compareRows(summary);
    const body = page.match(
      /id="table"[\s\S]+?<tbody[^>]*>([\s\S]+?)<\/tbody>/,
    )!;
    const lines = body[1].trim().split("\n");
    expect(lines).toHaveLength(rows.length);
    rows.forEach((r, i) => {
      expect(lines[i]).toMatch(/^<tr role="row"><th scope="row"/);
      expect(cells(lines[i])).toContain(r.label);
      const lead = lines[i].match(/data-label="([^"]+)" class="ahead"/)?.[1];
      expect(lead ?? "none", r.id).toBe(
        ["Vercel Skills", "Skillpick"].includes(r.ahead) ? r.ahead : "none",
      );
    });
    for (const id of ["install", "assistants", "sources", "keywords"])
      expect(rows.find((r) => r.id === id)!.ahead, id).toBe("Vercel Skills");
  });

  it("captions its tables and has no inline styles, handlers or raw backticks", () => {
    expect(page.match(/<table/g)).toHaveLength(3);
    expect(page.match(/<caption>/g)).toHaveLength(3);
    expect(page).not.toMatch(/\s(style|on\w+)="/);
    expect(cells(page.slice(page.indexOf("<main")))).not.toContain("`");
  });

  it("says 1.0.0 is unpublished while a preview is the latest", () => {
    const preview = PUBLISHED_VERSION.includes("-");
    for (const doc of [
      page,
      files.get("llms.txt")!,
      text("docs/COMPARISON.md"),
    ])
      expect(doc.includes("1.0.0 is not published yet")).toBe(preview);
  });

  it("installs only the scoped package", () => {
    for (const doc of [...files.values(), text("README.md")])
      for (const [, name] of doc.matchAll(
        /(?:npm install -g|npx -y) (\S*skillpick\S*)/g,
      ))
        expect(name.startsWith(PACKAGE)).toBe(true);
  });

  it("is linked from the home page navigation", () => {
    const home = text("site/index.html");
    expect(home.slice(home.indexOf("<nav"), home.indexOf("</nav>"))).toContain(
      'href="compare/vercel-skills/"',
    );
  });

  it("links llms.txt only to pages and docs that exist", () => {
    const llms = files.get("llms.txt")!;
    expect(text("site/llms.txt")).toBe(llms);
    const known = new Set([...files.keys(), "index.html"]);
    for (const [, url] of llms.matchAll(/\]\((https:[^)]+)\)/g)) {
      const { hostname, pathname } = new URL(url);
      if (hostname.endsWith("vercel.app"))
        expect(known, url).toContain(
          pathname.slice(1) + (pathname.endsWith("/") ? "index.html" : ""),
        );
      else if (pathname.includes("/main/"))
        expect(text(pathname.split("/main/")[1]).length).toBeGreaterThan(0);
    }
  });
});
