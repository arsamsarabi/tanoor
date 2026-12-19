import { expect, test } from 'bun:test';
import { AiError, anthropicProvider } from './provider';

const KEY = 'sk-test-secret-key';
const request = { system: 'sys', content: [{ type: 'text' as const, text: 'hi' }] };
const answering = (status: number, body: unknown) => {
  const seen: { url: string; init: RequestInit }[] = [];
  const fetcher = (async (url: string, init: RequestInit): Promise<Response> => {
    seen.push({ url, init });
    return Response.json(body, { status });
  }) as unknown as typeof fetch;
  return {
    seen,
    provider: anthropicProvider({ apiKey: KEY, model: 'm1', baseUrl: 'https://api.test', fetch: fetcher }),
  };
};
const reason = async (p: Promise<unknown>): Promise<string> => {
  try {
    await p;
  } catch (err) {
    if (err instanceof AiError) {
      expect(err.message).not.toContain(KEY);
      return err.reason;
    }
    throw err;
  }
  return 'none';
};

test('sends the documented request and returns the text block', async () => {
  const { seen, provider } = answering(200, {
    stop_reason: 'end_turn',
    content: [
      { type: 'thinking', thinking: '' },
      { type: 'text', text: '{"a":1}' },
    ],
  });
  expect(await provider(request)).toBe('{"a":1}');
  const [call] = seen;
  expect(call?.url).toBe('https://api.test/v1/messages');
  const headers = call?.init.headers as Record<string, string>;
  expect(headers['x-api-key']).toBe(KEY);
  expect(headers['anthropic-version']).toBeTruthy();
  const body = JSON.parse(String(call?.init.body));
  expect(body).toMatchObject({ model: 'm1', system: 'sys', messages: [{ role: 'user', content: request.content }] });
  expect(body.output_config.format).toMatchObject({ type: 'json_schema', schema: { additionalProperties: false } });
  // Sonnet 5.5 rejects thinking: disabled, and no tools are offered.
  expect(body.thinking).toBeUndefined();
  expect(body.tools).toBeUndefined();
  expect(JSON.stringify(body)).not.toContain(KEY);
});

test('every way it can go wrong becomes an AiError without the key', async () => {
  const ok = { content: [{ type: 'text', text: '{}' }] };
  expect(await reason(answering(200, { ...ok, stop_reason: 'refusal' }).provider(request))).toBe('refused');
  expect(await reason(answering(200, { ...ok, stop_reason: 'max_tokens' }).provider(request))).toBe('invalid');
  expect(await reason(answering(200, { stop_reason: 'end_turn', content: [] }).provider(request))).toBe('invalid');
  expect(await reason(answering(401, { error: { message: KEY } }).provider(request))).toBe('unavailable');
  expect(await reason(answering(400, {}).provider(request))).toBe('unavailable');
  for (const status of [429, 500, 529]) expect(await reason(answering(status, {}).provider(request))).toBe('busy');
  const down = anthropicProvider({
    apiKey: KEY,
    model: 'm',
    baseUrl: 'https://api.test',
    fetch: (async () => {
      throw new Error(`connect failed for ${KEY}`);
    }) as unknown as typeof fetch,
  });
  expect(await reason(down(request))).toBe('unavailable');
});
