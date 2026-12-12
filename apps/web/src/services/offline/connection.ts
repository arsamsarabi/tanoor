// Which screens only make sense with a connection (they write, upload or administer), and a size for the page.

const NEEDS_CONNECTION: readonly RegExp[] = [
  /^\/recipes\/new\/?$/,
  /^\/recipes\/[^/]+\/edit\/?$/,
  /^\/recipes\/[^/]+\/history(\/|$)/,
  /^\/admin(\/|$)/,
  /^\/settings(\/|$)/,
];

/** True for routes that are replaced by a "needs a connection" state while offline. */
export const needsConnection = (pathname: string): boolean => NEEDS_CONNECTION.some((p) => p.test(pathname));

/** "1.4 MB": a rough figure for the storage line. */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i++;
  }
  return `${value >= 10 ? Math.round(value) : Math.round(value * 10) / 10} ${units[i]}`;
}
