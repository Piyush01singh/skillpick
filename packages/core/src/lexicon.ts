import { profileKey } from "./intents";
import type MiniSearch from "minisearch";
import type { SkillRecord } from "./schema";
import { informative } from "./evidence";
import { isDetailed } from "./ranker";
import type { Vocabulary } from "./vocabulary";

// Search by meaning without a model. lexicon.bin holds one small vector per
// word piece. A text is the weighted sum of its vectors, so comparing a request
// with every guide takes a few milliseconds and no download. Trained by
// scripts/lexicon/train.py on public data (see NOTICE).
const header = "SKPLEX01";
const punctuation = /[!-/:-@[-`{-~\p{P}]/u;

export class Lexicon {
  readonly dimension: number;
  private pieces = new Map<string, number>();
  private scales: Float32Array;
  private table: Uint8Array;
  private rows = new Map<string, Float32Array>();
  private skills = new WeakMap<SkillRecord, Float32Array>();
  private seen = new Map<string, Float32Array>();
  private gate: Float32Array;

  constructor(data: Buffer) {
    if (data.length < 32 || data.toString("ascii", 0, 8) !== header)
      throw Error("Invalid lexicon");
    const [size, words, skills, text] = [8, 12, 16, 20].map((i) =>
      data.readUInt32LE(i),
    );
    this.dimension = size;
    const floats = (at: number, count: number) =>
      Float32Array.from({ length: count }, (_, i) =>
        data.readFloatLE(at + 4 * i),
      );
    let at = 32 + 4 * (size + 1);
    const start = at + text + ((4 - ((at + text) % 4)) % 4);
    if (data.length !== start + words * (4 + size / 2) + skills * (16 + size))
      throw Error("Invalid lexicon");
    this.gate = floats(32, size + 1);
    data
      .toString("utf8", at, at + text)
      .split("\n")
      .forEach((piece, i) => this.pieces.set(piece, i));
    this.scales = floats(start, words);
    at = start + 4 * words;
    this.table = data.subarray(at, (at += (words * size) / 2));
    for (let i = 0; i < skills; i++, at += 16 + size)
      this.rows.set(
        data.toString("hex", at, at + 16),
        unit(
          Float32Array.from({ length: size }, (_, k) =>
            data.readInt8(at + 16 + k),
          ),
        ),
      );
  }

  // The same splitting as the uncased BERT tokenizer the vectors came from.
  tokenize(text: string, limit = 200) {
    const out: number[] = [];
    const clean = text
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{Mn}/gu, "")
      .replace(/[\u3400-\u9fff\uf900-\ufaff]/g, " $& ");
    for (const chunk of clean.split(/\s+/)) {
      for (const word of chunk.split(
        new RegExp(`(${punctuation.source})`, "u"),
      )) {
        if (!word || word.length > 100) continue;
        const ids: number[] = [];
        for (let from = 0; from < word.length;) {
          let to = word.length,
            id: number | undefined;
          for (; to > from; to--) {
            id = this.pieces.get((from ? "##" : "") + word.slice(from, to));
            if (id !== undefined) break;
          }
          if (id === undefined) {
            ids.length = 0;
            break;
          }
          ids.push(id);
          from = to;
        }
        out.push(...ids);
        if (out.length >= limit) return out.slice(0, limit);
      }
    }
    return out;
  }

  embed(text: string, limit = 200) {
    return this.sum(this.tokenize(text, limit));
  }

  private sum(ids: number[]) {
    const out = new Float32Array(this.dimension);
    for (const id of ids) {
      const scale = this.scales[id],
        at = (id * this.dimension) / 2;
      for (let k = 0; k < this.dimension; k += 2) {
        const pair = this.table[at + k / 2];
        out[k] += scale * ((pair & 15) - 8);
        out[k + 1] += scale * ((pair >> 4) - 8);
      }
    }
    return unit(out);
  }

  // A guide this file has never seen, such as a private skill.
  describe(name: string, description: string) {
    const text = name.replaceAll("-", " ") + ". " + description;
    let vector = this.seen.get(text);
    if (!vector) {
      vector = this.embed(text, 160);
      if (this.seen.size >= 4000) this.seen.clear();
      this.seen.set(text, vector);
    }
    return vector;
  }

  skill(s: SkillRecord) {
    let vector = this.skills.get(s);
    if (!vector) {
      vector =
        this.rows.get(profileKey(s)) ?? this.describe(s.name, s.description);
      this.skills.set(s, vector);
    }
    return vector;
  }

  // Above zero: more like a request for a guide than an everyday question.
  scope(v: Float32Array) {
    return dot(v, this.gate) + this.gate[this.dimension];
  }
}

function unit(v: Float32Array) {
  const norm = Math.sqrt(dot(v, v));
  return norm ? v.map((x) => x / norm) : v;
}
export function dot(a: Float32Array, b: Float32Array) {
  let sum = 0;
  for (let k = 0; k < a.length; k++) sum += a[k] * b[k];
  return sum;
}

// Fitted by scripts/lexicon/fit.ts on catalog prompts the index never saw and
// on public everyday questions.
export const light = {
  meaning: 16.59,
  vocabulary: 0.866,
  keyword: 0.0079,
  // Weights for LightIndex.evidence facts. Answers about 3% of everyday
  // questions.
  gate: [1.1192, 0.6436, -0.5703, 0.625],
  bias: -8.582,
  // Below this no guide is close in meaning, whatever words they share.
  floor: 0.34,
};

export type Ranked = Map<string, number> & {
  uncertain?: boolean;
  learned?: boolean;
  certainty?: number;
};

export class LightIndex {
  constructor(
    readonly lexicon: Lexicon,
    private vocabulary: Vocabulary,
    private bm: MiniSearch,
    private tokens: (text: string) => string[],
  ) {}

  signals(q: string, skills: SkillRecord[]) {
    const ids = this.lexicon.tokenize(q);
    const query = this.lexicon.embed(q);
    const length = Math.sqrt(Math.max(3, ids.length));
    const words = this.vocabulary.search(q);
    const keywords = new Map(
      this.bm
        .search([...new Set(this.tokens(q).filter(informative))].join(" "), {
          boost: { name: 3, description: 2 },
        })
        .map((x) => [String(x.id), x.score]),
    );
    return {
      scope: this.lexicon.scope(query),
      length: ids.length,
      list: skills.map((s) => ({
        s,
        meaning: dot(query, this.lexicon.skill(s)),
        vocabulary: (words.get(s.id) ?? 0) / length,
        keyword: (keywords.get(s.id) ?? 0) / length,
      })),
    };
  }

  // What the silence rule looks at, for one request.
  static evidence(
    { scope, length, list }: ReturnType<LightIndex["signals"]>,
    weights: { meaning: number; vocabulary: number; keyword: number } = light,
  ) {
    const scored = list
      .map((x) => ({
        s: x.s,
        score:
          weights.meaning * x.meaning +
          weights.vocabulary * x.vocabulary +
          weights.keyword * x.keyword,
      }))
      .sort((a, b) => b.score - a.score || a.s.id.localeCompare(b.s.id));
    const best = scored[0]?.score ?? 0;
    const total = scored.reduce((n, x) => n + Math.exp(x.score - best), 0);
    return {
      scored: scored.map((x) => ({
        ...x,
        p: Math.exp(x.score - best) / total,
      })),
      closest: Math.max(0, ...list.map((x) => x.meaning)),
      facts: [
        scope,
        best,
        -Math.log(total || 1),
        Math.log(Math.max(1, length)),
      ],
    };
  }

  // A request that spells out a guide's full name of two or more meaningful
  // words is asking for it. The longest such name wins. In a detailed request
  // the phrase can be incidental, so it must also be among the closest guides.
  private named(q: string, scored: { s: SkillRecord }[]) {
    const text = " " + this.tokens(q).join(" ") + " ";
    let found: SkillRecord | undefined,
      size = 1;
    for (const { s } of isDetailed(q) ? scored.slice(0, 10) : scored) {
      const words = this.tokens(s.name);
      const count = words.filter(informative).length;
      if (count > size && text.includes(" " + words.join(" ") + " ")) {
        found = s;
        size = count;
      }
    }
    return found;
  }

  rank(q: string, skills: SkillRecord[]): Ranked {
    const result: Ranked = new Map();
    result.learned = true;
    const { scored, facts, closest } = LightIndex.evidence(
      this.signals(q, skills),
    );
    const named = this.named(q, scored);
    const related =
      light.bias + facts.reduce((n, x, i) => n + x * light.gate[i], 0);
    if (!scored.length || (!named && (related < 0 || closest < light.floor))) {
      result.uncertain = true;
      return result;
    }
    const families = new Set<string>();
    let ceiling = 1;
    const order = named
      ? [
          { s: named, p: Math.max(0.5, scored[0].p) },
          ...scored.filter((x) => x.s !== named),
        ]
      : scored;
    for (const { s, p } of order) {
      if (result.size >= 3) break;
      if (families.has(s.family)) continue;
      families.add(s.family);
      result.certainty ??= p;
      ceiling = Math.min(0.68 + 0.31 * p, ceiling - 0.01);
      result.set(s.id, ceiling);
    }
    return result;
  }
}
