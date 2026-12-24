import type { z } from "zod";

// An assistant can only recover from a failure it understands. These replies
// say what to do next. They never repeat the task or a file path: only fixed
// text and the names of the arguments that were wrong.
export class InputError extends Error {}

export function input<T extends z.ZodType>(schema: T, args: unknown) {
  const parsed = schema.safeParse(args ?? {});
  if (parsed.success) return parsed.data as z.infer<T>;
  const [issue] = parsed.error.issues;
  const at = issue.path.join(".");
  const reason =
    issue.code === "unrecognized_keys"
      ? "unknown argument"
      : issue.message.slice(0, 120);
  throw new InputError(
    "Invalid arguments" + (at ? " at " + at : "") + ": " + reason + ".",
  );
}

const install =
  "No skill catalog on this computer yet. Tell the user to run `npx -y @piyush01singh/skillpick@latest update` (about 80 MB, or 16 MB with --light), then retry. No restart is needed. Continue without a skill meanwhile.";
const repair =
  "The local skill catalog is damaged or does not match this version. Tell the user to run `skillpick update`, then retry.";

const known: [RegExp, string][] = [
  [
    /^Unknown or disabled skill/,
    "No skill has this id. Use an id exactly as find_skills returned it.",
  ],
  [
    /^(Unknown file|Invalid path|Invalid pinned source|Links forbidden)/,
    "This guide has no such file. load_skill lists its files.",
  ],
  [
    /^No light version/,
    "This guide has no light version. Load it without light.",
  ],
  [
    /^Local skill changed/,
    "This private skill changed after it was scanned. Tell the user to run `skillpick refresh`, then retry.",
  ],
  [
    /^(Pinned file unavailable|fetch failed|The operation was aborted)/,
    "This guide is stored on GitHub and could not be downloaded. Check the network, or choose a result that is not link-only.",
  ],
  [
    /^(Corrupt|Manifest changed|Unsupported index|Digest mismatch|Size mismatch|Invalid vectors|Missing chunk index|Invalid chunk)/,
    repair,
  ],
];

export function explain(error: unknown) {
  if (error instanceof InputError) return error.message;
  const { code, path, message = "" } = (error ?? {}) as NodeJS.ErrnoException;
  if (code === "ENOENT")
    return /[\\/]\.skillpick[\\/]current$/.test(path ?? "") ? install : repair;
  return (
    known.find(([pattern]) => pattern.test(message))?.[1] ??
    "Request failed. Tell the user to run `skillpick doctor`."
  );
}
