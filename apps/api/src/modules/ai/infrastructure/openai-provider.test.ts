import { describe, expect, it, vi } from 'vitest';
import type { Logger } from '../../../shared/logging/logger.js';
import { AIIntegrationError, AIUnavailableError } from '../domain/ai-errors.js';
import { OpenAIProvider } from './openai-provider.js';

const noopLogger: Logger = {
  debug() {},
  info() {},
  warn() {},
  error() {},
  child() {
    return this;
  },
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeProvider(fetchFn: typeof fetch, maxRetries = 2): OpenAIProvider {
  return new OpenAIProvider({
    apiKey: 'sk-test',
    model: 'gpt-4.1-mini',
    timeoutMs: 500,
    maxRetries,
    retryBaseDelayMs: 1,
    logger: noopLogger,
    fetchFn,
  });
}

describe('OpenAIProvider (Responses API)', () => {
  it('mapea mensajes y herramientas al formato Responses y devuelve el texto', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      jsonResponse({
        output: [
          { type: 'message', content: [{ type: 'output_text', text: 'Hola, soy Lupe 😊' }] },
        ],
      }),
    );
    const provider = makeProvider(fetchFn as unknown as typeof fetch);

    const result = await provider.generate({
      system: 'Eres Lupe',
      messages: [
        { role: 'user', content: 'hola' },
        { role: 'tool_call', id: 'c1', name: 'search_products', arguments: '{"query":"x"}' },
        { role: 'tool_result', callId: 'c1', content: '{"found":0}' },
      ],
      tools: [{ name: 'search_products', description: 'busca', parameters: { type: 'object' } }],
    });

    expect(result).toEqual({ text: 'Hola, soy Lupe 😊', toolCalls: [] });

    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.openai.com/v1/responses');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-test');
    const body = JSON.parse(init.body as string);
    expect(body.instructions).toBe('Eres Lupe');
    expect(body.store).toBe(false);
    expect(body.input).toEqual([
      { role: 'user', content: 'hola' },
      { type: 'function_call', call_id: 'c1', name: 'search_products', arguments: '{"query":"x"}' },
      { type: 'function_call_output', call_id: 'c1', output: '{"found":0}' },
    ]);
    expect(body.tools).toEqual([
      { type: 'function', name: 'search_products', description: 'busca', parameters: { type: 'object' } },
    ]);
  });

  it('devuelve las tool calls que pide el modelo', async () => {
    const fetchFn = vi.fn().mockResolvedValue(
      jsonResponse({
        output: [
          { type: 'function_call', call_id: 'call_1', name: 'search_products', arguments: '{"query":"hilo"}' },
        ],
      }),
    );
    const provider = makeProvider(fetchFn as unknown as typeof fetch);

    const result = await provider.generate({ system: 's', messages: [] });

    expect(result.text).toBeNull();
    expect(result.toolCalls).toEqual([
      { id: 'call_1', name: 'search_products', arguments: '{"query":"hilo"}' },
    ]);
  });

  it('reintenta ante 429/5xx y luego resuelve', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, 429))
      .mockResolvedValueOnce(jsonResponse({}, 500))
      .mockResolvedValueOnce(
        jsonResponse({ output: [{ type: 'message', content: [{ type: 'output_text', text: 'ok' }] }] }),
      );
    const provider = makeProvider(fetchFn as unknown as typeof fetch);

    await expect(provider.generate({ system: 's', messages: [] })).resolves.toEqual({
      text: 'ok',
      toolCalls: [],
    });
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it('lanza AIUnavailableError al agotar reintentos', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({}, 500));
    const provider = makeProvider(fetchFn as unknown as typeof fetch, 1);

    await expect(provider.generate({ system: 's', messages: [] })).rejects.toBeInstanceOf(
      AIUnavailableError,
    );
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('NO reintenta ante HTTP 401 (API key inválida)', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({ error: { message: 'bad key' } }, 401));
    const provider = makeProvider(fetchFn as unknown as typeof fetch);

    await expect(provider.generate({ system: 's', messages: [] })).rejects.toBeInstanceOf(
      AIIntegrationError,
    );
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});
