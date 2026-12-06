// Server settings from the environment, validated once at start. Every problem is listed at once.
import { z } from 'zod';

const Env = z.object({
  DATABASE_URL: z.url(),
  // Compose passes an unset PORT through as '', which counts as unset.
  PORT: z.preprocess((v) => (v === '' ? undefined : v), z.coerce.number().int().min(1).max(65535).default(3000)),
  // The built web app to serve, relative to the working directory. Unset in development (Vite serves it).
  TANOOR_WEB_DIR: z.string().min(1).optional(),
});

export type Config = z.infer<typeof Env>;

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  const result = Env.safeParse(env);
  if (result.success) return result.data;
  const problems = result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
  throw new Error(`Invalid configuration:\n${problems.join('\n')}`);
}
