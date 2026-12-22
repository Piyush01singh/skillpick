// Regenerate collection provenance from a verified catalog build. Edit the
// picks here, review each guide, then run:
//   pnpm exec tsx scripts/collections.ts [catalog/build]
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { catalog, catalogAgents } from "../packages/core/src/schema";

const picks: Record<string, [string, string, [string, string][]]> = {
  saas: [
    "SaaS essentials",
    "Payments, billing, data, email, analytics and application security for a subscription product.",
    [
      [
        "wshobson/agents/stripe-integration",
        "Checkout, subscriptions and webhook handling with Stripe.",
      ],
      [
        "wshobson/agents/billing-automation",
        "Invoicing, proration and failed-payment recovery for recurring revenue.",
      ],
      [
        "wshobson/agents/postgresql-table-design",
        "Schema, constraint and index decisions for the application database.",
      ],
      [
        "wshobson/agents/nextjs-app-router-patterns",
        "A common full-stack base for SaaS front ends and server actions.",
      ],
      [
        "alirezarezvani/claude-skills/email-template-builder",
        "Transactional email for verification, receipts and password resets.",
      ],
      [
        "coreyhaines31/marketingskills/analytics",
        "Event naming and tracking plans for activation and conversion.",
      ],
      [
        "affaan-m/ECC/security-review",
        "Checklist for authentication, input handling, secrets and payment code.",
      ],
    ],
  ],
  frontend: [
    "Frontend craft",
    "React and Next.js components, styling, responsive layout, accessibility and component tests.",
    [
      [
        "wshobson/agents/nextjs-app-router-patterns",
        "Server and client component boundaries in Next.js.",
      ],
      [
        "wshobson/agents/react-state-management",
        "Choosing between local, global and server state.",
      ],
      [
        "wshobson/agents/tailwind-design-system",
        "Design tokens and component variants in Tailwind CSS v4.",
      ],
      [
        "wshobson/agents/responsive-design",
        "Container queries, fluid type and mobile-first layout.",
      ],
      [
        "wshobson/agents/accessibility-compliance",
        "WCAG 2.2 patterns for keyboard and screen reader support.",
      ],
      [
        "wshobson/agents/web-component-design",
        "Reusable component APIs and composition.",
      ],
      [
        "affaan-m/ECC/react-testing",
        "Behavior-focused component and accessibility tests.",
      ],
    ],
  ],
  "production-readiness": [
    "Production readiness",
    "Delivery pipeline, tracing, security review, failure diagnosis and incident follow-up before launch.",
    [
      [
        "wshobson/agents/github-actions-templates",
        "CI and deployment workflows with security checks.",
      ],
      [
        "wshobson/agents/distributed-tracing",
        "Request tracing to locate latency and failures across services.",
      ],
      [
        "affaan-m/ECC/security-review",
        "Pre-release review of auth, inputs, secrets and endpoints.",
      ],
      [
        "addyosmani/agent-skills/debugging-and-error-recovery",
        "Root-cause triage when builds or behavior break.",
      ],
      [
        "wshobson/agents/postmortem-writing",
        "Blameless incident write-ups with action items.",
      ],
      [
        "obra/superpowers/verification-before-completion",
        "Requires fresh evidence before declaring work done.",
      ],
    ],
  ],
  mobile: [
    "Mobile development",
    "React Native, Swift and Kotlin guidance plus an app release gate.",
    [
      [
        "wshobson/agents/react-native-design",
        "React Native styling, navigation and animation.",
      ],
      [
        "affaan-m/ECC/swift-actor-persistence",
        "Thread-safe local persistence for iOS and macOS apps.",
      ],
      [
        "affaan-m/ECC/swift-protocol-di-testing",
        "Testable Swift code with mocked file system and network.",
      ],
      [
        "affaan-m/ECC/kotlin-testing",
        "Kotlin and coroutine testing for Android and shared code.",
      ],
      [
        "alirezarezvani/claude-skills/mobile-release",
        "Store rejection and staged-rollout checks; includes Python scripts to review before running.",
      ],
    ],
  ],
  "code-quality": [
    "Code quality",
    "Test-first development, simplification, interface design, review handling and documentation.",
    [
      [
        "addyosmani/agent-skills/test-driven-development",
        "Red, green, refactor loop for features and bug fixes.",
      ],
      [
        "addyosmani/agent-skills/code-simplification",
        "Behavior-preserving cleanup of complex code.",
      ],
      [
        "addyosmani/agent-skills/api-and-interface-design",
        "Stable module and API boundaries.",
      ],
      [
        "obra/superpowers/receiving-code-review",
        "Verify review feedback before implementing it.",
      ],
      [
        "addyosmani/agent-skills/documentation-and-adrs",
        "Record decisions and catch documentation drift.",
      ],
    ],
  ],
};

const data = catalog.parse(
  JSON.parse(
    readFileSync(
      join(resolve(process.argv[2] ?? "catalog/build"), "catalog.json"),
      "utf8",
    ),
  ),
);
for (const [name, [title, description, list]] of Object.entries(picks)) {
  const skills = list.map(([id, reason]) => {
    const s = data.skills.find((x) => x.id === id);
    if (!s || s.tier === "excluded" || s.tier === "pack:security-research")
      throw Error("Not a visible catalog skill: " + id);
    return {
      id,
      reason,
      name: s.name,
      tier: s.tier,
      license: s.license,
      attribution: s.attribution,
      repo: s.source.repo,
      path: s.source.path,
      commit: s.source.commit,
      url: s.source.url,
      has_scripts: s.has_scripts,
      files: s.files.map(({ path, upstream_path, sha256, bytes }) => ({
        path,
        ...(upstream_path ? { upstream_path } : {}),
        sha256,
        bytes,
      })),
    };
  });
  const compatibility = catalogAgents.filter((a) =>
    list.every(
      ([id]) => data.skills.find((x) => x.id === id)!.compat[a] !== "no",
    ),
  );
  writeFileSync(
    join("collections", name + ".json"),
    JSON.stringify(
      { name, title, description, compatibility, skills },
      null,
      2,
    ) + "\n",
  );
  console.log(name, skills.length);
}
