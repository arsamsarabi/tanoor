// Structured logging: one JSON line per event, info to stdout and warnings and errors to stderr.
// Never log tokens, passwords or secrets; ids are fine.

type Level = 'info' | 'warn' | 'error';
export type LogFields = Record<string, unknown>;

// Drizzle appends "params: ..." (bound values: tokens, emails) to its messages; never log them.
// In a stack the params sit before the frames, so cut up to the first frame and keep the frames.
const stripParams = (text: string): string => text.replace(/\nparams:[\s\S]*?(?=\n {4}at |$)/, '');

/** An error as plain fields, so JSON.stringify keeps its message and stack. */
export const errorFields = (err: unknown): LogFields =>
  err instanceof Error
    ? { error: stripParams(err.message), name: err.name, stack: err.stack && stripParams(err.stack) }
    : { error: String(err) };

export function formatLine(level: Level, msg: string, fields: LogFields = {}, now: Date = new Date()): string {
  return JSON.stringify({ time: now.toISOString(), level, msg, ...fields });
}

function write(level: Level, msg: string, fields?: LogFields): void {
  const line = `${formatLine(level, msg, fields)}\n`;
  if (level === 'info') process.stdout.write(line);
  else process.stderr.write(line);
}

export const log = {
  info: (msg: string, fields?: LogFields): void => write('info', msg, fields),
  warn: (msg: string, fields?: LogFields): void => write('warn', msg, fields),
  error: (msg: string, fields?: LogFields): void => write('error', msg, fields),
};
