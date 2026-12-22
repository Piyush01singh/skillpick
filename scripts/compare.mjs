// Compare Skillpick with the Vercel Skills CLI and OpenSkills. See
// docs/COMPARISON.md for the method and its limits.
//
//   npm pack
//   node scripts/compare.mjs --candidate piyush01singh-skillpick-1.0.0.tgz \
//     --catalog catalog/build --out compare.json [--runs 5] [--only install,first]
//
// To publish a run, use --out docs/comparison/run<N>.json and then run
// `pnpm compare:summary && pnpm site:build`.
//
// Every step runs in a throwaway HOME with a cleared environment. The catalog
// directory is only read. Sections that need the network download the pinned
// packages and, for preview.4, its published catalog and models.
import { execFileSync, spawn } from "node:child_process";
import {
  appendFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { createServer, request } from "node:http";
import { connect } from "node:net";
import { createHash } from "node:crypto";
import { cpus, platform, release, tmpdir, totalmem } from "node:os";
import { delimiter, dirname, join, resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { zipSync } from "fflate";

const args = process.argv.slice(2);
const option = (name, fallback) => {
  const i = args.indexOf("--" + name);
  return i < 0 ? fallback : args[i + 1];
};
const candidate = resolve(option("candidate") ?? "");
const catalog = resolve(option("catalog", "catalog/build"));
const out = resolve(option("out", "compare.json"));
const runs = Number(option("runs", 5));
const only = option("only")?.split(",");
if (!option("candidate") || !existsSync(candidate))
  throw Error("Pass --candidate <tarball from npm pack>");

const PINS = {
  skills: "skills@1.12.2",
  openskills: "openskills@1.5.0",
  preview: "@piyush01singh/skillpick@1.0.0-preview.4",
  candidate,
};

// Fixed before the first measured run. Do not edit them to change a score.
const TASKS = [
  [
    "Build a Next.js landing page, take payments with Stripe and deploy it to Vercel",
    [
      ["next\\.?js", /next|react|frontend|landing/],
      ["stripe payments", /stripe|payment/],
      ["vercel deploy", /vercel|deploy/],
    ],
  ],
  [
    "Write Playwright tests for checkout and run them in GitHub Actions",
    [
      ["playwright testing", /playwright|e2e|end-to-end/],
      ["github actions", /github-actions|ci-cd|ci-|workflow|pipeline/],
    ],
  ],
  [
    "Design a PostgreSQL schema and speed up our slow queries",
    [
      ["postgresql schema design", /postgres|database|schema|sql/],
      ["sql query optimization", /sql|query|optimi|performance/],
    ],
  ],
  [
    "Containerize our Node service with Docker and deploy it to Kubernetes",
    [
      ["docker", /docker|container/],
      ["kubernetes", /kubernetes|k8s|helm/],
    ],
  ],
  [
    "Add authentication to a FastAPI app and write API documentation",
    [
      ["fastapi", /fastapi|python|api/],
      ["authentication", /auth|oauth|jwt|clerk/],
      ["api documentation", /openapi|swagger|doc/],
    ],
  ],
  [
    "Review this pull request for security problems and performance regressions",
    [
      ["security review", /secur|audit|vuln/],
      ["performance review", /perf/],
    ],
  ],
  [
    "Make our React dashboard accessible and add dark mode",
    [
      ["accessibility", /accessib|a11y|wcag/],
      ["dark mode theming", /dark|theme|tailwind|design/],
    ],
  ],
  [
    "Create an Expo mobile app with push notifications and publish it to the app stores",
    [
      ["expo react native", /expo|react-native|mobile/],
      ["push notifications", /push|notification/],
      ["app store release", /store|release|deploy|submission|submit/],
    ],
  ],
  [
    "Set up error monitoring and write an incident runbook",
    [
      ["error monitoring", /sentry|monitor|observab|error/],
      ["incident runbook", /incident|runbook|postmortem|on-?call/],
    ],
  ],
  [
    "Send transactional email from our app and track product analytics",
    [
      ["transactional email", /email|resend/],
      ["product analytics", /analytic|posthog|tracking/],
    ],
  ],
  [
    "Debug a failing test, fix the bug and commit with a clear message",
    [
      ["debugging", /debug|troubleshoot|diagnos/],
      ["git commit message", /commit|git/],
    ],
  ],
  [
    "Write Terraform for AWS and keep cloud costs under control",
    [
      ["terraform", /terraform|iac|infrastructure/],
      ["cloud cost optimization", /cost|finops/],
    ],
  ],
];
const PRIVATE = [
  [
    "refund-runbook",
    "Issue a customer refund with our internal billing tool and record the ledger entry.",
    "A customer was double charged, how do I refund them and note it in the ledger?",
  ],
  [
    "release-train",
    "Cut the weekly mobile release branch, bump build numbers and notify QA.",
    "Cut this week's release branch for mobile and tell QA",
  ],
  [
    "tenant-migration",
    "Move a tenant between database shards using the in-house migration script.",
    "Move one tenant to another shard",
  ],
  [
    "brand-voice",
    "Apply our company tone of voice to marketing copy and product announcements.",
    "Rewrite this product announcement in our company voice",
  ],
  [
    "oncall-handover",
    "Write the on-call handover note with open alerts and pending actions.",
    "Summarise open alerts for the next person on call",
  ],
];
const FIRST_QUERY = "Test a login form with Playwright";

const target = process.platform + "-" + process.arch;
const windows = platform() === "win32";
const npmCli = join(
  dirname(process.execPath),
  windows
    ? "node_modules/npm/bin/npm-cli.js"
    : "../lib/node_modules/npm/bin/npm-cli.js",
);
const work = mkdtempSync(join(tmpdir(), "skillpick-compare-"));
const counter = join(work, "counter.cjs");
// Counts socket bytes in every Node process. SP_OFFLINE=1 refuses the network.
writeFileSync(
  counter,
  `const net=require("net"),fs=require("fs"),seen=new Set(),orig=net.Socket.prototype.connect;
const local=h=>/^(127\\.|::1|localhost$)/.test(h||"");
net.Socket.prototype.connect=function(...a){
  const o=Array.isArray(a[0])?a[0][0]:a[0];
  const host=typeof o==="object"&&o?(o.path?"localhost":o.host||"localhost"):typeof a[1]==="string"?a[1]:"localhost";
  if(process.env.SP_OFFLINE==="1"&&!local(host)){process.nextTick(()=>this.destroy(Object.assign(Error("offline: "+host),{code:"ENETUNREACH"})));return this;}
  seen.add(this);this.once("close",()=>log(this));return orig.apply(this,a);};
function log(s){if(!seen.delete(s)||!s.remoteAddress||local(s.remoteAddress))return;
  fs.appendFileSync(process.env.CMP_NETLOG,(s.bytesRead+s.bytesWritten)+"\\n");}
process.on("exit",()=>{for(const s of [...seen])log(s);});
`,
);

// git does its own networking, so it goes through a counting CONNECT proxy.
let gitBytes = 0;
const proxy = createServer((req, res) => {
  const target = new URL(req.url);
  req.pipe(
    request(target, { method: req.method, headers: req.headers }, (up) => {
      res.writeHead(up.statusCode, up.headers);
      up.on("data", (d) => (gitBytes += d.length)).pipe(res);
    }),
  );
});
proxy.on("connect", (req, client, head) => {
  const [host, port] = req.url.split(":");
  const upstream = connect(Number(port), host, () => {
    client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
    upstream.write(head);
    client.on("data", (d) => (gitBytes += d.length)).pipe(upstream);
    upstream.on("data", (d) => (gitBytes += d.length)).pipe(client);
  });
  upstream.on("error", () => client.destroy());
  client.on("error", () => upstream.destroy());
});
await new Promise((done) => proxy.listen(0, "127.0.0.1", done));
const proxyUrl = "http://127.0.0.1:" + proxy.address().port;

function sandbox() {
  const root = mkdtempSync(join(work, "s-"));
  const dirs = Object.fromEntries(
    ["home", "proj", "cache", "prefix", "tmp", "appdata", "local"].map((n) => [
      n,
      join(root, n),
    ]),
  );
  for (const d of Object.values(dirs)) mkdirSync(d, { recursive: true });
  writeFileSync(join(root, "npmrc"), "");
  writeFileSync(join(root, "npmrc-global"), "");
  writeFileSync(join(root, "gitconfig"), "");
  const env = {};
  // Only what a process needs to start. Nothing about the real user is passed.
  for (const k of [
    "PATH",
    "Path",
    "SystemRoot",
    "SystemDrive",
    "ComSpec",
    "PATHEXT",
    "windir",
    "ProgramFiles",
    "ProgramData",
    "LANG",
  ])
    if (process.env[k]) env[k] = process.env[k];
  Object.assign(env, {
    HOME: dirs.home,
    USERPROFILE: dirs.home,
    APPDATA: dirs.appdata,
    LOCALAPPDATA: dirs.local,
    CODEX_HOME: join(dirs.home, ".codex"),
    TEMP: dirs.tmp,
    TMP: dirs.tmp,
    TMPDIR: dirs.tmp,
    npm_config_cache: dirs.cache,
    npm_config_prefix: dirs.prefix,
    npm_config_userconfig: join(root, "npmrc"),
    npm_config_globalconfig: join(root, "npmrc-global"),
    npm_config_update_notifier: "false",
    npm_config_fund: "false",
    npm_config_audit: "false",
    GIT_CONFIG_GLOBAL: join(root, "gitconfig"),
    GIT_TERMINAL_PROMPT: "0",
    DISABLE_TELEMETRY: "1",
    DO_NOT_TRACK: "1",
    NODE_OPTIONS: "--require " + JSON.stringify(counter.replaceAll("\\", "/")),
  });
  const key = env.Path ? "Path" : "PATH";
  env[key] = dirs.prefix + delimiter + env[key];
  return {
    root,
    env,
    ...dirs,
    done: () => rmSync(root, { recursive: true, force: true, maxRetries: 5 }),
  };
}

function run(box, argv, { offline = false, cwd = box.proj } = {}) {
  const log = join(box.root, "net.log");
  rmSync(log, { force: true });
  gitBytes = 0;
  const env = {
    ...box.env,
    CMP_NETLOG: log,
    SP_OFFLINE: offline ? "1" : "0",
    GIT_CONFIG_COUNT: "1",
    GIT_CONFIG_KEY_0: "http.proxy",
    GIT_CONFIG_VALUE_0: offline ? "http://127.0.0.1:9" : proxyUrl,
  };
  return new Promise((done) => {
    const started = performance.now();
    const child = spawn(process.execPath, argv, {
      cwd,
      env,
      windowsHide: true,
    });
    let stdout = "",
      stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.stdin.end();
    const timer = setTimeout(() => child.kill(), 600000);
    child.on("close", (code) => {
      clearTimeout(timer);
      const node = existsSync(log)
        ? readFileSync(log, "utf8")
            .split("\n")
            .filter(Boolean)
            .reduce((a, b) => a + Number(b), 0)
        : 0;
      const clean = (s) => s.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, "");
      done({
        code,
        ms: Math.round(performance.now() - started),
        bytes: node + gitBytes,
        stdout: clean(stdout),
        stderr: clean(stderr),
      });
    });
  });
}
function check(r, what) {
  if (r.code !== 0)
    throw Error(what + " failed: " + (r.stderr || r.stdout).slice(-1500));
  return r;
}
// Preparation, not a measurement, so a dropped download may be repeated.
async function updatePreview({ box, cli }) {
  for (let i = 1; ; i++) {
    const r = await run(box, [cli, "update"]);
    if (r.code === 0 || i === 4) return check(r, "preview update");
  }
}
const npm = (box, ...a) => run(box, [npmCli, ...a]);
function packageDir(box, name) {
  return join(box.prefix, windows ? "node_modules" : "lib/node_modules", name);
}
function bin(box, name, command) {
  const dir = packageDir(box, name);
  const b = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).bin;
  return join(dir, typeof b === "string" ? b : b[command]);
}
const NAMES = {
  skills: ["skills", "skills"],
  openskills: ["openskills", "openskills"],
  preview: ["@piyush01singh/skillpick", "skillpick"],
  candidate: ["@piyush01singh/skillpick", "skillpick"],
};
async function install(tool) {
  const box = sandbox();
  const r = check(
    await npm(box, "install", "-g", PINS[tool]),
    "install " + tool,
  );
  return { box, r, cli: bin(box, ...NAMES[tool]) };
}
function size(path) {
  if (!existsSync(path)) return 0;
  return readdirSync(path, { withFileTypes: true }).reduce((sum, item) => {
    const child = join(path, item.name);
    return (
      sum +
      (item.isDirectory()
        ? size(child)
        : item.isFile()
          ? statSync(child).size
          : 0)
    );
  }, 0);
}
const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2
    ? s[(s.length - 1) / 2]
    : Math.round((s[s.length / 2 - 1] + s[s.length / 2]) / 2);
};
const summary = (samples) => ({
  n: samples.length,
  ms: median(samples.map((s) => s.ms)),
  minMs: Math.min(...samples.map((s) => s.ms)),
  maxMs: Math.max(...samples.map((s) => s.ms)),
  bytes: median(samples.map((s) => s.bytes)),
});

// The candidate's catalog is unpublished, so it is copied into the profile.
// `light` is what `try` downloads. A full catalog also gets the native runtime.
const semantic = (p) =>
  p.startsWith("models/") || p === "vectors.f32" || p === "chunks.json";
const manifest = JSON.parse(
  readFileSync(join(catalog, "manifest.json"), "utf8"),
);
function seed(box, light = false) {
  const id = createHash("sha256")
    .update(readFileSync(join(catalog, "manifest.json")))
    .digest("hex");
  const state = join(box.home, ".skillpick");
  const to = join(state, "versions", id);
  for (const p of [...manifest.files.map((f) => f.path), "manifest.json"]) {
    if (light && semantic(p)) continue;
    mkdirSync(dirname(join(to, p)), { recursive: true });
    cpSync(join(catalog, p), join(to, p));
  }
  writeFileSync(join(state, "current"), id);
  if (light) return;
  const files = JSON.parse(readFileSync("dist/ort/files.json", "utf8"))[target];
  const digest = createHash("sha256").update(JSON.stringify(files));
  const runtime = join(state, "runtime", digest.digest("hex"));
  mkdirSync(runtime, { recursive: true });
  for (const { file } of files)
    writeFileSync(
      join(runtime, file),
      gunzipSync(readFileSync(`dist/ort/${target}/${file}.gz`)),
    );
}

const results = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : {};
const earlier = results.environment;
const save = () => writeFileSync(out, JSON.stringify(results, null, 2) + "\n");
results.environment = {
  date: new Date().toISOString(),
  node: process.version,
  os: platform() + " " + release(),
  cpu: cpus()[0].model + " x" + cpus().length,
  memoryGiB: Math.round(totalmem() / 2 ** 30),
  runs,
  pins: { ...PINS, candidate: "local npm pack, unpublished" },
  candidateVersion: /-(\d+\.\d+\.\d+.*)\.tgz$/.exec(candidate)?.[1],
  candidateTarballBytes: statSync(candidate).size,
};
// One environment describes the whole file, so sections must share it.
for (const field of ["pins", "candidateTarballBytes", "node", "cpu"])
  if (
    earlier &&
    JSON.stringify(earlier[field]) !==
      JSON.stringify(results.environment[field])
  )
    throw Error(
      `${out} was measured with a different ${field}. Use a new --out`,
    );
const wanted = (name) => !only || only.includes(name);

if (wanted("bundles")) {
  const zip = (keep) => {
    const files = {};
    for (const p of [...manifest.files.map((f) => f.path), "manifest.json"])
      if (keep(p)) files[p] = readFileSync(join(catalog, p));
    return zipSync(files).length;
  };
  const runtimeZip = () => {
    execFileSync(process.execPath, [
      "scripts/runtime-bundles.mjs",
      work,
      target,
    ]);
    return statSync(join(work, `runtime-${target}.zip`)).size;
  };
  results.bundles = {
    note: "Locally built unsigned archives of the 1.0.0 catalog. Not published.",
    lightZipBytes: zip((p) => !semantic(p)),
    offlineZipBytes: zip(() => true),
    runtimeZipBytes: runtimeZip(),
  };
  save();
}

if (wanted("install")) {
  results.install = {};
  const samples = {};
  // Interleave tools so that load and network drift affect them alike.
  for (let i = 0; i < runs; i++)
    for (const tool of Object.keys(PINS)) {
      const { box, r } = await install(tool);
      (samples[tool] ??= []).push({
        ms: r.ms,
        bytes: r.bytes,
        disk: size(box.prefix),
      });
      box.done();
      console.error("install", tool, i + 1, r.ms, r.bytes);
    }
  for (const [tool, s] of Object.entries(samples))
    results.install[tool] = {
      ...summary(s),
      diskBytes: median(s.map((x) => x.disk)),
      samples: s,
    };
  save();
}

if (wanted("first")) {
  // Cold npm cache and empty HOME to the first answer for one task.
  const samples = {};
  const failures = [];
  const add = (name, v) => (samples[name] ??= []).push(v);
  for (let i = 0; i < runs; i++) {
    for (const [name, query] of [
      ["skillsSentence", FIRST_QUERY],
      ["skillsKeyword", "playwright"],
    ]) {
      const box = sandbox();
      const r = check(
        await npm(
          box,
          "exec",
          "--yes",
          "--package=" + PINS.skills,
          "--",
          "skills",
          "find",
          query,
        ),
        name,
      );
      add(name, {
        ms: r.ms,
        bytes: r.bytes,
        disk: size(box.root),
        top: slugs(r.stdout).slice(0, 3),
      });
      box.done();
    }
    {
      // OpenSkills has no search. Nearest step: fetch a repository and list it.
      const box = sandbox();
      const a = check(
        await npm(
          box,
          "exec",
          "--yes",
          "--package=" + PINS.openskills,
          "--",
          "openskills",
          "install",
          "anthropics/skills",
          "--yes",
        ),
        "openskills install",
      );
      const b = check(
        await npm(
          box,
          "exec",
          "--yes",
          "--package=" + PINS.openskills,
          "--",
          "openskills",
          "list",
        ),
        "openskills list",
      );
      add("openskillsFetchAndList", {
        ms: a.ms + b.ms,
        bytes: a.bytes + b.bytes,
        disk: size(box.root),
      });
      box.done();
    }
    {
      const box = sandbox();
      const exec = (...a) =>
        npm(
          box,
          "exec",
          "--yes",
          "--package=" + PINS.preview,
          "--",
          "skillpick",
          ...a,
        );
      const a = await exec("update");
      // A failed catalog download is counted, not timed.
      if (a.code !== 0) failures.push(a.stderr.trim().slice(-300));
      else {
        const b = check(await exec("search", FIRST_QUERY), "preview search");
        add("skillpickPreview4", {
          ms: a.ms + b.ms,
          bytes: a.bytes + b.bytes,
          disk: size(box.root),
          top: JSON.parse(b.stdout).results.map((x) => x.name),
        });
      }
      box.done();
    }
    {
      // Install is measured; the catalog is seeded, so its download is not.
      const box = sandbox();
      const exec = (...a) =>
        npm(
          box,
          "exec",
          "--yes",
          "--package=" + PINS.candidate,
          "--",
          "skillpick",
          ...a,
        );
      seed(box, true);
      const b = check(
        await exec("--json", "try", FIRST_QUERY),
        "candidate try",
      );
      add("skillpickCandidateSeeded", {
        ms: b.ms,
        bytes: b.bytes,
        disk: size(box.root),
        top: JSON.parse(b.stdout).results.map((x) => x.name),
      });
      box.done();
    }
    console.error(
      "first",
      i + 1,
      Object.fromEntries(
        Object.entries(samples).map(([k, v]) => [k, v.at(-1).ms]),
      ),
    );
  }
  results.first = {};
  for (const [name, s] of Object.entries(samples))
    results.first[name] = {
      ...summary(s),
      diskBytes: median(s.map((x) => x.disk)),
      samples: s,
    };
  results.first.previewDownloadFailures = failures;
  save();
}

// Result names printed by `skills find`: owner/repo@skill
function slugs(text) {
  return [...text.matchAll(/^\S+\/\S+@(\S+)\s+[\d.]+[KM]? installs?/gm)].map(
    (m) => m[1],
  );
}

if (wanted("repeat")) {
  // Installed tool, repeated query online, then the same query without network.
  results.repeat = {};
  const skills = await install("skills");
  const skillpick = await install("candidate");
  seed(skillpick.box);
  const preview = await install("preview");
  await updatePreview(preview);
  const open = await install("openskills");
  check(
    await run(open.box, [open.cli, "install", "anthropics/skills", "--yes"]),
    "openskills install",
  );
  const cases = {
    skills: [
      skills.box,
      [skills.cli, "find", "playwright"],
      (r) => slugs(r.stdout).length > 0,
    ],
    skillpickCandidate: [
      skillpick.box,
      [skillpick.cli, "search", FIRST_QUERY],
      (r) => JSON.parse(r.stdout).results.length > 0,
    ],
    skillpickPreview4: [
      preview.box,
      [preview.cli, "search", FIRST_QUERY],
      (r) => JSON.parse(r.stdout).results.length > 0,
    ],
    openskillsList: [
      open.box,
      [open.cli, "list"],
      (r) => /Summary:/.test(r.stdout),
    ],
  };
  for (const offline of [false, true])
    for (const [name, [box, argv, ok]] of Object.entries(cases)) {
      const s = [];
      let success = 0;
      for (let i = 0; i < runs * 2; i++) {
        const r = await run(box, argv, { offline });
        let good = false;
        try {
          good = r.code === 0 && ok(r);
        } catch {}
        success += good;
        s.push({ ms: r.ms, bytes: r.bytes });
      }
      (results.repeat[name] ??= {})[offline ? "offline" : "online"] = {
        ...summary(s),
        success,
      };
      console.error(
        "repeat",
        name,
        offline ? "offline" : "online",
        success + "/" + s.length,
      );
    }
  for (const x of [skills, skillpick, preview, open]) x.box.done();
  save();
}

if (wanted("relevance")) {
  const skills = await install("skills");
  const skillpick = await install("candidate");
  seed(skillpick.box);
  const light = await install("candidate");
  seed(light.box, true);
  const preview = await install("preview");
  await updatePreview(preview);
  const ask = async (tool, query) => {
    const t = { skills, candidate: skillpick, light }[tool] ?? preview;
    const r = check(
      await run(t.box, [t.cli, tool === "skills" ? "find" : "search", query]),
      tool + " search",
    );
    return tool === "skills"
      ? slugs(r.stdout)
      : JSON.parse(r.stdout).results.map((x) => x.name);
  };
  const rows = [];
  for (const [task, intents] of TASKS) {
    const got = {
      candidate: (await ask("candidate", task)).slice(0, 3),
      candidateLight: (await ask("light", task)).slice(0, 3),
      preview4: (await ask("preview", task)).slice(0, 3),
    };
    const all = await ask("skills", task);
    got.skillsTask = all.slice(0, 3);
    got.skillsTaskAll = all;
    // The Skills CLI used at its best: a person writes one query per goal.
    const perGoal = [];
    for (const [query] of intents)
      perGoal.push((await ask("skills", query.replace("\\", ""))).slice(0, 3));
    const row = {
      task,
      goals: intents.length,
      results: got,
      skillsPerGoal: perGoal,
      covered: {},
    };
    for (const [mode, names] of Object.entries(got))
      row.covered[mode] = intents.filter(([, re]) =>
        names.some((n) => re.test(n)),
      ).length;
    row.covered.skillsPerGoal = intents.filter(([, re], i) =>
      perGoal[i].some((n) => re.test(n)),
    ).length;
    rows.push(row);
    console.error("relevance", rows.length, JSON.stringify(row.covered));
  }
  const goals = rows.reduce((a, r) => a + r.goals, 0);
  results.relevance = { tasks: rows.length, goals, modes: {}, rows };
  for (const mode of Object.keys(rows[0].covered))
    results.relevance.modes[mode] = {
      goalsCovered: rows.reduce((a, r) => a + r.covered[mode], 0),
      tasksFullyCovered: rows.filter((r) => r.covered[mode] === r.goals).length,
    };
  for (const x of [skills, skillpick, light, preview]) x.box.done();
  save();
}

if (wanted("private")) {
  const write = (root) => {
    for (const [name, description] of PRIVATE) {
      const dir = join(root, name);
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "SKILL.md"),
        `---\nname: ${name}\ndescription: ${description}\n---\n\n# ${name}\n`,
      );
    }
  };
  const skillpick = await install("candidate");
  seed(skillpick.box);
  write(join(skillpick.box.proj, ".claude/skills"));
  check(await run(skillpick.box, [skillpick.cli, "scan"]), "scan");
  const skills = await install("skills");
  write(join(skills.box.proj, ".claude/skills"));
  const listed = check(
    await run(skills.box, [skills.cli, "list"]),
    "skills list",
  ).stdout;
  const rows = [];
  for (const [name, , query] of PRIVATE) {
    const a = check(
      await run(skillpick.box, [skillpick.cli, "search", query], {
        offline: true,
      }),
      "private search",
    );
    const b = await run(skills.box, [skills.cli, "find", query]);
    rows.push({
      name,
      query,
      skillpickRank:
        JSON.parse(a.stdout).results.findIndex((x) => x.name === name) + 1,
      skillsFindRank: slugs(b.stdout).indexOf(name) + 1,
    });
  }
  results.private = {
    queries: rows.length,
    skillpickTop3: rows.filter(
      (r) => r.skillpickRank >= 1 && r.skillpickRank <= 3,
    ).length,
    skillsFindTop3: rows.filter(
      (r) => r.skillsFindRank >= 1 && r.skillsFindRank <= 3,
    ).length,
    skillsListShows: PRIVATE.filter(([name]) => listed.includes(name)).length,
    rows,
  };
  skillpick.box.done();
  skills.box.done();
  save();
}

if (wanted("setup")) {
  // Connect Claude Code, Codex and Cursor, offline, from local files.
  const router = resolve("router-skill");
  const samples = {};
  const agents = ["claude-code", "codex", "cursor"];
  for (let i = 0; i < runs; i++) {
    for (const tool of ["candidate", "skills", "openskills"]) {
      const { box, cli } = await install(tool);
      let commands, r, extra;
      if (tool === "candidate") {
        seed(box);
        commands = [[cli, "setup", "--yes", "--agent", ...agents]];
      } else if (tool === "skills") {
        commands = [
          [cli, "add", router, "--agent", ...agents, "--global", "--yes"],
        ];
      } else {
        const local = join(box.proj, "skillpick-router");
        cpSync(router, local, { recursive: true });
        commands = [
          [cli, "install", "./skillpick-router", "--global", "--yes"],
          [cli, "sync", "--yes"],
        ];
      }
      let ms = 0,
        bytes = 0;
      for (const c of commands) {
        r = check(await run(box, c, { offline: true }), tool + " setup");
        ms += r.ms;
        bytes += r.bytes;
      }
      extra = {
        mcpConfigs: [
          ".claude.json",
          ".codex/config.toml",
          ".cursor/mcp.json",
        ].filter(
          (f) =>
            existsSync(join(box.home, f)) &&
            readFileSync(join(box.home, f), "utf8").includes("skillpick"),
        ).length,
      };
      (samples[tool] ??= []).push({
        ms,
        bytes,
        commands: commands.length,
        ...extra,
      });
      box.done();
    }
    console.error("setup", i + 1);
  }
  results.setup = {};
  for (const [tool, s] of Object.entries(samples))
    results.setup[tool] = {
      ...summary(s),
      commands: s[0].commands,
      mcpConfigs: s[0].mcpConfigs,
    };
  save();
}

proxy.close();
rmSync(work, { recursive: true, force: true, maxRetries: 5 });
appendFileSync(process.stdout.fd, "Wrote " + out + "\n");
