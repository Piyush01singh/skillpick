import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
// Settings folders whose location depends on the platform. Kilo follows
// XDG_CONFIG_HOME everywhere, the others only on Linux.
export function appFolders(
  base = homedir(),
  env: NodeJS.ProcessEnv = process.env,
  platform: string = process.platform,
) {
  // Relative values are invalid in the XDG specification.
  const from = (name: string, fallback: string) =>
    env[name] && isAbsolute(env[name]) ? env[name] : join(base, fallback);
  const xdg = from("XDG_CONFIG_HOME", ".config"),
    roaming = from("APPDATA", "AppData/Roaming"),
    local = from("LOCALAPPDATA", "AppData/Local"),
    windows = platform === "win32",
    unix = platform === "darwin" ? join(base, ".config") : xdg;
  return {
    devin: join(windows ? roaming : unix, "devin"),
    zed: windows ? join(roaming, "Zed") : join(unix, "zed"),
    kilo: join(xdg, "kilo"),
    warp: windows
      ? join(local, "warp/Warp")
      : platform === "darwin"
        ? join(base, ".warp")
        : join(xdg, "warp-terminal"),
  };
}
