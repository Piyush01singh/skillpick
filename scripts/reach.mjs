// Run from the repository with gh authenticated. No visitor data is collected.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
const dir = ".cache/skillpick-reach";
mkdirSync(dir, { recursive: true });
const repo = "Piyush01singh/skillpick";
const api = (path) =>
  JSON.parse(
    execFileSync("gh", ["api", "repos/" + repo + path], { encoding: "utf8" }),
  );
const root = api("");
const views = api("/traffic/views");
const clones = api("/traffic/clones");
const refs = api("/traffic/popular/referrers");
const response = await fetch(
  "https://api.npmjs.org/downloads/range/last-month/@piyush01singh%2Fskillpick",
  { signal: AbortSignal.timeout(30000) },
);
if (!response.ok) throw Error("npm downloads unavailable: " + response.status);
const { downloads, end, start } = await response.json();
const sum = (a) => a.reduce((n, d) => n + d.downloads, 0);
const week = sum(downloads.slice(-7)),
  previous = sum(downloads.slice(-14, -7));
const date = new Date().toISOString().slice(0, 10);
const row = {
  date,
  stars: root.stargazers_count,
  forks: root.forks_count,
  views: views.count,
  visitors: views.uniques,
  cloners: clones.uniques,
  week,
  month: sum(downloads),
};
const path = dir + "/history.json";
const history = existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : [];
const rows = [row, ...history.filter((r) => r.date !== date)].slice(0, 365);
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const table = (keys, data) =>
  "<div><table><thead><tr>" +
  keys.map((k) => "<th>" + esc(k) + "</th>").join("") +
  "</tr></thead><tbody>" +
  data
    .map(
      (r) =>
        "<tr>" +
        keys.map((k) => "<td>" + esc(r[k]) + "</td>").join("") +
        "</tr>",
    )
    .join("") +
  "</tbody></table></div>";
const peak = Math.max(1, ...downloads.map((d) => d.downloads));
const html = `<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Skillpick reach</title>
<style>body{max-width:980px;margin:auto;padding:5vw;font:16px/1.6 system-ui;color:#181928}h1{font-size:42px;letter-spacing:-2px;margin:0}h2{margin-top:32px}div{overflow:auto}table{width:100%;border-collapse:collapse;text-align:left}th,td{padding:10px;border-bottom:1px solid #ddd}th{color:#5541cf}section{display:flex;align-items:end;height:165px;gap:4px}i{background:#624bdf;flex:1;border-radius:4px 4px 0 0}p{max-width:72ch}small{color:#59576b}</style>
<small>LOCAL REPORT · ${date} UTC</small><h1>Skillpick reach</h1>
<h2>${week} npm downloads in seven days</h2>
<p>The previous seven days had ${previous}. The full reporting period had ${row.month} downloads. Hover over a bar for the daily count.</p>
<section>${downloads.map((d) => `<i title="${esc(d.day)} · ${Number(d.downloads)}" style="height:${(100 * d.downloads) / peak}%"></i>`).join("")}</section>
<small>${esc(start)} to ${esc(end)} · peak ${peak} downloads per day</small>
<h2>Snapshots</h2><p>GitHub views, unique visitors and unique cloners cover the trailing 14 days. Stars and forks are current totals. Week and month are rolling npm download counts.</p>
${table(Object.keys(row), rows)}
<h2>GitHub referral sources</h2>${table(["referrer", "count", "uniques"], refs)}
<h2>What remains unknown</h2><p>Downloads and clones can include automated jobs. The site records no search or clipboard events. Weekly active users, repeat searches and website conversion are unmeasured. Review voluntary onboarding feedback separately.</p>
<details><summary>Daily npm data</summary>${table(["day", "downloads"], downloads)}</details></html>`;
writeFileSync(path, JSON.stringify(rows, null, 2));
writeFileSync(dir + "/index.html", html);
console.log(row, dir + "/index.html");
