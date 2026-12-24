import type { SkillRecord } from "./schema";
export const review = "review before running scripts";
export const linked = (s: SkillRecord) =>
  s.tier === "link-only" || !!s.link_only;
export const visible = (s: SkillRecord, enabled = false) =>
  s.tier !== "excluded" && (s.tier !== "pack:security-research" || enabled);
export function label(s: SkillRecord) {
  const warning =
    s.tier === "pack:security-research"
      ? "Security research: " + review
      : s.tier === "caution" || s.risk.findings.length
        ? review
        : undefined;
  return {
    tier: s.tier,
    ...(linked(s) ? { link_only: true } : {}),
    ...(warning ? { warning } : {}),
  };
}
export function priority(s: SkillRecord) {
  return s.tier === "standard" ? 0 : s.tier === "caution" ? 2 : 1;
}

// One line that tells an assistant what a guide is for, cut at a sentence or
// word. Three results differ mostly in what they cover, and matched words
// alone do not show it.
export function brief(description: string, length = 120) {
  const text = description.replace(/\s+/g, " ").trim();
  const sentence = text.match(/^.{20,}?[.!?](?=\s|$)/)?.[0] ?? text;
  if (sentence.length <= length) return sentence;
  const cut = text.slice(0, length - 1);
  return (
    cut
      .slice(0, Math.max(cut.lastIndexOf(" "), length / 2))
      .replace(/[\s,;:.\u2014-]+$/, "") + "\u2026"
  );
}
