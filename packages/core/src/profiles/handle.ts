// A cook's public address: tanoor.example/u/<handle>. One namespace for the whole instance.

export const HANDLE_MIN = 3;
export const HANDLE_MAX = 30;

/** Lowercase letters and digits, with single hyphens between them; no hyphen at either end. */
const HANDLE_SHAPE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Words that would read as the instance speaking, or that clash with a page of the app. */
export const RESERVED_HANDLES: ReadonlySet<string> = new Set([
  'admin',
  'administrator',
  'api',
  'about',
  'help',
  'explore',
  'moderator',
  'root',
  'settings',
  'sign-in',
  'sign-up',
  'support',
  'system',
  'tanoor',
  'u',
]);

export type HandleProblem = 'length' | 'shape' | 'reserved';

/** Why a handle can't be used, or null when its shape is fine (whether it is taken is the database's call). */
export function handleProblem(handle: string): HandleProblem | null {
  if (handle.length < HANDLE_MIN || handle.length > HANDLE_MAX) return 'length';
  if (!HANDLE_SHAPE.test(handle)) return 'shape';
  if (RESERVED_HANDLES.has(handle)) return 'reserved';
  return null;
}
