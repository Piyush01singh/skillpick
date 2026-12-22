# Upgrade from 1.0.0-preview.4, and go back

Assistant settings, project lock files (`.skillpick.lock`) and downloaded
catalogs carry over. Nothing needs to be deleted first.

## Before you start

```sh
skillpick --version
skillpick doctor
```

Note the assistants listed under `agents`.

## Upgrade

```sh
npm install -g @piyush01singh/skillpick@1.0.0
skillpick update
skillpick setup --yes --agent claude-code codex
skillpick doctor
```

Replace `claude-code codex` with your own list, then restart those assistants.

- Between the first two commands, search still works on the preview catalog.
- `setup` run before `update` stops with `Catalog version differs from this CLI.
  Run skillpick update before setup.` and changes nothing.
- `update` downloads the 1.0.0 catalog and keeps the preview.4 catalog for
  rollback.
- `skillpick setup --dry-run --agent <ids>` shows what would change.

## Roll back

Switch the catalog first, then the CLI:

```sh
skillpick rollback
npm install -g @piyush01singh/skillpick@1.0.0-preview.4
skillpick install --agent claude-code codex
skillpick doctor
```

Use `install`, which preview.4 understands, and restart your assistants.
`skillpick rollback` swaps the current and previous catalogs, so running it a
second time takes you forward again.

Private skill records from `scan` or `import` (`~/.skillpick/local.json` and
`imports`) stay on disk. Preview.4 does not read them. Remove collections with
`skillpick collection remove <name> --agent <ids>` before downgrading, because
preview.4 has no `collection` command.

To disconnect completely:

```sh
skillpick uninstall --agent claude-code codex
npm uninstall -g @piyush01singh/skillpick
```

Add `--keep-data` to keep the downloaded catalogs. Settings backups stay in
`~/.skillpick/backups`.

## What was tested

On 22 December 2026, on Windows 11 with Node 22.16.0 and a temporary home
folder: preview.4 from npm with its published catalog and `claude-code` and
`codex` connected; the upgrade to a locally packed 1.0.0; `setup` before and
after the catalog switch; `rollback`; the downgrade; `install`, search and
`uninstall`.

1.0.0 is not published, so `skillpick update` could not be run. The test placed
a local, unsigned build of the 1.0.0 catalog where `update` would put it.
Download and signature verification of the real release during an upgrade are
still unverified, as are upgrades on macOS and Linux.
