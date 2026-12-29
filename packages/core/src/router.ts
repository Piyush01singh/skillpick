import { guideForBrief } from "./brief";
import { decompose, isVague, plainLanguage } from "./decompose";
import type { AdaptiveIndex } from "./adaptive";
import type { LightIndex, Ranked } from "./lexicon";
import { EvidenceIndex, informative, normalizeQuery } from "./evidence";
import { CapabilityIndex } from "./capabilities";
import { isDetailed } from "./ranker";
import {
  brief as summary,
  label,
  priority,
  translated,
  visible,
} from "./tiers";
import MiniSearch from "minisearch";
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { Agent, SkillRecord } from "./schema";
import type { Models } from "./models";
export const sha = (value: string | Buffer) =>
  createHash("sha256").update(value).digest("hex");
export function stack(cwd: string) {
  const signals = new Set<string>();
  try {
    for (const name of readdirSync(cwd).slice(0, 2000)) {
      if (
        /^(Dockerfile|go.mod|Gemfile|Cargo.toml|pubspec.yaml|composer.json|pyproject.toml|package.json)$|\.tf$|k8s.*\.ya?ml$/i.test(
          name,
        )
      )
        signals.add(name.toLowerCase());
      if (
        [
          "package.json",
          "composer.json",
          "pyproject.toml",
          "go.mod",
          "Cargo.toml",
          "Gemfile",
          "pubspec.yaml",
        ].includes(name)
      ) {
        try {
          const p = join(cwd, name),
            stat = lstatSync(p);
          if (!stat.isFile() || stat.size > 262144) continue;
          const data = readFileSync(p, "utf8");
          if (name.endsWith(".json")) {
            const j = JSON.parse(data);
            for (const k of Object.keys({
              ...j.dependencies,
              ...j.devDependencies,
              ...j.require,
            }))
              signals.add(k.toLowerCase());
          } else
            for (const m of data.matchAll(
              /^\s*(?:gem\s+)?["']?([\w./-]+)["']?\s*(?:[=:]| v\d|,)/gm,
            ))
              signals.add(m[1].toLowerCase());
        } catch {
          continue;
        }
      }
    }
  } catch {
    return [];
  }
  return [...signals].sort();
}
export function cosine(a: Float32Array, b: Float32Array) {
  let dot = 0,
    x = 0,
    y = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    x += a[i] ** 2;
    y += b[i] ** 2;
  }
  return dot / Math.sqrt(x * y) || 0;
}
export function rrf(...lists: string[][]) {
  const scores = new Map<string, number>();
  for (const list of lists)
    list
      .slice(0, 50)
      .forEach((id, i) => scores.set(id, (scores.get(id) || 0) + 1 / (61 + i)));
  return [...scores.keys()].sort(
    (a, b) => scores.get(b)! - scores.get(a)! || a.localeCompare(b),
  );
}
export interface Context {
  intents?: string[];
  technologies?: string[];
  task_type?: string;
  agent?: Agent;
  bash?: boolean;
  blocked?: string[];
  pinned?: string[];
  stack?: string[];
  force?: string;
  preferred_by_family?: Record<string, string>;
}
export const options = {
  fields: ["name", "description", "family", "triggers"],
  storeFields: [],
  tokenize: (s: string) =>
    s
      .toLowerCase()
      .split(/[^\p{L}\p{N}+#]+/u)
      .filter(Boolean),
};
export function index(skills: SkillRecord[]) {
  const bm = new MiniSearch(options);
  bm.addAll(skills.map((s) => ({ ...s, triggers: s.triggers.join(" ") })));
  return bm;
}
export type Match = ReturnType<typeof label> & {
  id: string;
  name: string;
  source?: string;
  // What the guide is for, in its author's words.
  about?: string;
  why: string;
  confidence: number;
  order: number;
  has_scripts: boolean;
  light: boolean;
};
// `certainty` is the learned ranker's probability for the first result. It
// steers merging and never leaves the router.
type Searched = Reply & { certainty?: number };
type Reply = {
  results: Match[];
  engine: "cache" | "keyword-only" | "hybrid";
  tip?: string;
  uncovered?: string[];
};

// Chinese, Japanese and Korean text often runs straight into an English name
// ("nuxtでブログ"), which would otherwise read as one unknown word. This marks
// the places where the two scripts meet.
const mixedScript =
  /(?<=[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af])(?=[a-z0-9])|(?<=[a-z0-9+#])(?=[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af])/g;

// Remove assistant invocations and unambiguous response-format requests.
// Only drop trailing preferences after a separate task. "Write a summary"
// by itself, or "summarize this report", is still a real search.
function searchText(text: string) {
  return text
    .replace(
      /^(?:hey [\w-]+,?\s+)?(?:please )?(?:use skillpick to |\/skills\s+)/,
      "",
    )
    .replace(
      /^(?:my |our |the )?(?:task|goal|request)(?: today)? is (?:to )?/,
      "",
    )
    .replace(
      /^(?:please )?(?:walk|guide|take) me through (?:this|it)(?: step by step)?:\s+/,
      "",
    )
    .replace(/,?\s+(?:thanks(?: for your help)?|thank you)[!.]*$/, "")
    .replace(
      /(?:[.,?!:;\u2014\u2013]|\s+and|\s+please,?)\s*(?:please )?(?:keep (?:it|this|the answer) (?:simple|brief|short|concise)|(?:outline|explain|describe) (?:the|your) (?:approach|reasoning|steps)(?: first)?|(?:give|send|provide)(?: me)? a (?:short|brief|concise) (?:summary|recap))[.!]*$/,
      "",
    )
    .trim();
}

function published({ results, engine, tip }: Searched): Reply {
  return { results, engine, ...(tip ? { tip } : {}) };
}

// Ranker probability at which a specific guide outranks a brief rule. Chosen on
// reserved catalog prompts and the public suites (benchmarks/ROUTING.md).
const BRIEF_OVERRIDE = 0.9;
// Brief rules read a few words. A detailed request says more than they can
// see, so its own best guide needs less certainty to lead.
const DETAILED_OVERRIDE = 0.5;
// One detailed request often reads like several goals ("fix X and add Y"). The
// guide for the whole request leads when it is this certain and either beats
// the first part's guide by the margin, or the wording is prose: long parts
// and no "then" or "finally".
const WHOLE_REQUEST = { certainty: 0.4, margin: 0.2, partWords: 7 };
const sequenced = /\b(?:then|finally|lastly|next|after that|afterwards?)\b|;/;

export class Router {
  private byId: Map<string, SkillRecord>;
  private evidence: EvidenceIndex;
  private capabilities: CapabilityIndex;
  private cache = new Map<string, Reply>();
  // Translated copy to the English guide it was made from.
  private originals = new Map<string, SkillRecord>();
  constructor(
    readonly skills: SkillRecord[],
    private bm = index(skills),
    private model?: Models,
    private vectors = new Float32Array(),
    private excerpt: (s: SkillRecord) => string = () => "",
    private threshold = 0.56,
    private research = () => false,
    private rerankLimit = 20,
    readonly adaptive?: AdaptiveIndex,
    private light?: LightIndex,
  ) {
    this.byId = new Map(skills.map((s) => [s.id, s]));
    const guide = (s: SkillRecord) => s.source.repo + "\n" + s.name;
    const english = new Map(
      skills.filter((s) => !translated(s)).map((s) => [guide(s), s]),
    );
    for (const s of skills) {
      const original = translated(s) && english.get(guide(s));
      if (original) this.originals.set(s.id, original);
    }
    this.evidence = adaptive?.evidence ?? new EvidenceIndex(skills);
    this.capabilities = adaptive?.capabilities ?? new CapabilityIndex(skills);
  }
  async find(task: string, c: Context = {}): Promise<Reply> {
    let q = String(task ?? "")
      .slice(0, 16384)
      .toLowerCase()
      .trim()
      .replace(/\s+/g, " ");
    q = searchText(q).replace(mixedScript, " ");
    if (q.length > 512) {
      const cleaned = q
        .replace(/\b0x[0-9a-f]{6,}\b/g, " ")
        .replace(/\b[0-9a-f]{24,}\b/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      const words = cleaned.split(/\s+/);
      q =
        words.length > 460
          ? new Set(words.slice(0, 200)).size >= 15
            ? [...words.slice(0, 200), ...words.slice(-260)].join(" ")
            : words.slice(0, 460).join(" ")
          : cleaned;
    }
    const enabled = this.research(),
      key = sha(JSON.stringify([q, c, enabled])),
      hit = this.cache.get(key);
    if (hit) return { ...hit, engine: "cache" };
    if (!c.force) {
      const conflict =
        (/\bstatic (?:site|website)\b/.test(q) &&
          /\bserver[- ]side database\b/.test(q)) ||
        (/\bcompletely offline\b/.test(q) && /\bhosted api\b/.test(q)) ||
        /\buse (\w+)\b.*\b(?:do not|don't|without) (?:use |using )?\1\b/.test(q);
      if (conflict) {
        const reply: Reply = {
          results: [],
          engine: this.model && this.vectors.length > 0 ? "hybrid" : "keyword-only",
          tip: "Conflicting requirements detected; please clarify which constraint takes priority.",
        };
        return this.remember(key, reply);
      }
      q = normalizeQuery(q);
      q = q.replace(
        /\b(?:migrate|convert|move)\s+(?:my\s+|from\s+)?[\w.+-]+(?:\s+app(?:lication)?)?\s+to\s+([\w.+-]+)/g,
        "migrate to $1",
      );
    }
    const excluded = this.evidence.exclusions(c.force ? "" : q);
    if (!c.force && excluded.text !== q) {
      q = excluded.text;
      c = {
        ...c,
        intents: c.intents?.filter(excluded.keep),
        technologies: c.technologies?.filter(excluded.keep),
      };
    }
    const hinted = c.intents?.length || c.technologies?.length;
    if (!c.force && !hinted && isVague(q)) {
      const reply: Reply = {
        results: [],
        engine: this.model && this.vectors.length > 0 ? "hybrid" : "keyword-only",
        tip: "Say what you are working on, such as the framework, file type or outcome.",
      };
      return this.remember(key, reply);
    }
    const { parts, listed } = c.force
      ? { parts: [q], listed: false }
      : decompose(q);
    const intents = [
      ...new Set(c.intents?.map((t) => t.trim().toLowerCase()).filter(Boolean)),
    ];
    const goals = c.force
      ? [q]
      : parts.length > 1
        ? parts
        : intents.length > 1
          ? intents.map((t) => q + " " + t)
          : [q];
    const context = { ...c, blocked: [...(c.blocked ?? []), ...excluded.ids] };
    // Retry in technical vocabulary only when the user's words find nothing.
    const search = async (text: string, context: Context) => {
      const reply = await this.search(text, context, enabled);
      const plain = c.force ? text : plainLanguage(text);
      return reply.results.length || plain === text
        ? reply
        : this.search(plain, context, enabled);
    };
    let reply: Reply;
    if (goals.length === 1)
      reply = published(await search(goals[0], context));
    else {
      for (const id of this.capabilities.search(q).excluded)
        context.blocked.push(id);
      const replies: Searched[] = [];
      for (const goal of goals.slice(0, 5))
        replies.push(await search(goal, { ...context, intents: undefined }));
      const full = parts.length > 1 ? await this.search(q, context, enabled) : undefined;
      const results: Match[] = [];
      const canAdd = (x: Match) =>
        results.every((y) => this.compatiblePair(x.id, y.id));
      const maxPartConf = Math.max(
        0,
        ...replies.map((r) => r.results[0]?.confidence ?? 0),
      );
      const answeredParts = replies.filter((r) => r.results.length > 0).length;
      const firstPart = replies.find((r) => r.results.length);
      const whole = full?.certainty ?? 0;
      // Light confidences sit close together, so a request that says "then"
      // keeps its own order.
      const steps = !!this.light && /\bthen\b/.test(q);
      if (
        !listed &&
        full?.results[0] &&
        ((parts.length === 2 &&
          !steps &&
          full.results[0].confidence >= maxPartConf - 0.08) ||
          (parts.length >= 3 &&
            answeredParts < 3 &&
            full.results[0].confidence >= maxPartConf - 0.02) ||
          (isDetailed(q) &&
            whole >= WHOLE_REQUEST.certainty &&
            (whole > (firstPart?.certainty ?? 0) + WHOLE_REQUEST.margin ||
              (!sequenced.test(q) &&
                q.split(" ").length > WHOLE_REQUEST.partWords * parts.length))))
      ) {
        results.push({ ...full.results[0], order: 1 });
      }
      // Splitting can turn one goal into two fragments. When more parts have an
      // answer than fit, keep the surest ones, still in the order requested.
      const kept = new Set(
        replies
          .filter((r) => r.results.length)
          .sort((a, b) => (b.certainty ?? 0) - (a.certainty ?? 0))
          .slice(0, 3 - results.length),
      );
      for (const part of replies) {
        if (results.length >= 3) break;
        if (answeredParts > 3 && !kept.has(part)) continue;
        // Its best guide is already listed, so leave the slot to another goal.
        if (results.some((x) => x.id === part.results[0]?.id)) continue;
        const choice = part.results.find((x) => canAdd(x));
        if (choice) {
          const choiceSkill = this.byId.get(choice.id)!;
          const fullSameFam =
            parts.length >= 3 &&
            full?.results[0] &&
            this.byId.get(full.results[0].id)?.family === choiceSkill.family &&
            full.results[0].confidence > choice.confidence &&
            canAdd(full.results[0])
              ? full.results[0]
              : undefined;
          results.push({
            ...(fullSameFam ?? choice),
            order: results.length + 1,
          });
        }
      }
      if (results.length < 3 && full) {
        for (const x of full.results) {
          if (results.length >= 3) break;
          if (canAdd(x)) results.push({ ...x, order: results.length + 1 });
        }
      }
      reply = results.length
        ? { results, engine: replies[0].engine }
        : published(await this.search(q, context, enabled));
      // Say which goals none of the returned guides was found for.
      const chosen = new Set(reply.results.map((x) => x.id));
      const uncovered = goals
        .map((goal, i) => ({
          goal: parts.length > 1 ? goal : intents[i],
          found: replies[i]?.results.some((x) => chosen.has(x.id)),
        }))
        .filter((x) => !x.found)
        .map((x) => x.goal.slice(0, 60));
      if (reply.results.length && uncovered.length)
        reply = { ...reply, uncovered: uncovered.slice(0, 3) };
    }
    return this.remember(key, reply);
  }

  private remember(key: string, reply: Reply) {
    if (this.cache.size >= 128 && !this.cache.has(key))
      this.cache.delete(this.cache.keys().next().value!);
    this.cache.set(key, reply);
    return reply;
  }

  // A rule for common briefs names one general guide from a few words. It is a
  // good default, but it cannot see the rest of the request: let a specific
  // guide the ranker is sure about lead, and fill the open slots.
  private withBrief(pick: Match, found: Searched, detail: boolean): Searched {
    // Light search is often sure about one word ("a pet grooming website"), so
    // there only a detailed request may move the general guide.
    const lead =
      (detail || !this.light) &&
      (found.certainty ?? 0) >= (detail ? DETAILED_OVERRIDE : BRIEF_OVERRIDE);
    const picks = [pick];
    for (const [i, x] of found.results.entries()) {
      if (picks.length >= 3) break;
      if (!picks.every((y) => this.compatiblePair(x.id, y.id))) continue;
      if (i === 0 && lead) picks.unshift(x);
      else picks.push(x);
    }
    let ceiling = 1;
    const results = picks.map((x, i) => {
      ceiling = Math.min(x.confidence, +(ceiling - 0.01).toFixed(3));
      return { ...x, confidence: ceiling, order: i + 1 };
    });
    return {
      results,
      engine: found.engine,
      certainty: lead ? found.certainty : BRIEF_OVERRIDE,
    };
  }

  // Light search has no exact-name rule of its own. A guide the request names
  // leads, even when the rest of the request points elsewhere.
  private keepNamed(
    ranked: Ranked,
    matches: { id: string; relevance: number }[],
  ) {
    const named = matches.find((m) => m.relevance === 1);
    if (!named) return;
    ranked.delete(named.id);
    const rest = [...ranked];
    ranked.clear();
    ranked.set(named.id, 0.99);
    for (const [id, value] of rest) ranked.set(id, Math.min(value, 0.98));
  }

  private compatiblePair(a: string, b: string) {
    const x = this.byId.get(a)!,
      y = this.byId.get(b)!;
    return (
      x.family !== y.family &&
      x.name !== y.name &&
      !x.conflicts_with.includes(y.id) &&
      !y.conflicts_with.includes(x.id) &&
      !x.supersedes.includes(y.id) &&
      !y.supersedes.includes(x.id)
    );
  }

  private async search(
    q: string,
    c: Context,
    enabled: boolean,
    briefs = true,
  ): Promise<Searched> {
    // Preserve the user's task. Optional host hints add retrieval terms
    // and never change compatibility, force or project preferences.
    const hints = [...(c.intents ?? []), ...(c.technologies ?? [])]
      .map((t) => t?.toLowerCase().trim())
      .filter((t): t is string => !!t && !q.includes(t));
    if (!c.force && hints.length)
      q += " " + [...new Set(hints)].join(" ").slice(0, 320);
    const capabilities = this.capabilities.search(q);
    const hybrid = !!this.model && this.vectors.length > 0;
    const terms = new Set(
      options
        .tokenize(q)
        .filter(
          (t) =>
            ![
              "a",
              "in",
              "and",
              "to",
              "the",
              "for",
              "i",
              "my",
              "is",
              "it",
              "can",
              "you",
              "how",
              "with",
              "please",
              "help",
              "on",
              "this",
              "of",
              "an",
            ].includes(t),
        ),
    );
    const adaptive = hybrid && !c.force ? this.adaptive : undefined;
    // Without the models, word vectors still search by meaning.
    const light = !hybrid && !c.force ? this.light : undefined;
    const compatible = (s: SkillRecord | undefined): s is SkillRecord =>
      !!s &&
      visible(s, enabled) &&
      (c.force === s.id || !capabilities.excluded.has(s.id)) &&
      !c.blocked?.includes(s.id) &&
      // Catalogs do not rate every assistant. Unrated ones see everything.
      (!c.agent ||
        (s.compat as Partial<Record<Agent, string>>)[c.agent] !== "no");
    const allowed = (s: SkillRecord | undefined): s is SkillRecord =>
      compatible(s) &&
      (c.bash !== false ||
        !(s.requires.bash || s.has_scripts) ||
        !!s.light_version_path);
    const brief =
      briefs && !c.force ? guideForBrief(this.skills, q, allowed) : undefined;
    const lexical =
      terms.size && !adaptive && !light && !brief
        ? this.bm
            .search([...terms].join(" "), {
              boost: { name: 3, description: 2 },
            })
            .sort(
              (a, b) =>
                b.score - a.score ||
                priority(this.byId.get(String(a.id))!) -
                  priority(this.byId.get(String(b.id))!),
            )
            .map((x) => String(x.id))
            .filter((id) => {
              const s = this.byId.get(id);
              return allowed(s);
            })
        : [];
    let dense: string[] = [];
    let ranked:
      | Awaited<ReturnType<AdaptiveIndex["rerank"]>>
      | Ranked
      | undefined;
    if (hybrid && terms.size && !brief) {
      const semantic =
        c.task_type && !c.force ? q + " (" + c.task_type.slice(0, 48) + ")" : q;
      const v = await this.model!.embed(semantic);
      if (adaptive)
        ranked = await adaptive.rerank(
          q,
          v,
          this.vectors,
          this.skills.filter(allowed),
          this.model!,
          capabilities,
        );
      else
        dense = this.skills
          .filter(allowed)
          .map((s) => ({
            id: s.id,
            score: Math.max(
              ...s.chunk_ids.map((k) =>
                cosine(v, this.vectors.subarray(+k * 384, +k * 384 + 384)),
              ),
            ),
          }))
          .sort(
            (a, b) =>
              b.score - a.score ||
              priority(this.byId.get(a.id)!) - priority(this.byId.get(b.id)!),
          )
          .map((x) => x.id);
    }
    // The learned ranker already weighs lexical, capability and name
    // evidence. Heuristic fallbacks must not override its abstention.
    const learned = !!(ranked && "learned" in ranked && ranked.learned);
    const evidence =
      !c.force && !brief && terms.size
        ? this.evidence.search(q, allowed)
        : undefined;
    const matches =
      hybrid && evidence?.plainFallback ? [] : (evidence?.matches ?? []);
    const byCapability = [...capabilities.hits]
      .filter(([id, x]) => allowed(this.byId.get(id)) && x.words.length >= 2)
      .sort((a, b) => b[1].score - a[1].score);
    const [first, second] = byCapability;
    if (
      !c.force &&
      first &&
      first[1].score >= 0.55 &&
      first[1].score >= 1.3 * (second?.[1].score ?? 0) &&
      (first[1].words.length >= 3 || first[1].score > 1.05) &&
      !matches.length
    ) {
      matches.unshift({
        id: first[0],
        relevance: Math.min(0.98, 0.58 + first[1].score * 0.3),
        why: "Matches " + first[1].words.slice(0, 4).join(", ").slice(0, 48),
      });
    }
    const distinctive =
      !c.force && !brief && terms.size
        ? this.evidence.distinctive(q, allowed)
        : undefined;
    if (distinctive && !matches.some((m) => m.relevance === 1))
      matches.splice(0, matches.length, distinctive);
    if (
      ranked?.uncertain &&
      (evidence?.terms.size ?? 0) > 2 &&
      !distinctive &&
      !matches.some((x) => x.relevance === 1) &&
      (!evidence?.plainFallback || !evidence.matches.length)
    )
      matches.length = 0;
    if (brief)
      matches.splice(0, matches.length, {
        id: brief.skill.id,
        why: brief.why,
        relevance: 0.96,
      });
    if (light && terms.size && !brief) {
      ranked = light.rank(q, this.skills.filter(allowed));
      this.keepNamed(ranked, matches);
    }
    const ids = c.force
      ? [c.force]
      : ranked
        ? [...ranked.keys()]
        : rrf(lexical, dense);
    const byScore = hybrid || (!!light && !brief);
    const useMatches = matches.length && !byScore;
    const candidates = [...new Set(useMatches ? matches.map((x) => x.id) : ids)]
      .map((id) => this.byId.get(id))
      .filter(allowed)
      .slice(0, hybrid ? this.rerankLimit : 20);
    const scored: { s: SkillRecord; score: number; why: string }[] = [];
    function scoreSkill(
      s: SkillRecord,
      relevance: number,
      why: string,
      context: number,
    ) {
      const score = c.force
        ? 1
        : Math.min(
            1,
            ((byScore ? 0.86 : 0.8) * relevance +
              0.12 * context +
              (byScore ? 0.02 : 0.08) * s.quality.score +
              (c.pinned?.includes(s.id) ||
              c.preferred_by_family?.[s.family] === s.id
                ? 0.1
                : 0)) *
              (/[^\x00-\x7f]/.test(q) ? 0.92 : 1),
          );
      return { s, score, why };
    }
    for (const s of candidates) {
      const words = new Set(
        options.tokenize(
          [s.name, s.description, s.family, ...s.triggers].join(" "),
        ),
      );
      const common = [...terms].filter((t) => words.has(t));
      const context = c.stack?.some((t) => words.has(t)) ? 1 : 0;
      const match = matches.find((x) => x.id === s.id);

      if (
        !byScore &&
        evidence &&
        !match &&
        (!evidence.terms.size ||
          (terms.size <= 3 && common.length < terms.size) ||
          (common.filter(informative).length < 3 &&
            !this.evidence.hasTechnicalTerm(common) &&
            !common.some((t) => options.tokenize(s.name).includes(t)) &&
            common.length < terms.size) ||
          common.filter((t) => evidence.terms.has(t)).length <
            Math.min(2, evidence.terms.size))
      )
        continue;
      const relevance =
        byScore && !brief
          ? (ranked?.get(s.id) ??
            (await this.model!.rank(
              q,
              s.name + " " + s.description + " " + this.excerpt(s),
            )))
          : (match?.relevance ??
            Math.min(
              1,
              (common.length / Math.max(1, terms.size)) * 0.65 +
                Math.min(0.35, common.length * 0.175),
            ));
      const why = common.length
        ? "Matches " + common.slice(0, 4).join(", ").slice(0, 48)
        : "Relevant to " +
          s.family.slice(0, 40).split(/\s+/).slice(0, 8).join(" ");
      const item = scoreSkill(
        s,
        relevance,
        useMatches && match ? match.why : why,
        context,
      );
      if (
        !c.force &&
        !match &&
        item.score < 0.62 &&
        common.length &&
        !common.some(informative)
      )
        continue;
      if (item.score >= this.threshold) scored.push(item);
    }
    // Broad synonyms can recover an empty search, but should never
    // replace a result already supported by the model or catalog.
    if (
      hybrid &&
      !learned &&
      !scored.length &&
      !matches.length &&
      evidence?.plainFallback
    )
      matches.push(...evidence.matches);
    // Give a corroborated metadata match a chance when the reranker
    // abstained or only found a weak passage. Preserve strong model hits.
    if (
      hybrid &&
      !learned &&
      matches.length &&
      !scored.some((x) => x.score >= 0.6)
    ) {
      const fallback = matches
        .filter((m) => !ranked?.has(m.id) || ranked.get(m.id)! >= 0.55)
        .map((m) => {
          const s = this.byId.get(m.id)!;
          const words = new Set(options.tokenize(s.name + " " + s.description));
          return scoreSkill(
            s,
            m.relevance,
            m.why,
            c.stack?.some((t) => words.has(t)) ? 1 : 0,
          );
        })
        .filter((x) => x.score >= this.threshold);
      if (fallback.length) scored.splice(0, scored.length, ...fallback);
    }
    if (
      hybrid &&
      !learned &&
      !ranked?.size &&
      distinctive &&
      matches[0] === distinctive &&
      (!ranked?.has(distinctive.id) || ranked.get(distinctive.id)! >= 0.55)
    ) {
      const s = this.byId.get(distinctive.id)!;
      const item = scoreSkill(s, distinctive.relevance, distinctive.why, 0);
      const existing = scored.find((x) => x.s.id === distinctive.id);
      if (existing) existing.score = Math.max(existing.score, item.score);
      else if (item.score >= this.threshold) scored.push(item);
    }
    scored.sort(
      (a, b) =>
        b.score - a.score ||
        priority(a.s) - priority(b.s) ||
        a.s.id.localeCompare(b.s.id),
    );
    const picks: typeof scored = [];
    function add(item: (typeof scored)[number]) {
      const { s } = item;
      if (
        picks.length >= 3 ||
        picks.some(
          ({ s: p }) =>
            p.family === s.family ||
            p.name === s.name ||
            p.conflicts_with.includes(s.id) ||
            s.conflicts_with.includes(p.id),
        ) ||
        scored.some((x) => x.s.supersedes.includes(s.id))
      )
        return;
      picks.push(item);
      for (const id of [...s.next, ...s.pairs_with]) {
        const child = scored.find((x) => x.s.id === id);
        if (child) add(child);
      }
    }
    for (const item of scored) add(item);
    const inEnglish = (s: SkillRecord) => {
      if (c.force || c.pinned?.includes(s.id) || /[^\x00-\x7f]/.test(q))
        return s;
      const original = this.originals.get(s.id);
      return original && allowed(original) ? original : s;
    };
    const chosen = picks.map((x) => ({ ...x, s: inEnglish(x.s) }));
    const results = chosen.map(({ s, score, why }, i) => ({
      ...label(s),
      id: s.id,
      name: s.name,
      source: s.source.repo,
      about: summary(s.description),
      why,
      confidence: +score.toFixed(3),
      order: i + 1,
      has_scripts: s.has_scripts,
      light: c.bash === false && !!s.light_version_path,
    }));
    const needsBash =
      !results.length &&
      !c.force &&
      c.bash === false &&
      this.evidence
        .search(q, compatible)
        .matches.some((m) => !allowed(this.byId.get(m.id)));
    if (brief && (adaptive || light) && results.length) {
      const found = await this.search(q, c, enabled, false);
      return this.withBrief(results[0], found, isDetailed(q));
    }
    const reply: Searched = {
      results,
      certainty: (ranked as { certainty?: number } | undefined)?.certainty,
      engine: hybrid ? "hybrid" : "keyword-only",
      ...(!results.length
        ? {
            tip: needsBash
              ? "A matching guide requires Bash or scripts, which are unavailable in this session."
              : "no confident match",
          }
        : {}),
    };
    return reply;
  }
}
