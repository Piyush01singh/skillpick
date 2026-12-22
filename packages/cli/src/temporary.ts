// npx, pnpm dlx, yarn dlx and bunx run from caches that can be pruned at any
// time. Never write those paths into assistant settings.
export function temporaryInstall(path: string) {
  return /[\\/]_npx[\\/]|pnpm[^\\/]*[\\/](?:[^\\/]+[\\/])*dlx[\\/]|[\\/]xfs-[^\\/]+[\\/]dlx-|[\\/]bunx-/i.test(
    path,
  );
}
