// Generates the content pages, sitemap and robots.txt into site/.
//   pnpm site:build
// Inputs are all committed (no catalog needed): scripts/site-content.ts,
// site/search-index.json, docs/comparison/summary.json and, when present,
// collections/<name>.json.
import { agents as supported } from "../packages/core/src/schema";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import {
  ORIGIN,
  PACKAGE,
  PUBLISHED_VERSION,
  REPOSITORY,
  STABLE_PUBLISHED,
} from "./site-config";
import {
  COMMANDS,
  compareRows,
  DOCS,
  NO_EQUIVALENT,
  reader,
  readSummary,
  RELEASE_NOTE,
  type Side,
} from "./comparison";
import {
  assistants,
  draftCollections,
  guides,
  workflows,
  type Collection,
} from "./site-content";

import { tutorials } from "./guides";

export const SECTIONS = [
  "guides",
  "skills",
  "collections",
  "workflows",
  "agents",
  "compare",
  "licenses",
];
export const COLLECTIONS = [
  "saas",
  "frontend",
  "production-readiness",
  "mobile",
  "code-quality",
];

const escape = (text: string) =>
  String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const link = (href: string, text: string) =>
  `<a href="${escape(href)}">${escape(text)}</a>`;
const paragraphs = (...texts: string[]) =>
  texts.map((t) => `<p>${escape(t)}</p>`).join("\n");
const list = (items: string[]) =>
  `<ul>\n${items.map((i) => `<li>${i}</li>`).join("\n")}\n</ul>`;
const code = (text: string, copy = false) =>
  `<pre${copy ? " data-copy" : ""}><code>${escape(text)}</code></pre>`;
// Escaped text in which `backticks` mark code.
const rich = (text: string) =>
  escape(text).replace(/`([^`]+)`/g, "<code>$1</code>");
// A table that becomes a list of cards on narrow screens. The roles keep it a
// table for assistive technology when CSS changes how it is displayed. Cells
// are HTML. `ahead` gives the leading column of each row, or 0.
const stacked = (
  caption: string,
  head: string[],
  rows: string[][],
  ahead: number[] = [],
) => `<table class="stacked" role="table">
<caption>${escape(caption)}</caption>
<thead role="rowgroup"><tr role="row">${head.map((h) => `<th scope="col" role="columnheader">${escape(h)}</th>`).join("")}</tr></thead>
<tbody role="rowgroup">
${rows
  .map(
    ([label, ...cells], i) =>
      `<tr role="row"><th scope="row" role="rowheader">${label}</th>${cells
        .map(
          (c, j) =>
            `<td role="cell" data-label="${escape(head[j + 1])}"${ahead[i] === j + 1 ? ' class="ahead"' : ""}>${c}</td>`,
        )
        .join("")}</tr>`,
  )
  .join("\n")}
</tbody>
</table>`;
const cards = (items: [string, string, string][]) =>
  `<ul class="cards">\n${items
    .map(
      ([href, name, about]) =>
        `<li>${link(href, name)}${paragraphs(about)}</li>`,
    )
    .join("\n")}\n</ul>`;

interface Indexed {
  name: string;
  license: string;
  repo: string;
  commit: string;
  url: string;
  scripts: boolean;
  caution: boolean;
}

function readIndex(root: string) {
  const data = JSON.parse(
    readFileSync(join(root, "site/search-index.json"), "utf8"),
  );
  const skills = new Map<string, Indexed>();
  for (const [slug, name, , repo, path, license, flags] of data.skills) {
    const [source, commit] = data.repos[repo];
    skills.set(`${source}/${slug}`, {
      name,
      license,
      repo: source,
      commit,
      url: `https://github.com/${source}/tree/${commit}/${path
        .split("/")
        .map(encodeURIComponent)
        .join("/")}`,
      scripts: !!(flags & 1),
      caution: !!(flags & 2),
    });
  }
  return skills;
}

export function readCollections(root: string) {
  return COLLECTIONS.map((name) => {
    const file = join(root, "collections", name + ".json");
    const published = existsSync(file);
    const data: Collection = published
      ? JSON.parse(readFileSync(file, "utf8"))
      : draftCollections.find((c) => c.name === name)!;
    if (
      data.name !== name ||
      !data.title ||
      !data.description ||
      !data.skills?.length ||
      !data.skills.every(
        (s) =>
          /^[\w.-]+(\/[\w.-]+){2}$/.test(s.id) &&
          s.reason &&
          (!s.url || s.url.startsWith("https://github.com/")),
      )
    )
      throw Error(`Invalid collection manifest: ${name}`);
    return { ...data, published };
  });
}

interface Page {
  path: string; // "skills/x/"
  title: string;
  description: string;
  heading: string;
  body: string;
  type?: string;
  wide?: boolean;
  demo?: string;
}

function render(page: Page) {
  const depth = page.path.split("/").length - 1;
  const up = "../".repeat(depth);
  const url = `${ORIGIN}/${page.path}`;
  const parts = page.path.split("/").filter(Boolean);
  const trail: [string, string, string][] = [["Home", up, ORIGIN + "/"]];
  if (parts.length > 1)
    trail.push([
      parts[0][0].toUpperCase() + parts[0].slice(1),
      "../",
      `${ORIGIN}/${parts[0]}/`,
    ]);
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": page.type ?? "WebPage",
        ...(page.type === "TechArticle"
          ? {
              headline: page.heading,
              ...(page.demo
                ? {
                    video: {
                      "@type": "VideoObject",
                      name: "Skillpick browser demo · " + page.heading,
                      description:
                        "Select a sample task in Skillpick, review matching guides and copy their public source links.",
                      thumbnailUrl: ORIGIN + "/demos/" + page.demo + ".jpg",
                      contentUrl: ORIGIN + "/demos/" + page.demo + ".mp4",
                      uploadDate: "2026-12-25",
                    },
                  }
                : {}),
              author: {
                "@type": "Organization",
                name: "Skillpick",
                url: REPOSITORY,
              },
              about: {
                "@type": "SoftwareApplication",
                name: "Skillpick",
                url: ORIGIN + "/",
              },
              inLanguage: "en",
              mainEntityOfPage: url,
            }
          : {}),
        name: page.heading,
        description: page.description,
        url,
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          ...trail.map(([name, , item], i) => ({
            "@type": "ListItem",
            position: i + 1,
            name,
            item,
          })),
          {
            "@type": "ListItem",
            position: trail.length + 1,
            name: page.heading,
            item: url,
          },
        ],
      },
    ],
  };
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<title>${escape(page.title)}</title>
<meta name="description" content="${escape(page.description)}">
<link rel="canonical" href="${url}">
<link rel="icon" href="${up}mark.svg">
<link rel="stylesheet" href="${up}style.css">
<meta property="og:type" content="article">
<meta property="og:site_name" content="Skillpick">
<meta property="og:title" content="${escape(page.title)}">
<meta property="og:description" content="${escape(page.description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${ORIGIN}/social.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escape(page.title)}">
<meta name="twitter:description" content="${escape(page.description)}">
<meta name="twitter:image" content="${ORIGIN}/social.png">
<script type="application/ld+json">${JSON.stringify(data).replaceAll("<", "\\u003c")}</script>
</head>
<body class="doc">
${page.body.includes("data-copy") ? `<script defer src="${up}guide.js"></script>` : ""}
<a class="skip" href="#main">Skip to content</a>
<header>
<div class="container topbar">
<a class="brand" href="${up}"><img src="${up}mark.svg" width="36" height="36" alt="">Skillpick</a>
<a class="repo" href="${REPOSITORY}">GitHub</a>
</div>
</header>
<main id="main" class="container page${page.wide ? " wide" : ""}">
<nav class="crumbs" aria-label="Breadcrumb">${trail
    .map(([name, href]) => link(href, name))
    .join(" / ")}</nav>
<h1>${escape(page.heading)}</h1>
${page.body}
</main>
<footer class="container">
<nav aria-label="Site">
${link(up || "./", "Search")}
${SECTIONS.map((s) => link(`${up}${s}/`, s[0].toUpperCase() + s.slice(1))).join("\n")}
</nav>
</footer>
</body>
</html>
`;
}

const unreleased = STABLE_PUBLISHED
  ? ""
  : `<p><strong>Not released yet.</strong> This command is planned for Skillpick 1.0.0. The version on npm today is ${escape(PUBLISHED_VERSION)}, which does not include it.</p>\n`;

const install = `<h2>Get Skillpick</h2>
<p>Requires Node.js 20 or later.</p>
${code(`npm install -g ${PACKAGE}@latest\nskillpick update\nskillpick doctor`)}`;

const llms = () => `# Skillpick

> Skillpick is a command-line tool and MCP server that suggests up to three agent skills for a described coding task. It searches a signed catalog of 1,200 public skills, and the user's own skills, on the user's computer.

- npm package: ${PACKAGE} (the unscoped package "skillpick" is a different project)
- Version npm serves as latest: ${PUBLISHED_VERSION}${STABLE_PUBLISHED ? "" : ". Version 1.0.0 is not published yet"}
- Requires Node.js 20 or later. License: MIT
- Configures ${assistants.length} assistants: ${assistants.map((a) => a.name).join(", ")}
- Search needs no API key and does not send the task text anywhere. Telemetry is off unless the user opts in
- It never runs a skill's scripts. Search can miss, so read a skill before using it

## Start

- [Home page and browser search](${ORIGIN}/): try a search without installing
- [Assistant setup](${ORIGIN}/agents/): files changed, preview and removal for each assistant
- [Workflows](${ORIGIN}/workflows/): task walkthroughs
- [Troubleshooting](${REPOSITORY}/blob/main/docs/TROUBLESHOOTING.md)

## Compare

- [Skillpick and Vercel Skills](${ORIGIN}/compare/vercel-skills/): side-by-side table, command equivalents and using both
- [Skillpick and OpenSkills](${ORIGIN}/compare/openskills/)
- [Comparison method and limits](${REPOSITORY}/blob/main/docs/COMPARISON.md): written by Skillpick's author, not independent
- [Comparison data](https://raw.githubusercontent.com/${new URL(REPOSITORY).pathname.slice(1)}/main/docs/comparison/summary.json): each number with version, date, sample size and source run

## Practical answers

- [Full walkthroughs](${ORIGIN}/llms-full.txt)

${tutorials.map(([slug, question, answer]) => `- [${question}](${ORIGIN}/guides/${slug}/) ${answer}`).join("\n")}

## Reference

- [Source code](${REPOSITORY})
- [Private skills and collections](${REPOSITORY}/blob/main/docs/LOCAL_SKILLS.md)
- [Privacy](${REPOSITORY}/blob/main/docs/PRIVACY.md)
- [Security](${REPOSITORY}/blob/main/docs/SECURITY.md)
- [Skill sources and licenses](${ORIGIN}/licenses/)
`;

export function renderSite(root = ".") {
  const index = readIndex(root);
  const found = (id: string) => {
    const skill = index.get(id);
    if (!skill) throw Error(`Skill is not redistributable or missing: ${id}`);
    return skill;
  };
  const guideBySlug = new Map(guides.map((g) => [g.slug, g]));
  const guideById = new Map(guides.map((g) => [g.id, g]));
  const guideLinks = (slugs: string[]) =>
    list(
      slugs.map((slug) => {
        const g = guideBySlug.get(slug);
        if (!g) throw Error(`Unknown related guide: ${slug}`);
        return `${link(`../../skills/${g.slug}/`, g.title)}: ${escape(g.summary)}`;
      }),
    );
  const pages: Page[] = [];
  pages.push({
    path: "guides/",
    title: "Practical guides to AI agent skills | Skillpick",
    heading: "Learn to find and use agent skills",
    description:
      "Try Skillpick in a terminal, connect your assistant, search private guides and troubleshoot local discovery with worked examples.",
    type: "CollectionPage",
    body:
      paragraphs(
        "Start with a task you can recognize. Each guide shows a command to try, what to look for and how to verify the result. The browser playground works without installation. For terminal examples, use Node.js 20 or newer.",
      ) +
      [
        "Start here",
        "Local search and privacy",
        "Everyday development",
        "Evaluate and maintain",
      ]
        .map(
          (section, i) =>
            "<h2>" +
            section +
            "</h2>" +
            cards(
              tutorials
                .slice(i * 5, i * 5 + 5)
                .map(([slug, q, a]) => [slug + "/", q, a]),
            ),
        )
        .join(""),
  });
  for (const [
    slug,
    question,
    answer,
    command,
    step,
    detail,
    check,
    next,
    label,
    demo,
  ] of tutorials) {
    pages.push({
      path: "guides/" + slug + "/",
      title: question + " | Skillpick",
      heading: question,
      description: answer,
      type: "TechArticle",
      demo,
      body:
        paragraphs(answer) +
        (demo
          ? `<video controls muted playsinline preload="none" poster="../../demos/${demo}.jpg" aria-label="Browser search demonstration for ${escape(question)}" src="../../demos/${demo}.mp4"></video><p>Silent demonstration of the browser playground. Select a sample task, inspect the public sources and clear the search. Terminal rankings can differ.</p>`
          : "") +
        "<h2>" +
        escape(step) +
        "</h2>" +
        paragraphs(detail) +
        (command.startsWith("npx")
          ? paragraphs("Requires Node.js 20 or newer.")
          : "<p>Run in a terminal with the " +
            link("../../#install", "Skillpick CLI installed") +
            ".</p>") +
        code(command, true) +
        "<h2>Check the result</h2>" +
        paragraphs(check) +
        "<p>" +
        link("../../" + next + "/", label) +
        " · " +
        link("../", "All guides") +
        "</p>" +
        "<p>Skillpick " +
        PUBLISHED_VERSION +
        " · " +
        link(REPOSITORY + "/blob/main/docs/SETUP.md", "Setup reference") +
        " · " +
        link(
          REPOSITORY + "/blob/main/docs/LOCAL_SKILLS.md",
          "Local skill reference",
        ) +
        "</p>",
    });
  }

  for (const g of guides) {
    const s = found(g.id);
    pages.push({
      path: `skills/${g.slug}/`,
      title: `${g.title} agent skill | Skillpick`,
      description: g.summary,
      heading: g.title,
      body: `${paragraphs(g.summary)}
<h2>When to use it</h2>
${paragraphs(g.use)}
<h2>Example task</h2>
${code(`skillpick search --human "${g.task}"\nskillpick use ${g.id}`)}
<p>The second command prints the guide so you can read it before giving it to an assistant. Search results can differ by project and catalog version.</p>
<h2>What to check afterwards</h2>
${list(g.check.map(escape))}
<h2>When to skip it</h2>
${paragraphs(g.skip)}
<h2>Source and license</h2>
<dl>
<dt>Skill</dt><dd>${escape(s.name)}</dd>
<dt>Author</dt><dd>${escape(s.repo)} contributors</dd>
<dt>License</dt><dd>${escape(s.license)}</dd>
<dt>Reviewed revision</dt><dd><code>${s.commit.slice(0, 12)}</code></dd>
<dt>Scripts</dt><dd>${s.scripts ? "Includes scripts. Read them before running anything." : "No scripts listed in the catalog."}</dd>
${s.caution ? "<dt>Warning</dt><dd>The catalog scan flagged patterns to review before use.</dd>\n" : ""}</dl>
<p>${link(s.url, "Read the original at this revision")}. The text on this page is Skillpick's own summary, not a copy of the guide.</p>
<h2>Related</h2>
${guideLinks(g.related)}`,
    });
  }
  pages.push({
    path: "skills/",
    title: "Agent skill guides: when to use them | Skillpick",
    description:
      "Plain-language notes on popular coding agent skills: when to use each one, what to check, its license and its source.",
    heading: "Skill guides",
    type: "CollectionPage",
    body: `${paragraphs(
      "These notes help you decide whether a skill fits a task before you load it. Each page links the original guide at a fixed revision and states its license.",
      `They cover ${guides.length} skills. The search on the home page covers many more.`,
    )}
${cards(guides.map((g) => [`${g.slug}/`, g.title, g.summary]))}`,
  });

  // The rest share the agents/ page, which keeps the site from filling up
  // with near-identical pages.
  for (const a of assistants.filter((a) => !a.sources)) {
    pages.push({
      path: `agents/${a.id}/`,
      title: `Set up Skillpick for ${a.name} | Skillpick`,
      description: `Connect ${a.name} to local skill search: the preview command, the files it changes and how to remove it.`,
      heading: `Skillpick for ${a.name}`,
      body: `${paragraphs(a.note)}
${install}
<h2>Preview, then connect</h2>
${code(`skillpick install --agent ${a.id} --dry-run`, true)}
${code(`skillpick install --agent ${a.id}`, true)}
<p>The first command changes nothing. The second copies the router skill, adds the MCP server and saves originals under <code>~/.skillpick</code>.</p>
<h2>What changes</h2>
<dl>
<dt>Skills directory</dt><dd><code>${escape(a.skills)}</code></dd>
<dt>MCP configuration</dt><dd><code>${escape(a.config)}</code></dd>
<dt>Entry added</dt><dd>${escape(a.entry)}</dd>
</dl>
<p>${escape(a.tip)}</p>
<h2>Try it</h2>
<p>Restart ${escape(a.name)} and ask it to find a skill for a task you have today, then ask why it picked that one before loading it.</p>
<h2>Disconnect</h2>
${code(`skillpick uninstall --agent ${a.id} --keep-data`)}
<p>Files you edited yourself and configuration backups may remain.</p>
<h2>Related</h2>
${list([
  link("../../workflows/test-a-login-form/", "Walkthrough: test a login form"),
  link(
    `${REPOSITORY}/blob/main/docs/AGENTS.md`,
    "Agent configuration reference",
  ),
  link("../", "Other assistants"),
])}`,
    });
  }
  pages.push({
    path: "agents/",
    title: "Supported coding assistants | Skillpick",
    description: `Skillpick connects to ${assistants.length} assistants. See the files each setup changes and how to preview and undo it.`,
    heading: "Supported assistants",
    type: "CollectionPage",
    body: `${paragraphs(
      "Skillpick works from the command line on its own. Connecting an assistant lets it search for a skill while it works. The pages and sections below list the exact files involved.",
      "Every setup can be previewed with --dry-run and removed with skillpick uninstall. Installation is at user scope. Paths are relative to your home directory, including the Linux home when you run under WSL.",
    )}
${cards(assistants.map((a) => [a.sources ? `#${a.id}` : `${a.id}/`, a.name, `Configures ${a.config}.`]))}
<p>Skillpick's tests check the files it writes and restores for every assistant below. They do not run these apps. The locations come from the linked documentation, read on 22 December 2026.</p>
${assistants
  .filter((a) => a.sources)
  .map(
    (a) => `<h2 id="${a.id}">${escape(a.name)}</h2>
${paragraphs(a.note, a.tip)}
${code(`skillpick install --agent ${a.id} --dry-run`, true)}
${code(`skillpick install --agent ${a.id}`, true)}
<dl>
<dt>Skills directory</dt><dd><code>${escape(a.skills)}</code></dd>
<dt>MCP configuration</dt><dd><code>${escape(a.config)}</code></dd>
<dt>Entry added</dt><dd>${escape(a.entry)}</dd>
<dt>Sources</dt><dd>${a.sources!.map(([label, url]) => link(url, label)).join(", ")}</dd>
</dl>`,
  )
  .join("\n")}
<p>${link("../workflows/", "See task walkthroughs")} once an assistant is connected.</p>`,
  });

  for (const w of workflows) {
    pages.push({
      path: `workflows/${w.slug}/`,
      title: `${w.title}: a skill workflow | Skillpick`,
      description: w.summary,
      heading: w.title,
      body: `${paragraphs(w.summary, `Example task: “${w.task}”.`)}
<h2>Steps</h2>
<ol>
${w.steps
  .map(
    ([name, text, command]) =>
      `<li><strong>${escape(name)}.</strong> ${escape(text)}${command ? "\n" + code(command) : ""}</li>`,
  )
  .join("\n")}
</ol>
<h2>What you should have at the end</h2>
${paragraphs(w.outcome)}
<p>Search is only a shortlist. Nothing here runs a script, deploys or changes your project.</p>
<h2>Guides used</h2>
${guideLinks(w.guides)}`,
    });
  }
  pages.push({
    path: "workflows/",
    title: "Coding agent skill workflows | Skillpick",
    description:
      "Task walkthroughs for payments, browser tests, CI, debugging, review and launch, from first search to loaded guide.",
    heading: "Workflows",
    type: "CollectionPage",
    body: `${paragraphs(
      "Each walkthrough starts with a real task, shows the search to run, and says what to verify after your assistant follows a guide.",
      "They are written for people who want a repeatable routine. Adjust the wording of each search to your own stack, and skip any step that does not apply to your project.",
    )}
${cards(workflows.map((w) => [`${w.slug}/`, w.title, w.summary]))}
<p>New here? Start with ${link("../agents/", "assistant setup")} or read the ${link("../skills/", "skill guides")}.</p>`,
  });

  const collections = readCollections(root);
  for (const c of collections) {
    pages.push({
      path: `collections/${c.name}/`,
      title: `${c.title} of agent skills | Skillpick`,
      description: c.description,
      heading: c.title,
      body: `${paragraphs(c.description)}
<h2>What is in it</h2>
<div class="scroll" tabindex="0" role="region" aria-label="Skills in this collection">
<table>
<thead><tr><th>Skill</th><th>Why it is here</th><th>License and source</th></tr></thead>
<tbody>
${c.skills
  .map((entry) => {
    const { id, reason } = entry;
    const s = index.get(id);
    const g = guideById.get(id);
    const [owner, repo] = id.split("/");
    const name = g
      ? link(`../../skills/${g.slug}/`, g.title)
      : escape(entry.name ?? s?.name ?? id);
    // The manifest is what gets installed, so its pins win over the index.
    const license = entry.license ?? s?.license ?? "Check the license";
    const url = entry.url ?? s?.url ?? `https://github.com/${owner}/${repo}`;
    const notes = [
      (entry.has_scripts ?? s?.scripts) && "includes scripts",
      (entry.tier ? entry.tier === "caution" : s?.caution) &&
        "review before use",
    ].filter(Boolean);
    return `<tr><td>${name}</td><td>${escape(reason)}</td><td>${[escape(license), link(url, `${owner}/${repo}`), ...notes].join(", ")}</td></tr>`;
  })
  .join("\n")}
</tbody>
</table>
</div>
${c.compatibility?.length ? `<h2>Compatibility</h2>\n<p>The manifest lists these assistant IDs: ${escape(c.compatibility.join(", "))}.</p>\n` : ""}<h2>Preview this collection</h2><p>This example targets Claude Code in this project. Change the assistant ID as needed. After review, omit <code>--dry-run</code> to install. To undo the installation, use <code>remove</code> in place of <code>add</code> with the same scope.</p>
${unreleased}${c.published ? "" : "<p>This list is a proposed selection. Its installable manifest has not been published.</p>\n"}${code(`skillpick collection list\nskillpick collection add ${c.name} --agent claude-code --project --dry-run`, true)}
<p>Today you can read any entry with <code>skillpick use</code> followed by its ID:</p>
${code(c.skills.map((s) => `skillpick use ${s.id}`).join("\n"))}
<h2>Before you rely on it</h2>
<p>A collection is a starting set, not an endorsement of every instruction inside. Compatibility varies: guides that call for sub-agents, shells or external services behave differently between assistants. Read each source and remove what does not fit your project. Related: ${link("../", "all collections")} and ${link("../../agents/", "assistant setup")}.</p>`,
    });
  }
  pages.push({
    path: "collections/",
    title: "Agent skill collections | Skillpick",
    description:
      "Five reviewable sets of agent skills for SaaS, frontend, production readiness, mobile and code quality work.",
    heading: "Collections",
    type: "CollectionPage",
    body: `${paragraphs(
      "A collection is a short, readable list of public skills that are useful together. Every entry has a reason, a license and a source so you can review it first.",
      "Collections only name public catalog skills. Your private or locally imported skills are never part of them.",
    )}
${cards(collections.map((c) => [`${c.name}/`, c.title, c.description]))}
<p>Prefer to pick one at a time? Browse the ${link("../skills/", "skill guides")} or ${link("../workflows/", "workflows")}.</p>`,
  });

  const table = (head: string[], rows: string[][]) =>
    `<div class="scroll" tabindex="0" role="region" aria-label="Comparison table"><table>
<thead><tr>${head.map((h) => `<th>${escape(h)}</th>`).join("")}</tr></thead>
<tbody>
${rows.map((r) => `<tr>${r.map((c) => `<td>${escape(c)}</td>`).join("")}</tr>`).join("\n")}
</tbody></table></div>`;
  const COMPARISON = REPOSITORY + "/blob/main/docs/COMPARISON.md";
  const reviewed =
    "Checked against the OpenSkills README on December 22, 2026. Tools change, so confirm details at the source. Speed and size measurements, including where Skillpick loses, are published separately in the repository.";
  const summary = readSummary(root);
  const rows = compareRows(summary);
  const { show } = reader(summary);
  const leads = (id: string, side: Side) =>
    rows.find((r) => r.id === id)!.ahead === side;
  // Measured reasons are listed only while the data supports them.
  const chooseSkills = [
    "You know which repository or skill you want, or a short keyword for it.",
    "You want skills installed as files, shared through a lock file and updated one by one.",
    `Your assistant is not one of the ${supported.length} that Skillpick configures.`,
    "You want skills from any repository, not only a fixed catalog.",
    ...(leads("install", "Vercel Skills")
      ? ["You want a small download."]
      : []),
  ];
  const chooseSkillpick = [
    "You want your assistant to look for a skill while it works, over MCP.",
    ...(leads("sentence", "Skillpick")
      ? [
          "You would rather describe the whole task than search for each part of it.",
        ]
      : []),
    ...(leads("offline", "Skillpick")
      ? [
          "You need search to work offline, or do not want to send your search text to a server.",
        ]
      : []),
    ...(leads("private", "Skillpick")
      ? ["You want to find your own private skills by what they do."]
      : []),
  ];
  const releaseNote = RELEASE_NOTE
    ? `<p class="notice"><strong>Before you try it.</strong> ${rich(RELEASE_NOTE)}</p>\n`
    : "";
  const first = STABLE_PUBLISHED
    ? `npx -y ${PACKAGE}@latest try "Test a login form with Playwright"`
    : `npm install -g ${PACKAGE}@latest\nskillpick update\nskillpick search --human "Test a login form with Playwright"`;
  const sources = [...new Set(rows.flatMap((r) => r.metrics))].map((id) => {
    const m = summary.metrics[id];
    const label = rows.find((r) => r.metrics.includes(id))!.label;
    return { label, value: show(id), m };
  });
  pages.push({
    path: "compare/vercel-skills/",
    title: "Skillpick vs Vercel Skills: side by side | Skillpick",
    description:
      "Vercel Skills installs skills from repositories. Skillpick picks one for a task from a local catalog. See which is ahead on what, and run both.",
    heading: "Skillpick and Vercel Skills",
    wide: true,
    body: `<p><strong>Vercel Skills</strong>, run as <code>npx skills</code>, installs skills from repositories into your assistants and keeps them updated.</p>
<p><strong>Skillpick</strong> takes a task, suggests up to three skills from a catalog on your computer, and loads the one you or your assistant choose.</p>
<div class="choose">
<section aria-labelledby="choose-skills">
<h2 id="choose-skills">Choose Vercel Skills when</h2>
${list(chooseSkills.map(escape))}
</section>
<section aria-labelledby="choose-skillpick">
<h2 id="choose-skillpick">Choose Skillpick when</h2>
${list(chooseSkillpick.map(escape))}
</section>
</div>
<h2>Try each one</h2>
<p>Vercel Skills, Node.js 22.20 or later:</p>
${code("npx skills find playwright")}
<p>Skillpick, Node.js 20 or later. Keep the <code>@piyush01singh/</code> scope: the npm package named plain <code>skillpick</code> is a different project.</p>
${code(first)}
${releaseNote}<h2 id="table">Side by side</h2>
${stacked(
  "What each tool does and which one is ahead. “Depends” means they do different things.",
  ["Question", "Vercel Skills", "Skillpick", "Ahead"],
  rows.map((r) => [
    escape(r.label),
    rich(r.skills),
    rich(r.skillpick),
    r.ahead === "Depends" || r.ahead === "Even"
      ? r.ahead
      : `<strong>${r.ahead}</strong>`,
  ]),
  rows.map((r) => ["Vercel Skills", "Skillpick"].indexOf(r.ahead) + 1),
)}
<p>Skillpick's author wrote the tasks and ran the test, on one Windows computer. It is small and not independent. ${link("#numbers", "See where each number comes from")}. Nothing here says that either tool saves tokens or finishes tasks better, because that was not measured.</p>
<h2 id="commands">Command equivalents</h2>
${stacked(
  "Commands that do a similar job, and how they differ",
  ["To", "Vercel Skills", "Skillpick", "Difference"],
  COMMANDS.map(([to, a, b, note]) => [
    escape(to),
    `<code>${escape(a)}</code>`,
    `<code>${escape(b)}</code>`,
    rich(note),
  ]),
)}
<p>${rich(NO_EQUIVALENT)}</p>
<h2 id="both">Use both</h2>
<p>Choose with Skillpick, then install with Vercel Skills. A public result shows the skill's name, and its ID starts with the repository.</p>
${code('skillpick search --human "Write a failing test first, then implement the feature"\nnpx skills add addyosmani/agent-skills --skill test-driven-development')}
<p>Or install with Vercel Skills, then let Skillpick search what you have. <code>skillpick scan</code> reads the folders that Vercel Skills writes to${STABLE_PUBLISHED ? "" : " and arrives with 1.0.0"}.</p>
${code('npx skills add owner/repo\nskillpick scan\nskillpick search --human "describe a task that one of them covers"')}
<p>Skillpick's router skill can also be installed with Vercel Skills. It calls Skillpick's MCP tools, so connect Skillpick as well.</p>
${code("npx skills add Piyush01singh/skillpick --skill skillpick-router")}
<h2 id="numbers">Where the numbers come from</h2>
<p>Each figure is read from one committed data file when this page is built. The Skillpick package was built from the repository and installed from a local file, before publication. ${link(COMPARISON, "Read the full results, method and limits")}.</p>
${stacked(
  "Version, date, sample size and source of each measured figure",
  ["Figure", "Result", "Measured version", "Date (UTC)", "Sample", "Raw run"],
  sources.map(({ label, value, m }) => [
    escape(label) + (m.calculated ? ` (sum: ${escape(m.calculated)})` : ""),
    escape(value),
    escape(m.tool),
    `<span class="nowrap">${escape(m.date)}</span>`,
    escape(`${m.n} ${m.sample}`),
    link(`${REPOSITORY}/blob/main/docs/comparison/${m.run}`, m.run),
  ]),
)}
<h2>Sources</h2>
<p>Statements about Vercel Skills without a figure come from its ${escape(DOCS.version)} documentation, read on ${escape(DOCS.date)}. Both tools change, so confirm details there.</p>
${list([
  link(DOCS.url + "README.md", `Vercel Skills ${DOCS.version} README`),
  link(DOCS.url + "docs/commands.md", "Vercel Skills command reference"),
  link(DOCS.url + "docs/agents.md", "Vercel Skills supported agents"),
  link(
    DOCS.url + "docs/troubleshooting.md#telemetry",
    "Vercel Skills telemetry",
  ),
  link(REPOSITORY, "Skillpick repository"),
  link("../openskills/", "Compare with OpenSkills"),
])}`,
  });
  pages.push({
    path: "compare/openskills/",
    title: "Skillpick and OpenSkills compared | Skillpick",
    description:
      "OpenSkills brings installed SKILL.md folders to agents through AGENTS.md. Skillpick searches a catalog by task over MCP.",
    heading: "Skillpick and OpenSkills",
    body: `${paragraphs(
      "OpenSkills installs SKILL.md folders and lists them in AGENTS.md, so agents that read that file can load a skill with a shell command. Skillpick keeps a searchable catalog outside your project and answers a task description with a short list over the command line or MCP.",
      reviewed,
    )}
<p>${link(COMPARISON, "Measured results, method and limits")}</p>
${table(
  ["Question", "OpenSkills 1.5", "Skillpick"],
  [
    [
      "Main job",
      "Install skills and expose them to agents",
      "Choose skills for a task and load them",
    ],
    [
      "How an agent sees skills",
      "Names and descriptions listed in AGENTS.md",
      "Calls a search tool and receives up to three",
    ],
    [
      "Storage",
      "Project or user skill folders",
      "A catalog cache in your home directory",
    ],
    [
      "Private skills",
      "Installs from local paths and private repositories",
      "Searches local folders after skillpick scan",
    ],
    ["License", "Apache-2.0", "MIT"],
  ],
)}
<h2>Where OpenSkills is the better choice</h2>
${list(
  [
    "You want the chosen skills committed beside your code.",
    "Your agent reads AGENTS.md but cannot use MCP.",
    "You install your own private skill repositories and want them listed for the agent.",
  ].map(escape),
)}
<h2>Where Skillpick differs</h2>
<p>Because the agent asks for matches instead of carrying a list, a large catalog does not have to be written into your project instructions. Whether that saves context for your setup depends on how many skills you would otherwise list; we have not measured it here.</p>
<h2>Sources</h2>
${list([
  link("https://github.com/numman-ali/openskills", "openskills README"),
  link(REPOSITORY, "Skillpick repository"),
  link("../vercel-skills/", "Compare with Vercel Skills"),
])}`,
  });
  pages.push({
    path: "compare/",
    title: "Compare Skillpick with other skill tools",
    description:
      "Factual comparisons with Vercel Skills and OpenSkills, including the cases where each of those is the better fit.",
    heading: "Comparisons",
    type: "CollectionPage",
    body: `${paragraphs(
      "These pages describe what each tool is for, using its own documentation, and say when you should use the other one. They avoid performance claims that have not been measured.",
      "Skill tools solve neighbouring problems: some install and update skills, others help you choose one. Read the question column first and pick by the job you need done. Many people will want one of each.",
    )}
${cards([
  [
    "vercel-skills/",
    "Vercel Skills",
    "Side-by-side table, command equivalents and how to use both.",
  ],
  ["openskills/", "OpenSkills", "Loads installed skills through AGENTS.md."],
])}
<p>Then try a search on the ${link("../", "home page")}, or read the ${link("../agents/", "setup notes")} for your assistant.</p>`,
  });

  const repos = new Map<
    string,
    { licenses: Set<string>; count: number; commit: string }
  >();
  for (const s of index.values()) {
    const entry = repos.get(s.repo) ?? {
      licenses: new Set<string>(),
      count: 0,
      commit: s.commit,
    };
    entry.licenses.add(s.license);
    entry.count++;
    repos.set(s.repo, entry);
  }
  pages.push({
    path: "licenses/",
    title: "Skill sources and licenses | Skillpick",
    description:
      "Attribution for the skill metadata in the Skillpick browser search: source repositories, licenses and revisions.",
    heading: "Sources and licenses",
    body: `${paragraphs(
      `The search on the home page holds names and short descriptions of ${index.size} skills. Those belong to their authors and are used under the licenses below. Skills whose license does not clearly permit redistribution are left out. No guide bodies are included.`,
    )}
<div class="scroll" tabindex="0" role="region" aria-label="Source repositories">
<table>
<thead><tr><th>Repository and revision</th><th>License</th><th>Skills</th></tr></thead>
<tbody>
${[...repos]
  .sort(([a], [b]) => (a.toLowerCase() < b.toLowerCase() ? -1 : 1))
  .map(
    ([repo, r]) =>
      `<tr><td>${link(`https://github.com/${repo}/tree/${r.commit}`, repo)}</td><td>${escape([...r.licenses].sort().join(", "))}</td><td>${r.count}</td></tr>`,
  )
  .join("\n")}
</tbody></table></div>
<p>License texts: ${link("https://opensource.org/license/mit", "MIT")}, ${link("https://www.apache.org/licenses/LICENSE-2.0", "Apache-2.0")}, ${link("https://creativecommons.org/licenses/by/4.0/", "CC BY 4.0")}. Descriptions are shortened to 500 characters. To request a correction or removal, ${link(`${REPOSITORY}/issues`, "open an issue")}.</p>`,
  });

  const files = new Map<string, string>();
  for (const page of pages) files.set(page.path + "index.html", render(page));
  files.set(
    "sitemap.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${["", ...pages.map((p) => p.path).sort()]
  .map((path) => `<url><loc>${ORIGIN}/${path}</loc></url>`)
  .join("\n")}
</urlset>
`,
  );
  files.set(
    "robots.txt",
    `User-agent: *\nAllow: /\nSitemap: ${ORIGIN}/sitemap.xml\n`,
  );
  files.set("llms.txt", llms());
  files.set(
    "llms-full.txt",
    llms() +
      "\n## Full walkthroughs\n\n" +
      tutorials
        .map(([slug, q, a, command, step, detail, check]) =>
          [
            "### " + q,
            ORIGIN + "/guides/" + slug + "/",
            a,
            step,
            detail,
            "    " + command.replaceAll("\n", "\n    "),
            check,
          ].join("\n\n"),
        )
        .join("\n\n") +
      "\n",
  );
  files.set(
    "404.html",
    render({
      path: "404.html",
      title: "Page not found | Skillpick",
      description: "This page does not exist.",
      heading: "Page not found",
      body: `<p>${link(ORIGIN + "/", "Go to the Skillpick home page")}</p>`,
    })
      // Served for any missing path, so every address must be absolute.
      .replace(/(href|src)="(?!https:|#|\/)([^"]*)"/g, '$1="/$2"')
      .replace(
        /<link rel="canonical"[^>]*>\n/,
        '<meta name="robots" content="noindex">\n',
      )
      .replace(/<script type="application\/ld\+json">.*<\/script>\n/, ""),
  );
  return files;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const files = renderSite();
  for (const section of SECTIONS)
    rmSync(join("site", section), { recursive: true, force: true });
  for (const [name, content] of files) {
    const file = join("site", name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  const pages = readdirSync("site", { recursive: true }).filter((f) =>
    String(f).endsWith("index.html"),
  ).length;
  console.log(`Wrote ${files.size} files; site has ${pages} pages.`);
}
