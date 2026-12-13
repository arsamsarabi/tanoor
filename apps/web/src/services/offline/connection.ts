// Which screens only make sense with a connection (they write, upload or administer).

const NEEDS_CONNECTION: readonly RegExp[] = [
  /^\/recipes\/(new|import)\/?$/,
  /^\/recipes\/[^/]+\/edit\/?$/,
  /^\/recipes\/[^/]+\/history(\/|$)/,
  /^\/admin(\/|$)/,
  /^\/settings(\/|$)/,
];

/** True for routes that are replaced by a "needs a connection" state while offline. */
export const needsConnection = (pathname: string): boolean => NEEDS_CONNECTION.some((p) => p.test(pathname));
