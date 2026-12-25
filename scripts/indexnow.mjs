// Run after production deployment. Only explicit, live canonical pages are eligible.
import { readdirSync, readFileSync } from "node:fs";
const origin = "https://skillpick-site.vercel.app";
const keys = readdirSync("site").filter((x) => /^[a-f0-9]{32}\.txt$/.test(x));
if (keys.length !== 1) throw Error("Expected one IndexNow proof file");
const key = keys[0].slice(0, -4);
const sitemap = readFileSync("site/sitemap.xml", "utf8").replaceAll(
  "\r\n",
  "\n",
);
const entries = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const paths = process.argv.slice(2);
const urls =
  paths.length === 1 && paths[0] === "--all"
    ? entries
    : [...new Set(paths.map((path) => origin + path))];
if (
  !urls.length ||
  urls.some((u) => !entries.includes(u) || new URL(u).origin !== origin)
)
  throw Error(
    "Pass changed paths from the sitemap or --all for a complete site migration",
  );
async function get(url) {
  const res = await fetch(url, {
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok || /noindex/i.test(res.headers.get("x-robots-tag") || ""))
    throw Error(url + " " + res.status);
  return (await res.text()).replaceAll("\r\n", "\n");
}
if (
  (await get(origin + "/" + keys[0])).trim() !== key ||
  (await get(origin + "/sitemap.xml")) !== sitemap
)
  throw Error("Check the production key and sitemap");
const pending = [...urls];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (pending.length) {
      const url = pending.pop();
      const html = await get(url);
      if (
        !html.includes('rel="canonical" href="' + url + '"') ||
        html.includes("noindex")
      )
        throw Error("Not indexable: " + url);
    }
  }),
);
console.log("Verified production canonicals:", urls.length);
const result = await fetch("https://api.indexnow.org/indexnow", {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify({ host: new URL(origin).hostname, key, urlList: urls }),
  signal: AbortSignal.timeout(30000),
});
console.log("IndexNow", result.status, (await result.text()).slice(0, 250));
if (![200, 202].includes(result.status)) process.exitCode = 1;
