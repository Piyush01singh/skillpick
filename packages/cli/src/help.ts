// Command summaries and the grouped list shown by `skillpick --help`.
import type { Command } from "commander";

// Most used first. A missing summary keeps the command's own description.
const groups: [string, [name: string, summary?: string][]][] = [
  [
    "Find a skill",
    [
      ["try"],
      ["search", "Find up to three skills for a task (--human for plain text)"],
      ["use", "Print a skill's instructions by ID"],
      ["recommend"],
    ],
  ],
  [
    "Set up",
    [
      ["setup"],
      ["doctor", "Check the catalog, models and connected assistants"],
      ["update", "Download the catalog that matches this CLI version"],
      ["rollback", "Restore the previous catalog"],
      ["install", "Connect assistants without the guided setup"],
      ["uninstall", "Disconnect assistants and delete Skillpick data"],
    ],
  ],
  [
    "Your own skills",
    [["scan"], ["refresh"], ["local"], ["import"], ["remove"], ["collection"]],
  ],
  [
    "This project",
    [
      ["init", "Create .skillpick.lock for this project's preferences"],
      ["pin", "Prefer a skill in this project"],
      ["off", "Hide a skill in this project"],
      ["unpin", "Clear a pin or block"],
      ["list", "Show this project's pinned and blocked skills"],
    ],
  ],
  [
    "More",
    [
      ["export", "Print a skill as a prompt or save it as a ZIP file"],
      ["tools", "Browse the reference list of developer tools"],
      ["pack", "Turn the security-research skills on or off"],
      ["runtime"],
      ["cache", "Show the size of the download cache or clear it"],
      ["telemetry", "Show or change the optional usage statistics"],
      ["serve", "Run the MCP server on standard input and output"],
      ["version", "Print the CLI version"],
    ],
  ],
];

// Call after every command is registered.
export function organizeHelp(cli: Command) {
  const listed = groups.flatMap(([, commands]) => commands);
  for (const [name, summary] of listed) {
    const command = cli.commands.find((c) => c.name() === name);
    if (command && summary && !command.description())
      command.description(summary);
  }
  const names = new Set(listed.map(([name]) => name));
  const rest = cli.commands
    .map((c) => c.name())
    .filter((name) => !names.has(name));
  // Subcommands copied their help settings when created, so only the top
  // level drops the default flat list.
  cli.configureHelp({ visibleCommands: () => [] });
  cli.addHelpText("after", () => {
    const helper = cli.createHelp();
    helper.prepareContext({
      helpWidth: process.stdout.columns ?? 80,
    });
    const sections = [
      ...groups.map(([title, c]) => [title, c.map(([n]) => n)] as const),
      ...(rest.length ? [["Other", rest] as const] : []),
    ].map(
      ([title, list]) =>
        [
          title,
          list.flatMap((name) => {
            const c = cli.commands.find((x) => x.name() === name);
            if (!c) return [];
            const args = c.registeredArguments.map((a) => {
              const label = a.name() + (a.variadic ? "..." : "");
              return a.required ? "<" + label + ">" : "[" + label + "]";
            });
            return [
              {
                term: [[name, ...c.aliases()].join(", "), ...args].join(" "),
                about: c.description(),
              },
            ];
          }),
        ] as const,
    );
    const width = Math.max(
      ...sections.flatMap(([, rows]) => rows.map((r) => r.term.length)),
    );
    return (
      "\n" +
      sections
        .map(
          ([title, rows]) =>
            title +
            ":\n" +
            rows
              .map((r) => helper.formatItem(r.term, width, r.about, helper))
              .join("\n"),
        )
        .join("\n\n") +
      "\n\nRun skillpick <command> --help for its options.\n" +
      "Used to `npx skills`? See https://skillpick-site.vercel.app/compare/vercel-skills/"
    );
  });
}
