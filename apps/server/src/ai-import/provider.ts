// The model call: Anthropic's Messages API over plain fetch (docs: Messages, Vision, Structured outputs).
// The key is only ever sent as a header; neither it nor the prompt or the answer is logged.
import { errorFields, log } from '@tanoor/core/log';
import { MODEL_RECIPE_JSON_SCHEMA } from './draft';

const API_VERSION = '2026-10-21';
/** Room for the JSON and for the model's own (hidden) thinking, which counts toward the limit. */
const MAX_TOKENS = 16_000;
const TIMEOUT_MS = 90_000;

export type AiContent =
  | { type: 'text'; text: string }
  | { type: 'image'; source: { type: 'base64'; media_type: 'image/webp'; data: string } };

export interface AiRequest {
  system: string;
  content: AiContent[];
}

/** Returns the model's JSON answer as text; throws AiError otherwise. */
export type AiProvider = (request: AiRequest) => Promise<string>;

/** `refused` and `invalid`: the model would not or could not make a recipe. The others: the service itself failed. */
export class AiError extends Error {
  constructor(readonly reason: 'refused' | 'invalid' | 'busy' | 'unavailable') {
    super(`ai provider: ${reason}`);
  }
}

interface Answer {
  stop_reason?: string;
  content?: { type: string; text?: string }[];
  usage?: { input_tokens?: number; output_tokens?: number };
}

export function anthropicProvider(opts: {
  apiKey: string;
  model: string;
  baseUrl: string;
  fetch?: typeof fetch;
}): AiProvider {
  const send = opts.fetch ?? fetch;
  return async ({ system, content }: AiRequest): Promise<string> => {
    let res: Response;
    try {
      res = await send(`${opts.baseUrl}/v1/messages`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': opts.apiKey, 'anthropic-version': API_VERSION },
        body: JSON.stringify({
          model: opts.model,
          max_tokens: MAX_TOKENS,
          system,
          messages: [{ role: 'user', content }],
          output_config: { format: { type: 'json_schema', schema: MODEL_RECIPE_JSON_SCHEMA } },
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      log.warn('ai request failed', errorFields(err));
      throw new AiError('unavailable');
    }
    if (!res.ok) {
      // The body can echo the request: only the status goes to the log.
      const status = res.status;
      await res.body?.cancel();
      if (status === 401 || status === 403)
        log.error('ai provider refused the key: the operator must check TANOOR_AI_API_KEY', { status });
      else log.warn('ai provider error', { status });
      throw new AiError(status === 429 || status === 529 || status >= 500 ? 'busy' : 'unavailable');
    }
    const body = (await res.json().catch(() => null)) as Answer | null;
    log.info('ai request done', {
      stop: body?.stop_reason,
      inputTokens: body?.usage?.input_tokens,
      outputTokens: body?.usage?.output_tokens,
    });
    // Only an end_turn answer is guaranteed to follow the schema.
    if (body?.stop_reason === 'refusal') throw new AiError('refused');
    if (body?.stop_reason !== 'end_turn') throw new AiError('invalid');
    const answer = body.content?.find((b) => b.type === 'text')?.text;
    if (!answer) throw new AiError('invalid');
    return answer;
  };
}
