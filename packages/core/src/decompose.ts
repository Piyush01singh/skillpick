// Request understanding that runs before retrieval: split a task into goals,
// recognize requests with no subject and translate everyday phrasing when the
// user's own words match nothing. Input is
// lower case with single spaces.

const verbs =
  "build(?! (?:system|tool|time|pipeline|output|artifact))|create|deploy|write|configure|add|test(?! (?:suite|results?|cases?|coverage|data|plan|report|files?|runs?|outputs?))|audit|review|optimize|automate|set up|fix|improve|integrate|migrate|convert|design(?! (?:specification|system|token|pattern|doc|guideline|review))|style|secure|monitor|containerize|make|implement|document|generate|refactor|profile|analyze|instrument|trace|measure|track|establish|standardize|speed up";
const sequence =
  "(?:and )?(?:then|finally|lastly|also|next|after (?:that|wards?))";
// "and publish" is ambiguous ("build and publish an image"); a comma is not.
const afterComma = "publish";

const boundaries = new RegExp(
  [
    ";",
    ",\\s*then\\b",
    "\\b(?:and then|then also|and also)\\b",
    `,\\s*(?:and )?(?:finally|lastly|after that)\\b,?`,
    `(?<=[.!?。])\\s+(?=(?:${sequence})\\b|(?:${verbs}|${afterComma})\\b)`,
    `,\\s*(?=(?:and\\s+)?(?:${verbs}|${afterComma})\\b)`,
    `\\band\\s+(?=(?:${verbs})\\b)`,
  ]
    .map((x) => "(?:" + x + ")")
    .join("|"),
);
const leading = new RegExp(`^(?:(?:and|${sequence})\\b,?\\s*)+`);

// A web brief can list integrations as nouns rather than extra verbs.
const features =
  /(?:, | with | and | including | plus )(?=(?:stripe|paypal|payments?|billing|vercel|deploy(?:ment)?|google analytics|analytics|seo(?: audit)?|postgres(?:ql)?|database|auth(?:entication)?|login|oauth|accessibility|wcag|testing|tests|responsive|mobile)\b)/;

const vague = new Set(
  "a an the it its this that these those thing things stuff something anything everything project work working better good nice great fix fixed help me my our i we you your can could would please need want some with on in of to for is are be do does make made improve update change broken issue problem now more just is not isn't doesn't".split(
    " ",
  ),
);
export const isVague = (q: string) =>
  (q.match(/[\p{L}\p{M}\p{N}+#']+/gu) ?? []).every((word) => vague.has(word));

// `listed` marks goals taken from a website's feature list.
export function decompose(q: string): { parts: string[]; listed: boolean } {
  const parts: string[] = [];
  let carry = "";
  for (const raw of q.split(boundaries)) {
    const part = (raw ?? "")
      .trim()
      .replace(leading, "")
      .replace(/[.!?,。]+$/, "")
      .trim();
    if (!part || isVague(part)) continue;
    // A bare verb ("create and update records") belongs with what follows.
    if (!part.includes(" ") && /^[a-z]+$/.test(part)) {
      carry += part + " and ";
      continue;
    }
    parts.push(carry + part);
    carry = "";
  }
  if (carry) parts.push(carry.slice(0, -" and ".length));
  // One goal is not a decomposition: search the request exactly as written.
  if (parts.length < 2) parts.splice(0, parts.length, q);
  let listed = false;

  if (
    /\b(?:build|create|make|design|develop|need|want)\b/.test(parts[0]) &&
    /\b(?:website|site|storefront|online store|online shop|web app|landing page|ecommerce|saas)\b/.test(
      parts[0],
    )
  ) {
    const split = parts[0].split(features).filter(Boolean);
    listed = split.length > 1;
    parts.splice(0, 1, ...split);
  }

  return { parts, listed };
}

// Everyday descriptions of common engineering work. Each entry adds the terms
// guides use. Applied only when the request as written finds nothing, so it
// cannot displace a match.
const everyday: [RegExp, string][] = [
  [
    /\b(?:(?:let|allow) (?:people|users|customers|visitors|clients|members) (?:to )?(?:pay|buy|order)|pay(?:ing)? online|(?:take|accept) (?:card |online )?payments)\b/,
    "payment checkout integration",
  ],
  [
    /\b(?:(?:sign|log) ?(?:in|up)\b.*\b(?:people|users|customers|members|visitors)|(?:people|users|customers|members|visitors)\b.*\b(?:sign|log) ?(?:in|up)|user accounts?)\b/,
    "user authentication login",
  ],
  [
    /\b(?:(?:no ?one|nobody|people can't|can't|cannot) (?:finds?|sees?)\b.*\b(?:google|search)|(?:show|appear|rank|come)s? (?:up )?(?:higher )?(?:on|in) google)\b/,
    "seo search engine ranking audit",
  ],
  [
    /\b(?:work|look|display|fit|read)s? (?:well |good |fine |properly |nicely |right )?on (?:my |a |the )?(?:phones?|mobiles?|small screens?|tablets?)\b/,
    "responsive design",
  ],
  [
    /\b(?:put|get) (?:it|this|(?:my|our|the) [\w-]+) (?:online|on the (?:internet|web))\b|\bgo live\b/,
    "deploy hosting",
  ],
  [
    /\b(?:takes? (?:forever|ages|too long)|(?:so|really|very|too) slow|laggy|sluggish)\b/,
    "slow performance optimize",
  ],
  [
    /\b(?:keeps? (?:crashing|breaking|failing)|stopped working|(?:is|isn't|not) working)\b/,
    "debug error",
  ],
  [
    /\b(?:looks? (?:ugly|bad|boring|outdated|amateur(?:ish)?)|look (?:nicer|prettier|more professional))\b/,
    "improve visual design",
  ],
];

export function plainLanguage(q: string) {
  const extra = everyday
    .filter(([pattern]) => pattern.test(q))
    .map(([, terms]) => terms)
    .join(" ");
  return extra ? q + " " + extra : q;
}
