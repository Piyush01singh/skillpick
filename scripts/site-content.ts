// Reviewed, original copy for the generated pages. Skill facts (license,
// repository, commit, scripts) come from site/search-index.json instead.
export interface Guide {
  slug: string;
  id: string;
  title: string;
  summary: string;
  use: string;
  task: string;
  check: string[];
  skip: string;
  related: string[];
}

const guide = (
  slug: string,
  id: string,
  title: string,
  summary: string,
  use: string,
  task: string,
  check: string[],
  skip: string,
  related: string[],
): Guide => ({
  slug,
  id,
  title,
  summary,
  use,
  task,
  check,
  skip,
  related,
});

const addy = "addyosmani/agent-skills/";
const ws = "wshobson/agents/";

export const guides: Guide[] = [
  guide(
    "test-driven-development",
    addy + "test-driven-development",
    "Test-driven development",
    "A red, green, refactor routine for assistants that tend to write code first and tests later, or not at all.",
    "Reach for it when you are adding behaviour or reproducing a bug and want proof that the change does what you meant. The useful habit is asking the assistant to show the new test failing before it writes the implementation, so you know the test can fail.",
    "Add a discount rule to the checkout total, with a failing test first",
    [
      "The failing run is shown and fails for the expected reason, not an import error.",
      "Assertions describe observable results instead of internal calls.",
      "The refactor step leaves the same tests passing without edits.",
    ],
    "It adds little to throwaway spikes or pure styling changes, where there is no behaviour worth pinning down.",
    ["debugging-and-error-recovery", "e2e-testing"],
  ),
  guide(
    "debugging-and-error-recovery",
    addy + "debugging-and-error-recovery",
    "Debugging and error recovery",
    "A root-cause routine: reproduce, localise, reduce, fix and guard, before any guesswork.",
    "Use it when a build breaks, a test that passed yesterday fails, or an assistant has started trying random fixes. Asking for a reproduction first stops it from editing files that have nothing to do with the fault.",
    "The login test started failing after yesterday's merge",
    [
      "There is a command that reproduces the failure on demand.",
      "The explanation names a cause, not only a change that made the symptom go away.",
      "A regression test or assertion remains after the fix.",
    ],
    "For an obvious typo reported by the compiler, the full routine is more ceremony than you need.",
    ["test-driven-development", "github-actions-templates"],
  ),
  guide(
    "code-simplification",
    addy + "code-simplification",
    "Code simplification",
    "Guidance for making working code easier to read while keeping what it does unchanged.",
    "Pick it after a feature works but the diff is harder to follow than it should be. It keeps the assistant inside the area you changed and asks it to understand why something exists before removing it.",
    "Simplify the invoice export module without changing its output",
    [
      "Tests pass before and after, with no test edited to fit the new code.",
      "Removed branches were proven unused, not assumed to be.",
      "The change stays within the files you asked about.",
    ],
    "Do not combine it with a feature change. A behaviour change hidden in a cleanup is hard to review.",
    ["mattpocock-code-review", "test-driven-development"],
  ),
  guide(
    "mattpocock-code-review",
    "mattpocock/skills/code-review",
    "Two-axis code review",
    "Reviews a branch against a fixed point twice: once for repository standards, once for the requested behaviour.",
    "Use it before merging when you want to separate “is this written the way we write code” from “does this do what was asked”. The guide starts by pinning a commit or tag, which keeps the review from drifting as you keep working.",
    "Review everything on this branch since it left main",
    [
      "The fixed point is stated and matches the range you meant.",
      "Findings cite files and lines you can open.",
      "Specification gaps are reported separately from style comments.",
    ],
    "The workflow asks for parallel sub-agents. On an assistant without them, run the two passes one after the other.",
    ["receiving-code-review", "security-review"],
  ),
  guide(
    "receiving-code-review",
    "obra/superpowers/receiving-code-review",
    "Receiving code review",
    "How an assistant should handle review comments: verify each one, ask when unclear, and disagree with evidence.",
    "Load it when you paste reviewer feedback into a session. It counters the reflex to agree with everything and patch immediately, which is how a mistaken comment becomes a bug.",
    "Work through the reviewer's six comments on the payments pull request",
    [
      "Unclear comments are raised before anything is edited.",
      "Each change is checked against the codebase, not only the comment.",
      "Rejected suggestions come with a concrete reason.",
    ],
    "It is about responding to a review. To perform one, use a review guide instead.",
    ["mattpocock-code-review", "debugging-and-error-recovery"],
  ),
  guide(
    "github-actions-templates",
    ws + "github-actions-templates",
    "GitHub Actions workflow templates",
    "Starting points for test, build, matrix and deployment workflows on GitHub Actions.",
    "Use it to draft a first workflow or to add a job to an existing one. Treat the examples as patterns: your runner images, package manager and permissions decide the details.",
    "Create a GitHub Actions workflow that tests every pull request on three Node versions",
    [
      "Each job declares the smallest permissions it needs.",
      "Third-party actions are pinned to a full commit.",
      "Untrusted pull request text never reaches a shell command.",
    ],
    "Teams on another CI service should search for that service by name instead.",
    ["docker-build-strategies", "e2e-testing"],
  ),
  guide(
    "docker-build-strategies",
    "docker/skills/docker-build-strategies",
    "Docker build strategies",
    "Docker's guidance on multi-stage builds, layer caching, build secrets, users and image size.",
    "Pick it when an image is slow to build, far larger than expected, or runs as root. It helps to give the assistant your current Dockerfile and the build output rather than asking for a new file from nothing.",
    "Reduce the image size of our Node API and run it as a non-root user",
    [
      "Secrets are mounted at build time and absent from every layer.",
      "The final stage contains only what the process needs at run time.",
      "A .dockerignore keeps local files and credentials out of the context.",
    ],
    "It covers building images. Orchestration and cluster policy need a different guide.",
    ["github-actions-templates", "security-review"],
  ),
  guide(
    "stripe-integration",
    ws + "stripe-integration",
    "Stripe payment integration",
    "Checkout, subscriptions, webhooks and customer records, with notes on testing in Stripe's test mode.",
    "Use it when adding payments or repairing webhook handling. Tell the assistant which flow you want, hosted checkout or your own form, because the two have very different responsibilities.",
    "Add Stripe Checkout for a monthly plan and handle the webhook",
    [
      "Webhook signatures are verified against the raw request body.",
      "Repeated delivery of one event cannot grant access twice.",
      "Only test keys appear during development, and none are committed.",
    ],
    "It is not a compliance review. Confirm tax, refund and card-data obligations for your business.",
    ["security-review", "nextjs-app-router-patterns"],
  ),
  guide(
    "nextjs-app-router-patterns",
    ws + "nextjs-app-router-patterns",
    "Next.js App Router patterns",
    "Server Components, rendering modes, streaming, routing conventions and data fetching in the App Router.",
    "Choose it for work inside an app directory, especially when deciding what runs on the server and what ships to the browser. State your Next.js version, since caching defaults have changed between releases.",
    "Stream the dashboard page and fetch each panel on the server",
    [
      "Client components are marked only where interactivity needs them.",
      "Caching behaviour is explicit and matches your version.",
      "Server secrets cannot reach a client bundle.",
    ],
    "Pages Router projects will get advice that does not fit their file layout.",
    ["react-state-management", "responsive-design"],
  ),
  guide(
    "react-state-management",
    ws + "react-state-management",
    "React state management",
    "Choosing between local state, Zustand, Redux Toolkit, Jotai and server-state libraries.",
    "Use it when state is being passed through many layers or a store has become a dumping ground. The guide starts by sorting state into categories, which often shows that server data should not live in a global store at all.",
    "Our settings page passes the user object through five components",
    [
      "Server data, URL state and local UI state are handled separately.",
      "A new library is justified against what React already offers.",
      "Migration happens one slice at a time with tests.",
    ],
    "A small component with a single useState does not need a state architecture.",
    ["nextjs-app-router-patterns"],
  ),
  guide(
    "responsive-design",
    ws + "responsive-design",
    "Responsive layout",
    "Container queries, fluid type, CSS Grid and mobile-first breakpoints.",
    "Use it when a layout breaks between the sizes you checked, or when one component appears in columns of different widths. Container queries solve the second case more directly than viewport breakpoints.",
    "Make the pricing cards work from a 320 pixel phone to a wide monitor",
    [
      "Nothing scrolls sideways at 320 pixels.",
      "Text remains usable at 200 percent zoom.",
      "Reading order matches the visual order after rearranging.",
    ],
    "For a native mobile app, search for your platform instead of web layout.",
    ["accessibility-compliance", "tailwind-design-system"],
  ),
  guide(
    "tailwind-design-system",
    ws + "tailwind-design-system",
    "Tailwind design system",
    "Design tokens, component variants and responsive patterns for Tailwind CSS v4.",
    "Pick it when colours and spacing are repeated as arbitrary values across components. Version 4 moved configuration into CSS, so say which major version the project uses.",
    "Turn our repeated button classes into variants backed by tokens",
    [
      "Tokens are named for their purpose, not their current colour.",
      "Contrast holds in every theme you ship.",
      "Variant combinations that make no sense are not offered.",
    ],
    "Projects on Tailwind 3 should not follow version 4 configuration steps.",
    ["responsive-design", "accessibility-compliance"],
  ),
  guide(
    "accessibility-compliance",
    ws + "accessibility-compliance",
    "Accessibility compliance",
    "WCAG 2.2 oriented patterns for keyboard use, screen readers and mobile accessibility.",
    "Use it while building forms, menus and dialogs, or before a release check. Give the assistant the specific screens, since an accessibility pass over a whole repository produces shallow notes.",
    "Make the signup dialog work with a keyboard and a screen reader",
    [
      "Focus moves into the dialog, stays there and returns on close.",
      "Every control has a name that says what it does.",
      "Findings are confirmed by hand. Automated scanners miss many problems.",
    ],
    "A guide cannot certify conformance. Test with real assistive technology.",
    ["responsive-design", "e2e-testing"],
  ),
  guide(
    "e2e-testing",
    ws + "e2e-testing-patterns",
    "End-to-end testing patterns",
    "Playwright and Cypress patterns for browser tests that fail for real reasons.",
    "Choose it for user journeys such as signing in or paying, or for a suite that passes only on retry. Name your tool in the task so the examples match what you run.",
    "Test a login form with Playwright",
    [
      "Tests wait for visible outcomes, never for a fixed number of seconds.",
      "Each test creates its own data and can run alone.",
      "Selectors follow roles and labels that a user would recognise.",
    ],
    "Logic that a unit test can cover does not need a browser.",
    ["test-driven-development", "github-actions-templates"],
  ),
  guide(
    "api-and-interface-design",
    addy + "api-and-interface-design",
    "API and interface design",
    "Contract-first design, consistent errors, boundary validation and additive change.",
    "Load it before writing endpoints or a public module, when changes are still cheap. It pushes for a written contract that callers can review ahead of the implementation.",
    "Design the REST endpoints for team invitations",
    [
      "Errors share one shape across every endpoint.",
      "Input is validated where it enters the system.",
      "Retried writes cannot create duplicates.",
    ],
    "Internal helpers with a single caller rarely need a formal contract.",
    ["postgresql-table-design", "security-review"],
  ),
  guide(
    "postgresql-table-design",
    ws + "postgresql-table-design",
    "PostgreSQL table design",
    "Data types, constraints, indexes, partitioning and PostgreSQL specific traps.",
    "Use it when creating tables or reviewing a schema before real data arrives. Describe the queries you expect, because indexes follow access patterns and not the table's columns.",
    "Design tables for subscriptions, invoices and payment attempts",
    [
      "Money and timestamps use types that do not lose information.",
      "Foreign keys used in joins are indexed on purpose.",
      "Constraints enforce the rules the application assumes.",
    ],
    "Changing a large live table also needs a migration plan.",
    ["database-migration", "api-and-interface-design"],
  ),
  guide(
    "database-migration",
    ws + "database-migration",
    "Database migration",
    "Schema and data changes across common ORMs, with rollback and zero-downtime tactics.",
    "Pick it for renames, type changes and backfills on a system that stays online. Ask the assistant to split the change into steps that old and new code can both tolerate.",
    "Rename a column used by a running service without downtime",
    [
      "The change is split into expand, backfill and contract releases.",
      "A rollback path exists for each step and has been tried on a copy.",
      "Lock duration is estimated against production row counts.",
    ],
    "Never let an assistant run a migration against production unattended.",
    ["postgresql-table-design", "shipping-and-launch"],
  ),
  guide(
    "security-review",
    "affaan-m/ECC/security-review",
    "Security review checklist",
    "Checks for secrets, input validation, injection, authentication and other common web risks.",
    "Run it over changes that touch sign-in, uploads, payments or user input. A checklist is a floor: follow up anything it raises by tracing how data reaches the code.",
    "Review the new file upload endpoint for security problems",
    [
      "Each finding names an input an attacker controls and where it ends up.",
      "Authorisation is checked per object, not only that a user is signed in.",
      "No real secret is printed while demonstrating a problem.",
    ],
    "It does not replace a penetration test or a dependency audit.",
    ["api-and-interface-design", "shipping-and-launch"],
  ),
  guide(
    "performance-optimization",
    addy + "performance-optimization",
    "Performance optimization",
    "Measure, find the bottleneck, fix it, verify and guard against regression.",
    "Use it when a page or endpoint is slow and you have, or can collect, numbers. The order matters: a change without a baseline cannot show that it helped.",
    "The product list takes four seconds to load on a mid-range phone",
    [
      "A baseline is recorded before any edit.",
      "One change is measured at a time and useless ones are reverted.",
      "A budget or test stops the problem from returning.",
    ],
    "Premature tuning of code nobody waits on is wasted effort.",
    ["responsive-design", "postgresql-table-design"],
  ),
  guide(
    "shipping-and-launch",
    addy + "shipping-and-launch",
    "Shipping and launch checklist",
    "Pre-launch checks, feature flags, staged rollout and the signals that should stop one.",
    "Load it a few days before a release, not on the day. It is most useful for writing down who watches which number and what makes you roll back.",
    "Prepare our new billing page for a staged production rollout",
    [
      "The rollback has been rehearsed, not only described.",
      "Alert thresholds are numbers agreed before launch.",
      "The flag has an owner and a removal date.",
    ],
    "Marketing launch planning is a different job from releasing software safely.",
    ["security-review", "performance-optimization"],
  ),
  guide(
    "react-native-design",
    ws + "react-native-design",
    "React Native interface design",
    "Styling, navigation and Reanimated animation for cross-platform mobile screens.",
    "Choose it for screens in a React Native or Expo app. Say which platforms you ship, because spacing, safe areas and back behaviour differ between them.",
    "Build an onboarding flow with animated page transitions",
    [
      "Safe areas and the on-screen keyboard do not hide controls.",
      "Animations respect the reduce motion setting.",
      "Both platforms are checked on a device or simulator.",
    ],
    "Native Swift or Kotlin projects should use a platform guide.",
    ["mobile-android-design", "swiftui-pro"],
  ),
  guide(
    "mobile-android-design",
    ws + "mobile-android-design",
    "Android design with Jetpack Compose",
    "Material Design 3 and Compose patterns for native Android screens.",
    "Use it for new Compose screens or when moving an XML layout across. Include your minimum SDK, since some components and behaviours depend on it.",
    "Build an Android settings screen with Jetpack Compose",
    [
      "State is hoisted so previews and tests can drive the screen.",
      "Dynamic colour and dark theme stay readable.",
      "Large font sizes do not clip labels.",
    ],
    "It is not a guide to Android build tooling or store release.",
    ["react-native-design", "accessibility-compliance"],
  ),
  guide(
    "swiftui-pro",
    "twostraws/SwiftUI-Agent-Skill/swiftui-pro",
    "SwiftUI review",
    "A review guide for modern SwiftUI APIs, maintainability and performance.",
    "Point it at existing views when you suspect dated APIs or slow updates. It produces a file-by-file review, so choose the files that matter first.",
    "Review our SwiftUI list views for deprecated APIs and performance",
    [
      "Suggested APIs exist on your minimum deployment target.",
      "Performance claims are confirmed with Instruments.",
      "Accessibility labels survive the refactor.",
    ],
    "UIKit screens fall outside what it reviews.",
    ["mobile-android-design", "code-simplification"],
  ),
];

export interface Agent {
  id: string;
  name: string;
  skills: string;
  config: string;
  entry: string;
  note: string;
  tip: string;
  // Documentation the locations were checked against. Assistants with sources
  // get a section on the agents/ page instead of a page of their own.
  sources?: [string, string][];
}

export const assistants: Agent[] = [
  {
    id: "claude-code",
    name: "Claude Code",
    skills: "~/.claude/skills",
    config: "~/.claude.json",
    entry: "An mcpServers entry named skillpick with a command and arguments.",
    note: "Claude Code reads the router skill from its skills directory, so it can decide on its own to search at the start of a multi-step task.",
    tip: "After restarting, run /mcp to confirm the server is connected before blaming a missing suggestion on the search.",
  },
  {
    id: "codex",
    name: "Codex",
    skills: "~/.agents/skills",
    config: "~/.codex/config.toml",
    entry: "A [mcp_servers.skillpick] table in TOML.",
    note: "Codex keeps MCP servers in TOML rather than JSON. Skillpick appends its own table and leaves the rest of the file as it was.",
    tip: "If you already define mcp_servers.skillpick by hand, installation stops instead of overwriting it. Rename or remove your table first.",
  },
  {
    id: "cursor",
    name: "Cursor",
    skills: "~/.cursor/skills",
    config: "~/.cursor/mcp.json",
    entry: "An mcpServers entry named skillpick with a command and arguments.",
    note: "Skillpick installs at user scope, so the server is available in every Cursor project for your account.",
    tip: "Check the MCP page in Cursor settings after restarting. A red status usually means the Node path moved, which skillpick doctor --fix repairs.",
  },
  {
    id: "copilot",
    name: "GitHub Copilot CLI",
    skills: "~/.copilot/skills",
    config: "~/.copilot/mcp-config.json",
    entry:
      "A local server entry with command, arguments and an allowed tools list.",
    note: "The entry uses the local server type and allows the Skillpick tools, which are limited to searching and reading guides and tool suggestions.",
    tip: "VS Code's documentation says Copilot sessions there read the same MCP file and skills directory. Skillpick has not been tested in VS Code.",
  },
  {
    id: "gemini-cli",
    name: "Gemini CLI",
    skills: "~/.gemini/skills",
    config: "~/.gemini/settings.json",
    entry: "An mcpServers entry named skillpick inside settings.json.",
    note: "The settings file holds more than MCP servers. Skillpick edits only its own key and keeps your comments and other settings.",
    tip: "If settings.json does not parse, fix it first. Skillpick refuses to edit a file it cannot read reliably.",
  },
  {
    id: "opencode",
    name: "OpenCode",
    skills: "~/.config/opencode/skills",
    config: "~/.config/opencode/opencode.json (or an existing opencode.jsonc)",
    entry: "A local entry under mcp, enabled, with the command as a list.",
    note: "When an opencode.jsonc already exists, Skillpick edits that file rather than creating a second configuration.",
    tip: "Run the preview first if you keep both files, and confirm which one it reports.",
  },
  {
    id: "antigravity",
    name: "Antigravity",
    skills: "~/.gemini/config/skills",
    config: "~/.gemini/config/mcp_config.json",
    entry: "An mcpServers entry named skillpick with a command and arguments.",
    note: "Antigravity uses a config folder under .gemini that is separate from Gemini CLI's settings, so connect each one you use.",
    tip: "Older installations may leave a legacy Antigravity directory. The installer warns when it sees one so you can inspect it.",
  },
  {
    id: "devin",
    name: "Devin (formerly Windsurf)",
    skills: "~/.config/devin/skills (Windows: %APPDATA%\\devin\\skills)",
    config:
      "~/.config/devin/mcp_config.json (Windows: %APPDATA%\\devin\\mcp_config.json)",
    entry: "An mcpServers entry named skillpick with a command and arguments.",
    note: "Windsurf is now Devin Desktop. Its Devin Local agent and the Devin CLI read one user configuration, so a single setup covers both.",
    tip: "Devin CLI before v3000.3 kept servers in config.json and moves them at startup. Update Devin before connecting. The older ~/.codeium/windsurf file is not changed.",
    sources: [
      [
        "MCP configuration",
        "https://docs.devin.ai/cli/extensibility/mcp/configuration",
      ],
      ["Skills", "https://docs.devin.ai/cli/extensibility/skills/overview"],
    ],
  },
  {
    id: "cline",
    name: "Cline",
    skills: "~/.cline/skills",
    config: "~/.cline/data/settings/cline_mcp_settings.json",
    entry: "An mcpServers entry named skillpick with a command and arguments.",
    note: "The Cline CLI and current editor extension share this file. The extension copies servers from its older per-editor file into it.",
    tip: "If an older extension does not list Skillpick, update the extension. CLINE_DIR and the other Cline path variables are not followed.",
    sources: [
      ["MCP", "https://docs.cline.bot/mcp/mcp-overview"],
      ["Skills", "https://docs.cline.bot/customization/skills"],
    ],
  },
  {
    id: "kiro",
    name: "Kiro",
    skills: "~/.kiro/skills",
    config: "~/.kiro/settings/mcp.json",
    entry: "An mcpServers entry named skillpick with a command and arguments.",
    note: "Kiro applies this user file in every workspace. A workspace file with the same server name takes priority.",
    tip: "Custom agents in Kiro do not load skills by default. Add the skill folder to the agent's resources if you use one.",
    sources: [
      ["MCP configuration", "https://kiro.dev/docs/mcp/configuration/"],
      ["Skills", "https://kiro.dev/docs/skills/"],
    ],
  },
  {
    id: "amp",
    name: "Amp",
    skills: "~/.config/amp/skills",
    config: "~/.config/amp/settings.json (or an existing settings.jsonc)",
    entry:
      "An entry named skillpick under amp.mcpServers with a command and arguments.",
    note: "Amp uses the same location on Windows, under your user profile. The settings file holds other options, which stay as they are.",
    tip: "If you keep both settings.json and settings.jsonc, the installer edits settings.json and says so.",
    sources: [
      ["Configuration", "https://ampcode.com/docs/cli/settings"],
      ["Skills", "https://ampcode.com/docs/customize/skills"],
    ],
  },
  {
    id: "qwen-code",
    name: "Qwen Code",
    skills: "~/.qwen/skills",
    config: "~/.qwen/settings.json",
    entry: "An mcpServers entry named skillpick inside settings.json.",
    note: "Qwen Code keeps MCP servers beside its other settings. Skillpick edits only its own key and keeps your comments.",
    tip: "Qwen Code ignores configured servers when started with --bare or --safe-mode. QWEN_HOME is not followed.",
    sources: [
      ["MCP", "https://qwenlm.github.io/qwen-code-docs/en/users/features/mcp/"],
      [
        "Skills",
        "https://qwenlm.github.io/qwen-code-docs/en/users/features/skills/",
      ],
    ],
  },
  {
    id: "zed",
    name: "Zed",
    skills: "~/.agents/skills (shared with Codex)",
    config:
      "~/.config/zed/settings.json (Windows: %APPDATA%\\Zed\\settings.json)",
    entry:
      "An entry named skillpick under context_servers with a command and arguments.",
    note: "Zed reads user skills only from the shared ~/.agents/skills folder. If Codex uses it too, disconnecting one keeps the files for the other.",
    tip: "Open Settings, AI, MCP Servers and look for a green dot. External agents and terminal threads in Zed can use their own MCP settings.",
    sources: [
      ["MCP", "https://zed.dev/docs/ai/mcp"],
      ["Skills", "https://zed.dev/docs/ai/skills"],
    ],
  },
  {
    id: "warp",
    name: "Warp",
    skills: "~/.warp/skills",
    config: "~/.warp/.mcp.json",
    entry: "An mcpServers entry named skillpick with a command and arguments.",
    note: "This is the file for the Warp app, which starts its servers automatically.",
    tip: "The separate Warp Agent CLI keeps its servers in another file, which Skillpick does not change.",
    sources: [
      ["MCP", "https://docs.warp.dev/agents/capabilities/mcp/"],
      [
        "File locations",
        "https://docs.warp.dev/terminal/settings/file-locations/",
      ],
    ],
  },
  {
    id: "junie",
    name: "Junie CLI",
    skills: "~/.junie/skills",
    config: "~/.junie/mcp/mcp.json",
    entry: "An mcpServers entry named skillpick with a command and arguments.",
    note: "Junie imports servers from this user file and enables them by default.",
    tip: "Run /mcp in Junie CLI to check that the server is active.",
    sources: [
      [
        "MCP configuration",
        "https://junie.jetbrains.com/docs/junie-cli-mcp-configuration.html",
      ],
      ["Skills", "https://junie.jetbrains.com/docs/agent-skills.html"],
    ],
  },
  {
    id: "droid",
    name: "Factory Droid",
    skills: "~/.factory/skills",
    config: "~/.factory/mcp.json",
    entry: "An mcpServers entry named skillpick with a command and arguments.",
    note: "Droid reads this user file in every project and reloads it when it changes.",
    tip: "Run /mcp in Droid to see which file each server comes from. An organization policy can block servers it does not list.",
    sources: [
      ["MCP", "https://docs.factory.com/harness/mcp"],
      ["Skills", "https://docs.factory.com/harness/skills"],
    ],
  },
  {
    id: "kilo",
    name: "Kilo Code",
    skills: "~/.kilo/skills",
    config:
      "~/.config/kilo/kilo.jsonc (or an existing Kilo configuration file)",
    entry: "A local entry under mcp, enabled, with the command as a list.",
    note: "The Kilo CLI and VS Code extension share this configuration. Skillpick edits the same file that Kilo saves to.",
    tip: "Run the preview first if you keep more than one Kilo configuration file, and confirm which one it reports.",
    sources: [
      ["MCP", "https://kilo.ai/docs/automate/mcp/using-in-kilo-code"],
      ["Skills", "https://kilo.ai/docs/customize/skills"],
    ],
  },
];

export interface Workflow {
  slug: string;
  title: string;
  summary: string;
  task: string;
  steps: [string, string, string?][];
  outcome: string;
  guides: string[];
}

export const workflows: Workflow[] = [
  {
    slug: "add-payments",
    title: "Add payments to a web app",
    summary:
      "Split a payment feature into integration, data and security questions before the assistant writes code.",
    task: "Add Stripe subscriptions and store each customer's plan",
    steps: [
      [
        "Search for the whole goal",
        "Name the provider and the data you keep so both parts can match.",
        'skillpick search --human "Add Stripe subscriptions and store each plan in Postgres"',
      ],
      [
        "Read before loading",
        "Open the source link of each match. Drop any guide written for a stack you do not use.",
      ],
      [
        "Load the integration guide",
        "Give your assistant the guide you chose, then ask for a plan before edits.",
        "skillpick use wshobson/agents/stripe-integration",
      ],
      [
        "Check the risky path",
        "Replay a webhook twice in test mode and confirm the customer is updated once.",
      ],
    ],
    outcome:
      "You end with a plan that names the webhook, the stored fields and the test you will run.",
    guides: [
      "stripe-integration",
      "postgresql-table-design",
      "security-review",
    ],
  },
  {
    slug: "test-a-login-form",
    title: "Test a login form in the browser",
    summary:
      "Turn a vague request for tests into a short list of user journeys and stable selectors.",
    task: "Test a login form with Playwright",
    steps: [
      [
        "Search with the tool name",
        "Mentioning Playwright keeps unit-testing guides out of the way.",
        'skillpick search --human "Test a login form with Playwright"',
      ],
      [
        "List the journeys",
        "Ask for success, wrong password, empty fields and a locked account before any code.",
      ],
      [
        "Load the testing guide",
        "Use it to shape selectors and waiting.",
        "skillpick use wshobson/agents/e2e-testing-patterns",
      ],
      [
        "Prove the tests can fail",
        "Break the error message once and watch the matching test turn red.",
      ],
    ],
    outcome:
      "A small suite that covers real outcomes and does not rely on fixed delays.",
    guides: ["e2e-testing", "test-driven-development"],
  },
  {
    slug: "set-up-ci",
    title: "Set up continuous integration",
    summary:
      "Draft a pull request workflow with narrow permissions and a clear failure signal.",
    task: "Create a GitHub Actions workflow for CI and CD",
    steps: [
      [
        "Search",
        "Name the service you use.",
        'skillpick search --human "Create a GitHub Actions workflow for CI and CD"',
      ],
      [
        "Start with checks only",
        "Ask for install, lint and test on pull requests. Leave deployment for a second change.",
      ],
      [
        "Load a template guide",
        "Adapt its examples to your package manager.",
        "skillpick use wshobson/agents/github-actions-templates",
      ],
      [
        "Review permissions",
        "Confirm the token is read-only unless a job proves it needs more.",
      ],
    ],
    outcome:
      "One workflow file you can explain line by line, proven by a deliberately failing commit.",
    guides: ["github-actions-templates", "docker-build-strategies"],
  },
  {
    slug: "fix-a-failing-build",
    title: "Fix a failing build",
    summary:
      "Stop guess-and-retry loops by asking for a reproduction and a cause before a patch.",
    task: "Debug a failing React application",
    steps: [
      [
        "Include the error",
        "Paste the key error words into the task. Remove paths or tokens you do not want your assistant to see.",
        'skillpick search --human "Debug a failing React build: module not found"',
      ],
      [
        "Load the debugging guide",
        "It asks for reproduction before edits.",
        "skillpick use addyosmani/agent-skills/debugging-and-error-recovery",
      ],
      [
        "Reduce",
        "Have the assistant narrow the failure to a file or dependency.",
      ],
      ["Guard", "Keep a test or a CI step that would have caught it."],
    ],
    outcome:
      "A fix you can justify, plus something that stops the same break returning.",
    guides: ["debugging-and-error-recovery", "react-state-management"],
  },
  {
    slug: "review-before-merge",
    title: "Review a branch before merging",
    summary: "Give an assistant a fixed range and two separate questions.",
    task: "Review this pull request before merging",
    steps: [
      [
        "Search",
        "Ask for review rather than improvement so the matches stay read-only.",
        'skillpick search --human "Review a pull request before merging"',
      ],
      [
        "Pin the range",
        "State the base branch or commit so the review covers exactly your changes.",
      ],
      [
        "Load the review guide",
        "Keep standards findings and behaviour findings apart.",
        "skillpick use mattpocock/skills/code-review",
      ],
      [
        "Answer the comments",
        "Verify each finding before changing code.",
        "skillpick use obra/superpowers/receiving-code-review",
      ],
    ],
    outcome: "A short, checkable list of findings instead of general praise.",
    guides: [
      "mattpocock-code-review",
      "receiving-code-review",
      "security-review",
    ],
  },
  {
    slug: "prepare-a-launch",
    title: "Prepare a production launch",
    summary:
      "Walk security, performance and rollback checks in an order that leaves time to fix things.",
    task: "Get our web app ready for a production launch",
    steps: [
      [
        "Search for the checks",
        "List the concerns in one sentence so each can match.",
        'skillpick search --human "Security review, performance and staged rollout before launch"',
      ],
      [
        "Security first",
        "Findings here are the most likely to delay a date.",
        "skillpick use affaan-m/ECC/security-review",
      ],
      [
        "Measure speed",
        "Record a baseline on the slowest page you care about.",
      ],
      [
        "Write the rollback",
        "Name the trigger, the person and the command.",
        "skillpick use addyosmani/agent-skills/shipping-and-launch",
      ],
    ],
    outcome: "A go or no-go list with an owner for every open item.",
    guides: [
      "security-review",
      "performance-optimization",
      "shipping-and-launch",
    ],
  },
];

export interface Collection {
  name: string;
  title: string;
  description: string;
  // Optional fields written by the manifests in collections/.
  compatibility?: string[];
  skills: {
    id: string;
    reason: string;
    name?: string;
    license?: string;
    url?: string;
    has_scripts?: boolean;
    tier?: string;
  }[];
}

const pick = (slug: string, reason: string) => ({
  id: guides.find((g) => g.slug === slug)!.id,
  reason,
});

// Shown only while collections/<name>.json is absent. Manifests in that
// directory use exactly this shape and replace these drafts.
export const draftCollections: Collection[] = [
  {
    name: "saas",
    title: "SaaS collection",
    description:
      "Payments, data, API contracts and a security pass for a subscription product.",
    skills: [
      pick(
        "stripe-integration",
        "Subscriptions and webhooks are the revenue path.",
      ),
      pick("postgresql-table-design", "Billing data is hard to reshape later."),
      pick(
        "api-and-interface-design",
        "Customers come to depend on your endpoints.",
      ),
      pick("security-review", "Accounts and payments raise the stakes."),
    ],
  },
  {
    name: "frontend",
    title: "Frontend collection",
    description:
      "Layout, accessibility, state and styling for web interfaces built with React.",
    skills: [
      pick("responsive-design", "Layouts have to survive every width."),
      pick("accessibility-compliance", "Keyboard and screen reader support."),
      pick("react-state-management", "Keeps data flow understandable."),
      pick("tailwind-design-system", "Consistent tokens and variants."),
    ],
  },
  {
    name: "production-readiness",
    title: "Production readiness collection",
    description:
      "The checks to run before real users arrive: pipeline, security, speed and rollback.",
    skills: [
      pick("github-actions-templates", "Every change gets the same checks."),
      pick("security-review", "Catches common web risks."),
      pick("performance-optimization", "Sets a measured baseline."),
      pick("shipping-and-launch", "Plans rollout and rollback."),
    ],
  },
  {
    name: "mobile",
    title: "Mobile collection",
    description:
      "Screen design and review guidance for React Native, Android and SwiftUI projects.",
    skills: [
      pick("react-native-design", "Cross-platform screens."),
      pick("mobile-android-design", "Native Android with Compose."),
      pick("swiftui-pro", "Review for Apple platforms."),
    ],
  },
  {
    name: "code-quality",
    title: "Code quality collection",
    description:
      "Tests, debugging, simplification and review habits for any codebase.",
    skills: [
      pick("test-driven-development", "Proof that changes work."),
      pick("debugging-and-error-recovery", "Causes before patches."),
      pick("code-simplification", "Readable code, same behaviour."),
      pick("mattpocock-code-review", "A second pass before merging."),
    ],
  },
];
