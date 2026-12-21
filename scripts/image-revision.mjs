// Record the source commit in dist/revision so the client can match the signed
// catalog of the same release. Uses SKILLPICK_REVISION or the .git metadata.
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const read = (path) =>
  existsSync(path) ? readFileSync(path, "utf8").trim() : "";
let commit = process.env.SKILLPICK_REVISION || "";
if (!commit) {
  const head = read(".git/HEAD");
  const ref = head.startsWith("ref: ") ? head.slice(5) : "";
  commit = !ref
    ? head
    : read(".git/" + ref) ||
      read(".git/packed-refs")
        .split("\n")
        .find((line) => line.endsWith(" " + ref))
        ?.slice(0, 40) ||
      "";
}
if (/^[a-f0-9]{40}$/.test(commit)) {
  writeFileSync("dist/revision", commit);
  console.log("revision " + commit);
} else
  console.warn(
    "No source revision. This image can serve a catalog but cannot download one.",
  );
