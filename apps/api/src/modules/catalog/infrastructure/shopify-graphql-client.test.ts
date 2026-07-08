import { describe, expect, it, vi } from 'vitest';
import type { Logger } from '../../../shared/logging/logger.js';
import {
  CatalogIntegrationError,
  CatalogUnavailableError,
} from '../domain/catalog-errors.js';
import { ShopifyGraphqlClient } from './shopify-graphql-client.js';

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

function makeClient(
  fetchFn: typeof fetch,
  overrides: Partial<{ timeoutMs: number; maxRetries: number }> = {},
): ShopifyGraphqlClient {
  return new ShopifyGraphqlClient({
    storeDomain: 'test.myshopify.com',
    accessToken: 'shpat_test',
    apiVersion: '2025-10',
    timeoutMs: overrides.timeoutMs ?? 500,
    maxRetries: overrides.maxRetries ?? 2,
    retryBaseDelayMs: 1,
    logger: noopLogger,
    fetchFn,
  });
}

describe('ShopifyGraphqlClient', () => {
  it('envía la query con el token y devuelve data', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({ data: { ok: true } }));
    const client = makeClient(fetchFn as unknown as typeof fetch);

    const data = await client.request<{ ok: boolean }>('query { ok }', { a: 1 });

    expect(data).toEqual({ ok: true });
    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://test.myshopify.com/admin/api/2025-10/graphql.json');
    expect((init.headers as Record<string, string>)['X-Shopify-Access-Token']).toBe('shpat_test');
    expect(JSON.parse(init.body as string)).toEqual({ query: 'query { ok }', variables: { a: 1 } });
  });

  it('reintenta ante 429 y 5xx hasta obtener respuesta', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({}, 429))
      .mockResolvedValueOnce(jsonResponse({}, 503))
      .mockResolvedValueOnce(jsonResponse({ data: { ok: true } }));
    const client = makeClient(fetchFn as unknown as typeof fetch);

    await expect(client.request('query')).resolves.toEqual({ ok: true });
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it('lanza CatalogUnavailableError al agotar los reintentos', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({}, 500));
    const client = makeClient(fetchFn as unknown as typeof fetch, { maxRetries: 2 });

    await expect(client.request('query')).rejects.toBeInstanceOf(CatalogUnavailableError);
    expect(fetchFn).toHaveBeenCalledTimes(3); // 1 intento + 2 reintentos
  });

  it('reintenta cuando GraphQL responde THROTTLED', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ errors: [{ message: 'Throttled', extensions: { code: 'THROTTLED' } }] }),
      )
      .mockResolvedValueOnce(jsonResponse({ data: { ok: true } }));
    const client = makeClient(fetchFn as unknown as typeof fetch);

    await expect(client.request('query')).resolves.toEqual({ ok: true });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('NO reintenta ante errores GraphQL no recuperables', async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValue(jsonResponse({ errors: [{ message: "Field 'foo' doesn't exist" }] }));
    const client = makeClient(fetchFn as unknown as typeof fetch);

    await expect(client.request('query')).rejects.toBeInstanceOf(CatalogIntegrationError);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('NO reintenta ante HTTP 401 (credenciales inválidas)', async () => {
    const fetchFn = vi.fn().mockResolvedValue(jsonResponse({}, 401));
    const client = makeClient(fetchFn as unknown as typeof fetch);

    await expect(client.request('query')).rejects.toBeInstanceOf(CatalogIntegrationError);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('aborta por timeout y lo trata como transitorio', async () => {
    // fetch falso que nunca responde: solo rechaza cuando se aborta la señal.
    const fetchFn = ((_url: unknown, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      })) as unknown as typeof fetch;
    const client = makeClient(fetchFn, { timeoutMs: 10, maxRetries: 0 });

    await expect(client.request('query')).rejects.toBeInstanceOf(CatalogUnavailableError);
  });

  it('trata los fallos de red como transitorios y reintenta', async () => {
    const fetchFn = vi
      .fn()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(jsonResponse({ data: { ok: true } }));
    const client = makeClient(fetchFn as unknown as typeof fetch);

    await expect(client.request('query')).resolves.toEqual({ ok: true });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });
});
