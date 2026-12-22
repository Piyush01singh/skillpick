// Keyword search for the website playground. It runs entirely in the page and
// is deliberately simpler than the CLI, which also ranks with local models.

const STOP = new Set(
  (
    "a an the and or but to of in on for with my our your their this that these " +
    "those is are be it its as at by from into how do does can could would " +
    "should i we you me us need want help please some any all when then also " +
    "plus using use used skill skills add create make build write set up new " +
    "get fix app application project code file files page thing things best " +
    "way good improve improving"
  ).split(" "),
);

const ALIASES = {
  postgresql: "postgres",
  a11y: "accessibility",
  accessible: "accessibility",
  containerize: "docker",
  containerise: "docker",
  postgre: "postgres",
  k8s: "kubernetes",
  authentication: "auth",
  authorization: "auth",
  login: "auth",
  signin: "auth",
  nextjs: "next",
  reactjs: "react",
  e2e: "endtoend",
  ts: "typescript",
  js: "javascript",
};

function stem(word) {
  if (word.length > 5 && word.endsWith("ing")) word = word.slice(0, -3);
  else if (word.length > 4 && word.endsWith("ies"))
    word = word.slice(0, -3) + "y";
  else if (word.length > 4 && /(ches|shes|xes|sses)$/.test(word))
    word = word.slice(0, -2);
  else if (word.length > 3 && word.endsWith("s") && !/(ss|us|is)$/.test(word))
    word = word.slice(0, -1);
  if (word.length > 4 && word.endsWith("ed")) word = word.slice(0, -2);
  if (word.length > 4 && word.endsWith("e")) word = word.slice(0, -1);
  return word.replace(/([bdgmnprt])\1$/, "$1");
}

function normalize(text) {
  return String(text)
    .toLowerCase()
    .replace(/c#/g, "csharp")
    .replace(/(^|\s)\.net\b/g, "$1dotnet")
    .replace(/\b(next|react|node|vue)\.js\b/g, "$1")
    .replace(/\bend[- ]to[- ]end\b/g, "e2e");
}

export function tokenize(text) {
  return normalize(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 1 && !STOP.has(word))
    .map((word) => stem(Object.hasOwn(ALIASES, word) ? ALIASES[word] : word));
}

export function createIndex(data) {
  if (data?.schema !== 1 || !Array.isArray(data.skills))
    throw Error("Unsupported search index");
  const postings = new Map();
  const docs = data.skills.map((row, i) => {
    const [slug, name, description, repo, path, license, flags] = row;
    const [source, commit] = data.repos[repo];
    const title = new Set(tokenize(name));
    const terms = new Map();
    for (const term of tokenize(description))
      terms.set(term, (terms.get(term) ?? 0) + 1);
    for (const term of title) terms.set(term, (terms.get(term) ?? 0) + 3);
    let length = 0;
    for (const [term, tf] of terms) {
      length += tf;
      if (!postings.has(term)) postings.set(term, []);
      postings.get(term).push([i, tf]);
    }
    return {
      id: source + "/" + slug,
      name,
      description,
      license,
      repo: source,
      url: `https://github.com/${source}/tree/${commit}/${path
        .split("/")
        .map(encodeURIComponent)
        .join("/")}`,
      hasScripts: !!(flags & 1),
      caution: !!(flags & 2),
      title,
      terms,
      length,
    };
  });
  const average = docs.reduce((n, d) => n + d.length, 0) / (docs.length || 1);
  return { docs, postings, average };
}

const idf = (index, term) => {
  const n = index.postings.get(term)?.length ?? 0;
  return Math.log(1 + (index.docs.length - n + 0.5) / (n + 0.5));
};

// Returns matches for one goal, best first. An empty list means abstaining:
// a match must cover most of the goal's informative words.
function rank(index, terms, banned) {
  if (!terms.length) return [];
  const scores = new Map();
  let total = 0;
  for (const term of terms) {
    const weight = idf(index, term);
    total += weight;
    for (const [i, tf] of index.postings.get(term) ?? []) {
      const doc = index.docs[i];
      const saturated =
        (tf * 2.2) / (tf + 1.2 * (0.25 + (0.75 * doc.length) / index.average));
      const hit = scores.get(i) ?? {
        doc,
        score: 0,
        covered: 0,
        matched: [],
        named: 0,
      };
      hit.score += weight * saturated;
      hit.covered += weight;
      hit.matched.push(term);
      if (doc.title.has(term)) {
        hit.score += weight;
        hit.named++;
      }
      scores.set(i, hit);
    }
  }
  return [...scores.values()]
    .filter(
      (hit) =>
        // A word in the skill's name is strong evidence. Without one, the
        // description must cover nearly the whole goal.
        (hit.named
          ? hit.covered / total >= 0.45
          : hit.covered / total >= 0.75 &&
            (terms.length > 1 || hit.doc.terms.get(terms[0]) > 1)) &&
        !banned.some((term) => hit.doc.terms.has(term)),
    )
    .sort(
      (a, b) =>
        b.score * (b.covered / total) - a.score * (a.covered / total) ||
        (a.doc.id < b.doc.id ? -1 : 1),
    );
}

const NEGATION =
  /\b(?:without|except|avoid(?:ing)?|no|not|never|don'?t use)\s+(?:using\s+|use\s+)?([\p{L}\p{N}.#+-]+)/giu;
const SPLIT = /\s*(?:[,;\n]|\.\s|\band then\b|\bthen\b|\band\b|\bplus\b)\s*/i;

export function search(index, query, limit = 3) {
  const text = String(query).slice(0, 500);
  const excluded = [];
  const wanted = normalize(text).replace(NEGATION, (_, word) => {
    excluded.push(word.replace(/\.+$/, ""));
    return " ";
  });
  const banned = excluded.flatMap(tokenize);
  const goals = wanted
    .split(SPLIT)
    .map((goal) => ({ text: goal.trim(), terms: tokenize(goal) }))
    .filter((goal) => goal.terms.length);
  const whole = rank(index, [...new Set(tokenize(wanted))], banned);
  const results = [];
  const uncovered = [];
  const names = new Set();
  const take = (hit, goal) => {
    if (!hit || results.length >= limit || names.has(hit.doc.name)) return;
    names.add(hit.doc.name);
    results.push({
      ...hit.doc,
      goal,
      matched: [...new Set(hit.matched)],
      // Show the words the visitor typed, not their stems.
      why: words(text, hit.matched),
    });
  };
  if (goals.length > 1)
    for (const goal of goals) {
      const found = rank(index, [...new Set(goal.terms)], banned);
      if (found.length)
        take(
          found.find((hit) => !names.has(hit.doc.name)),
          goal.text,
        );
      else uncovered.push(goal.text);
    }
  // Do not pad the list with far weaker matches.
  const strength = (hit) => hit.score * hit.covered;
  for (const hit of whole)
    if (strength(hit) >= 0.4 * strength(whole[0])) take(hit);
  return { results, excluded, uncovered: results.length ? uncovered : [] };
}

function words(query, matched) {
  const typed = normalize(query)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => matched.includes(tokenize(word)[0]));
  return [...new Set(typed)].join(", ");
}
