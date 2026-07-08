import type { Logger } from '../../../shared/logging/logger.js';
import { CatalogIntegrationError, CatalogUnavailableError } from '../domain/catalog-errors.js';

/**
 * Contrato mínimo que ShopifyCatalogService necesita del transporte.
 * Permite inyectar un cliente falso en los tests unitarios.
 */
export interface GraphqlRequester {
  request<TData>(query: string, variables?: Record<string, unknown>): Promise<TData>;
}

export interface ShopifyGraphqlClientOptions {
  /** Dominio *.myshopify.com de la tienda. */
  storeDomain: string;
  /** Token de Admin API (shpat_...). */
  accessToken: string;
  /** Versión de la Admin API, ej "2025-10". */
  apiVersion: string;
  /** Timeout por intento, en ms. */
  timeoutMs: number;
  /** Reintentos adicionales al primer intento (0 = sin reintentos). */
  maxRetries: number;
  /** Base del backoff exponencial en ms (default 300; bajar en tests). */
  retryBaseDelayMs?: number;
  logger: Logger;
  /** Inyectable para tests; default: fetch global de Node. */
  fetchFn?: typeof fetch;
}

interface GraphqlErrorItem {
  message: string;
  extensions?: { code?: string };
}

interface GraphqlResponseBody<TData> {
  data?: TData;
  errors?: GraphqlErrorItem[];
}

/** Marca interna de "este intento falló pero se puede reintentar". No sale de este archivo. */
class RetryableShopifyError extends Error {}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Cliente HTTP hacia la Shopify Admin GraphQL API con:
 * - timeout por intento (AbortController)
 * - reintentos exponenciales con jitter ante fallos transitorios
 *   (red, timeout, HTTP 429/5xx, throttling de GraphQL)
 * - errores no recuperables (401/403, query inválida) SIN reintentos
 */
export class ShopifyGraphqlClient implements GraphqlRequester {
  private readonly endpoint: string;
  private readonly fetchFn: typeof fetch;
  private readonly retryBaseDelayMs: number;
  private readonly logger: Logger;

  constructor(private readonly options: ShopifyGraphqlClientOptions) {
    this.endpoint = `https://${options.storeDomain}/admin/api/${options.apiVersion}/graphql.json`;
    this.fetchFn = options.fetchFn ?? fetch;
    this.retryBaseDelayMs = options.retryBaseDelayMs ?? 300;
    this.logger = options.logger.child({ module: 'catalog', component: 'ShopifyGraphqlClient' });
  }

  async request<TData>(query: string, variables: Record<string, unknown> = {}): Promise<TData> {
    const attempts = this.options.maxRetries + 1;
    let lastError: unknown;

    for (let attempt = 1; attempt <= attempts; attempt++) {
      if (attempt > 1) {
        const delayMs = Math.round(this.retryBaseDelayMs * 2 ** (attempt - 2) * (1 + Math.random()));
        this.logger.warn(
          { attempt, of: attempts, delayMs, reason: messageOf(lastError) },
          'Reintentando petición a Shopify',
        );
        await sleep(delayMs);
      }

      try {
        return await this.attempt<TData>(query, variables);
      } catch (error) {
        if (!(error instanceof RetryableShopifyError)) {
          throw error;
        }
        lastError = error;
      }
    }

    this.logger.error(
      { attempts, reason: messageOf(lastError) },
      'Shopify no disponible: reintentos agotados',
    );
    throw new CatalogUnavailableError(
      `Shopify no respondió tras ${attempts} intento(s): ${messageOf(lastError)}`,
    );
  }

  private async attempt<TData>(
    query: string,
    variables: Record<string, unknown>,
  ): Promise<TData> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.options.timeoutMs);

    let response: Response;
    try {
      response = await this.fetchFn(this.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Shopify-Access-Token': this.options.accessToken,
        },
        body: JSON.stringify({ query, variables }),
        signal: controller.signal,
      });
    } catch (error) {
      if (isAbortError(error)) {
        throw new RetryableShopifyError(`timeout de ${this.options.timeoutMs}ms superado`);
      }
      throw new RetryableShopifyError(`fallo de red: ${messageOf(error)}`);
    } finally {
      clearTimeout(timer);
    }

    // 429 (rate limit) y 5xx son transitorios; el resto de los no-2xx
    // (401, 403, 404...) indican configuración rota: reintentar no ayuda.
    if (response.status === 429 || response.status >= 500) {
      throw new RetryableShopifyError(`Shopify respondió HTTP ${response.status}`);
    }
    if (!response.ok) {
      throw new CatalogIntegrationError(
        `Shopify respondió HTTP ${response.status} — revisar SHOPIFY_STORE_DOMAIN, token y permisos`,
      );
    }

    let body: GraphqlResponseBody<TData>;
    try {
      body = (await response.json()) as GraphqlResponseBody<TData>;
    } catch (error) {
      throw new RetryableShopifyError(`respuesta no es JSON válido: ${messageOf(error)}`);
    }

    if (body.errors && body.errors.length > 0) {
      const messages = body.errors.map((e) => e.message).join('; ');
      const throttled = body.errors.some((e) => e.extensions?.code === 'THROTTLED');
      if (throttled) {
        throw new RetryableShopifyError(`throttled por Shopify: ${messages}`);
      }
      throw new CatalogIntegrationError(`Error GraphQL de Shopify: ${messages}`);
    }

    if (body.data === undefined) {
      throw new CatalogIntegrationError('Respuesta de Shopify sin campo data');
    }

    return body.data;
  }
}
