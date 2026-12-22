import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
// Settings folders whose location depends on the platform. XDG_CONFIG_HOME
// applies to Kilo everywhere, to Devin outside Windows, and to Zed and Warp
// only on Linux.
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
    mac = platform === "darwin";
  return {
    devin: join(windows ? roaming : xdg, "devin"),
    zed: windows
      ? join(roaming, "Zed")
      : join(mac ? join(base, ".config") : xdg, "zed"),
    kilo: join(xdg, "kilo"),
    warp: windows
      ? join(local, "warp/Warp")
      : mac
        ? join(base, ".warp")
        : join(xdg, "warp-terminal"),
  };
}
