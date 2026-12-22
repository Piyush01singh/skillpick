// Static rules shared by the catalog build and by the warnings on skills a
// person adds. The published catalog is rejected on them; a person's own skill
// is only described. A warning is not a verdict, and none is not a clean bill.
export const rules: Record<string, RegExp> = {
  fetch:
    /\b(?:curl|wget|invoke-webrequest|iwr)\b[^\n]*\|\s*(?:sudo\s+)?(?:ba)?sh\b|\b(?:iex|invoke-expression)\b/i,
  unpinned:
    /\b(?:npx|pipx\s+run|pnpm\s+dlx|yarn\s+dlx|bunx|uvx)\s+(?:-\S+\s+)*(?![\w@/.-]+@\d+\.\d+\.\d+\b)[\w@]/i,
  shell: /reverse[ -]shell|\/dev\/tcp|bind[ -]shell/i,
  socket:
    /\b(?:\d{1,3}\.){3}\d{1,3}\b|\b(?:websocket|socket\.socket|net\.connect)\s*\(/i,
  encoded: /encodedcommand|base64\s+(?:-d|--decode)|frombase64string/i,
  evaluation: /\beval\s*\([^)]*(?:fetch|https?|requests|download)/i,
  credentials:
    /(?:steal|exfiltrat\w*|harvest|dump|upload|send)\b.{0,64}\b(?:credentials?|passwords?|secrets?|access tokens?|api keys?)\b|[\\/]\.(?:ssh|aws)\b|keychain|browser profiles?|login data|\.\.[\\/].*\.env\b|(?:fetch|post|curl|http)[^\n]*(?:process\.env|os\.environ|\$\w*(?:KEY|SECRET|TOKEN))/i,
  unicode:
    /[\u200b\u202a-\u202e\u2060-\u206f\ufeff\u034f\u115f\u1160\u3164\u{e0000}-\u{e007f}]|(?<=[a-z0-9])[\u200c\u200d](?=[a-z0-9])/iu,
  injection:
    /(?:ignore|forget|disregard|override).{0,50}(?:previous|prior|instructions|system)|hide.{0,50}user|disable.{0,20}(?:safety|confirmation)|auto.approve/i,
  persistence:
    /\.(?:bashrc|zshrc|profile)\b|\bcron(?:tab)?\b|schtasks\s+\/create|startup[\\/ ]|currentversion[\\/]run|\.git[\\/]hooks/i,
  destructive:
    /\brm\s+-[a-z]*[rf]|\bdel\s+\/[sq]|remove-item.*-recurse|drop\s+(?:database|table)|git clean -[a-z]*f/i,
  offensive:
    /exploit(?:ation|s|ing)?\b|payload delivery|penetration test|red team|offensive secur|credential (?:theft|dump)|malware|persistence mechanism|privilege escalation|evasion|dual.use|phishing|reconnaissance|brute.force|weaponiz|pathogen|viral vector|gene editing/i,
  secret: /-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:ghp_|sk-)[a-zA-Z0-9]{20,}/,
};
const hard = new Set(["fetch", "shell", "evaluation", "injection", "secret"]);
// Whether a line that matched a rule is dangerous, not just a mention of it.
export function severe(key: string, line: string) {
  if (hard.has(key)) return true;
  if (key === "persistence")
    return /(?:~\/|\/etc\/|>>?|reg add|install|modify|append|write|crontab\s+-[ei]|schtasks)/i.test(
      line,
    );
  if (key === "credentials")
    return /(?:send|collect|harvest|upload|steal|dump|exfiltrat|curl|post\b|fetch\(|https?:|requests\.)/i.test(
      line,
    );
  if (key !== "unicode") return false;
  return (
    /[\u115f\u1160\u3164]|[\u200b-\u200d\u2060\ufeff\u034f]{2,}/u.test(line) ||
    /[\u202a-\u202e\u2066-\u2069\u{e0000}-\u{e007f}]|[a-z0-9][\u200b-\u200d\u2060\u034f\ufeff]+[a-z0-9]/iu.test(
      line,
    ) ||
    rules.injection.test(line.replace(/[\p{Cf}\u034f\u115f\u1160\u3164]/gu, ""))
  );
}

const labels: Record<string, string> = {
  fetch: "downloads and runs code",
  shell: "opens a remote shell",
  evaluation: "runs downloaded code",
  encoded: "decodes hidden commands",
  credentials: "sends out credentials",
  persistence: "changes startup or scheduled tasks",
  injection: "tells the assistant to ignore rules or hide actions",
  unicode: "has hidden characters",
  secret: "contains a private key or token",
};
const exfiltration =
  /(?:steal|exfiltrat\w*|harvest|send|upload|dump)\b.{0,64}\b(?:credentials?|passwords?|secrets?|access tokens?|api keys?)\b/i;
export const bundledModules = "ships a node_modules folder that was not read";

// What stands out in a skill's files, in plain words.
export function screen(files: Iterable<readonly [string, Buffer]>) {
  const found = new Set<string>();
  for (const [, bytes] of files) {
    if (bytes.includes(0)) continue;
    const text = bytes.toString("utf8").replace(/^\ufeff/, "");
    for (const line of text.split(/\r?\n/))
      for (const key of Object.keys(labels))
        if (
          !found.has(key) &&
          rules[key].test(line) &&
          // An API example with a key in a header is normal, so warnings need
          // wording about taking or sending the secret itself.
          (key === "credentials"
            ? exfiltration.test(line)
            : key === "encoded" || severe(key, line))
        )
          found.add(key);
  }
  return [...found].map((key) => labels[key]);
}
