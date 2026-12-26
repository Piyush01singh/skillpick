import type { Match } from "../../core/src/router";
import { stripVTControlCharacters } from "node:util";

export function plain(value: string) {
  return stripVTControlCharacters(value)
    .replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, " ")
    .trim();
}

// Let the terminal wrap long names and warnings without losing content.
export function formatSearch(reply: {
  results: Match[];
  engine: string;
  tip?: string;
  uncovered?: string[];
}) {
  const count = reply.results.length;
  const lines = [
    count === 0 ? "No matches" : count === 1 ? "1 skill" : count + " skills",
  ];
  for (const hit of reply.results) {
    lines.push(
      "",
      hit.order + ". " + plain(hit.name),
      ...(hit.about ? ["   " + plain(hit.about)] : []),
      "   " + plain(hit.why),
      "   " + plain(hit.id),
    );
    if (hit.link_only || hit.tier === "link-only")
      lines.push("   Link only. Opening may require network access.");
    if (hit.light) lines.push("   Lightweight guide");
    if (hit.has_scripts)
      lines.push("   Contains scripts. Review before running.");
    if (hit.warning) lines.push("   Warning: " + plain(hit.warning));
  }
  if (reply.uncovered?.length)
    lines.push("", "Not covered: " + reply.uncovered.map(plain).join("; "));
  if (reply.tip) lines.push(plain(reply.tip));
  if (!count) lines.push("Try a framework name or a more specific task.");
  lines.push("", "Local search · " + plain(reply.engine));
  return lines.join("\n");
}

export function formatTry(
  result: Parameters<typeof formatSearch>[0] & {
    query: string;
    catalog: { version: string; cliVersion: string; skills: number };
    cache: { path: string; bytes: number; remove: string };
    nextSteps: string[];
  },
  { cached, connected }: { cached: boolean; connected: boolean },
) {
  const { catalog, cache } = result;
  const lines = [
    'Task: "' + plain(result.query) + '"',
    "",
    formatSearch(result),
    "",
    "Source: " +
      (catalog.version === "unknown"
        ? "local catalog without a release manifest, "
        : cached
          ? "Skillpick " +
            plain(catalog.version) +
            " catalog on this computer, "
          : "signed Skillpick " +
            plain(catalog.version) +
            " catalog from GitHub, ") +
      catalog.skills +
      " skills (" +
      (cached ? "already cached, no download" : "downloaded and verified now") +
      ")",
    result.engine === "hybrid"
      ? "Mode: hybrid (keyword search and local models)"
      : "Mode: light (keywords and a word table, no models downloaded)",
    "Cached: " +
      cache.path +
      " (" +
      (cache.bytes / 1048576).toFixed(1) +
      " MiB)",
    "Remove: " +
      cache.remove +
      (connected ? " (also disconnects your connected assistants)" : ""),
    "No assistant settings were changed.",
  ];
  if (catalog.version !== "unknown" && catalog.version !== catalog.cliVersion)
    lines.push(
      "This cache is older or newer than this CLI. Run skillpick update to match.",
    );
  lines.push(
    "",
    connected
      ? "Check your setup and explore this project:"
      : "Connect an assistant using the cached catalog:",
    ...result.nextSteps.map((x) => "  " + x),
  );
  if (!connected)
    lines.push(
      "Restart your assistant after connecting. Run skillpick update for optional models.",
    );
  lines.push(
    'Ask your connected assistant: "Use Skillpick to find a testing guide. Show the matches and wait."',
  );
  return lines.join("\n");
}
