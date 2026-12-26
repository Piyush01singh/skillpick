// Container start: make sure a verified catalog is present, then serve MCP.
// stdout carries JSON-RPC only. Everything else goes to stderr.
import { spawn } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const app =
  process.env.SKILLPICK_APP ?? dirname(fileURLToPath(import.meta.url));
const setting = (name, fallback) => {
  const value = Number(process.env[name] ?? fallback);
  return Number.isFinite(value) && value >= 0 ? value : fallback;
};
const deadline = Date.now() + setting("SKILLPICK_STARTUP_TIMEOUT", 300) * 1000;
const attempts = Math.max(1, setting("SKILLPICK_UPDATE_ATTEMPTS", 3));
const light = process.env.SKILLPICK_LIGHT_BOOTSTRAP === "1";
const pause = setting("SKILLPICK_RETRY_DELAY", 2) * 1000;
const state = join(homedir(), ".skillpick");
const log = (message) => process.stderr.write("skillpick: " + message + "\n");
const fail = (message) => {
  log(message);
  process.exit(1);
};

try {
  mkdirSync(state, { recursive: true });
  const probe = join(state, ".writable-" + process.pid);
  writeFileSync(probe, "");
  rmSync(probe);
} catch {
  fail(state + " is not writable. Mount a volume owned by the node user.");
}

// The version of the active catalog, or undefined when there is none.
function active() {
  try {
    const id = readFileSync(join(state, "current"), "utf8").trim();
    if (!/^[\w-]+$/.test(id)) return;
    const manifest = join(state, "versions", id, "manifest.json");
    return JSON.parse(readFileSync(manifest, "utf8")).version;
  } catch {
    return;
  }
}

// The CLI verifies the signature and digests before it activates anything, so
// a failed or interrupted attempt leaves the previous catalog in place.
function update(ms) {
  return new Promise((done) => {
    const child = spawn(
      process.execPath,
      [join(app, "dist/cli.js"), "update", ...(light ? ["--light"] : [])],
      {
        stdio: ["ignore", 2, 2],
        timeout: ms,
        killSignal: "SIGKILL",
      },
    );
    child.on("error", () => done(false));
    child.on("exit", (code) => done(code === 0));
  });
}

const { version } = JSON.parse(readFileSync(join(app, "package.json"), "utf8"));
const installed = active();
if (installed !== version) {
  let updated = false;
  for (let n = 1; !updated && n <= attempts; n++) {
    const left = deadline - Date.now();
    if (left <= 0) break;
    log("fetching the signed catalog (attempt " + n + " of " + attempts + ")");
    updated = await update(left);
    if (!updated && n < attempts)
      await new Promise((r) =>
        setTimeout(r, Math.min(pause * n, Math.max(0, deadline - Date.now()))),
      );
  }
  if (!updated) {
    if (!installed)
      fail(
        "no catalog available. Check outbound HTTPS to GitHub" +
          (light ? "" : " and Hugging Face") +
          ", then restart.",
      );
    log("update failed; serving the installed catalog " + installed);
  }
}

const server = join(app, "dist/server.js");
process.argv = [process.execPath, server, ...process.argv.slice(2)];
await import(pathToFileURL(server).href);
