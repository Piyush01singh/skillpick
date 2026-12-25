import { brief } from "../../core/src/tiers";

// Keep a reply within 300 tokens. The result id already names the source
// repository, so repeat fields go first, then the summaries get shorter. A
// recommendation is dropped last.
export function fit<
  T extends {
    results: { source?: string; about?: string }[];
    uncovered?: string[];
  },
>(reply: T, count: (text: string) => number): T {
  const over = (r: T) => count(JSON.stringify(r)) > 300;
  let out = reply;
  if (over(out))
    out = { ...out, results: out.results.map(({ source: _, ...x }) => x) };
  for (const length of [90, 60])
    if (over(out))
      out = {
        ...out,
        results: out.results.map((x) =>
          x.about ? { ...x, about: brief(x.about, length) } : x,
        ),
      };
  if (over(out) && out.uncovered)
    out = { ...out, uncovered: out.uncovered.map((x) => x.slice(0, 32)) };
  if (over(out))
    out = { ...out, results: out.results.map(({ about: _, ...x }) => x) };
  out = { ...out, results: [...out.results] };
  while (out.results.length && over(out)) out.results.pop();
  return out;
}
