import { expect, test } from 'bun:test';

test('the committed OpenAPI document matches the server', async () => {
  const proc = Bun.spawn(['bun', '../../apps/server/src/http/openapi-dump.ts'], { cwd: `${import.meta.dir}/..` });
  const live = await new Response(proc.stdout).text();
  const committed = await Bun.file(`${import.meta.dir}/../openapi.json`).text();
  expect(live, 'Run bun run api:generate').toBe(committed);
}, 30_000);
