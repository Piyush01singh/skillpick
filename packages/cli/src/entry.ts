#!/usr/bin/env node
import { run } from "./cli";
import pc from "picocolors";
const args = process.argv.slice(2);
const end = args.indexOf("--");
const json = args.slice(0, end < 0 ? args.length : end).includes("--json");
run(args).catch((e) => {
  process.exitCode = 1;
  const error =
    !json && e.code === "ENOENT" && /[\\/]\.skillpick[\\/]current$/.test(e.path)
      ? "No active catalog. Run skillpick update, then skillpick doctor."
      : !json && e.code === "ELOCKED"
        ? "Another Skillpick command is writing. Wait 30 seconds and retry."
        : !json && e.code === "ENOSPC"
          ? "Out of disk space. Free space and retry the command."
          : !json && (e.code === "EACCES" || e.code === "EPERM")
            ? "Permission denied. Check access to the catalog and assistant settings, then retry as the same user."
            : String(e.message).split("\n")[0];
  console.error(json ? JSON.stringify({ error }) : pc.red(error));
});
