import type { Logger } from '../../../shared/logging/logger.js';
import type { CatalogService } from '../domain/catalog-service.js';
import type { Money, Product, ProductVariant, StockLevel } from '../domain/product.js';
import { ProductNotFoundError, VariantNotFoundError } from '../domain/catalog-errors.js';
import type { GraphqlRequester } from './shopify-graphql-client.js';
import { ShopifyGraphqlClient } from './shopify-graphql-client.js';
import { mapProduct, mapVariant } from './shopify-mappers.js';
import { toGid } from './shopify-gid.js';
import {
  GET_PRODUCT_QUERY,
  GET_PRODUCT_VARIANTS_QUERY,
  GET_VARIANT_PRICE_QUERY,
  GET_VARIANT_STOCK_QUERY,
  SEARCH_PRODUCTS_QUERY,
  SEARCH_VARIANTS_QUERY,
  SHOP_CURRENCY_QUERY,
} from './shopify-queries.js';
import type {
  GetProductData,
  GetProductVariantsData,
  GetVariantPriceData,
  GetVariantStockData,
  SearchProductsData,
  SearchVariantsData,
  ShopCurrencyData,
} from './shopify-types.js';

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 50;

function clampLimit(limit: number | undefined): number {
  if (limit === undefined || Number.isNaN(limit)) return DEFAULT_LIMIT;
  return Math.min(Math.max(Math.trunc(limit), 1), MAX_LIMIT);
}

/** Escapa comillas y backslashes para interpolar valores en la query de búsqueda de Shopify. */
function escapeQueryValue(value: string): string {
  return value.replace(/(["\\])/g, '\\$1');
}

/**
 * Implementación del CatalogService contra la Shopify Admin GraphQL API.
 * Toda lectura es EN VIVO: nunca se persiste stock ni precio localmente
 * (ADR-0008). La moneda de la tienda se consulta una vez y se cachea en
 * memoria (no cambia en la práctica).
 */
export class ShopifyCatalogService implements CatalogService {
  private readonly logger: Logger;
  private currencyPromise: Promise<string> | undefined;

  constructor(
    private readonly client: GraphqlRequester,
    logger: Logger,
  ) {
    this.logger = logger.child({ module: 'catalog', component: 'ShopifyCatalogService' });
  }

  private getCurrency(): Promise<string> {
    if (!this.currencyPromise) {
      this.currencyPromise = this.client
        .request<ShopCurrencyData>(SHOP_CURRENCY_QUERY)
        .then((data) => data.shop.currencyCode);
      // Si la consulta falla, invalidar el cache para reintentar después.
      this.currencyPromise.catch(() => {
        this.currencyPromise = undefined;
      });
    }
    return this.currencyPromise;
  }

  async searchProducts(query: string, limit?: number): Promise<Product[]> {
    const term = query.trim();
    if (!term) return [];

    const first = clampLimit(limit);
    const [currency, data] = await Promise.all([
      this.getCurrency(),
      this.client.request<SearchProductsData>(SEARCH_PRODUCTS_QUERY, { query: term, first }),
    ]);

    const products = data.products.nodes.map((node) => mapProduct(node, currency));
    this.logger.debug({ query: term, found: products.length }, 'Búsqueda de productos');
    return products;
  }

  async searchBySku(sku: string): Promise<ProductVariant[]> {
    const term = sku.trim();
    if (!term) return [];

    const [currency, data] = await Promise.all([
      this.getCurrency(),
      this.client.request<SearchVariantsData>(SEARCH_VARIANTS_QUERY, {
        query: `sku:"${escapeQueryValue(term)}"`,
        first: 10,
      }),
    ]);

    const variants = data.productVariants.nodes.map((node) => mapVariant(node, currency));
    this.logger.debug({ sku: term, found: variants.length }, 'Búsqueda por SKU');
    return variants;
  }

  async searchByColor(color: string, limit?: number): Promise<Product[]> {
    const term = color.trim();
    if (!term) return [];

    const wanted = clampLimit(limit);
    // Sobre-consulta con búsqueda full-text y filtra localmente por
    // valor de opción / tag / título, porque la Admin API no permite
    // filtrar productos por valor de opción de variante.
    const candidates = await this.searchProducts(term, Math.min(wanted * 3, MAX_LIMIT));
    const normalized = term.toLowerCase();

    const matches = candidates
      .filter(
        (product) =>
          product.tags.some((tag) => tag.toLowerCase() === normalized) ||
          product.title.toLowerCase().includes(normalized) ||
          product.variants.some((variant) =>
            variant.selectedOptions.some((option) => option.value.toLowerCase() === normalized),
          ),
      )
      .slice(0, wanted);

    this.logger.debug(
      { color: term, candidates: candidates.length, matches: matches.length },
      'Búsqueda por color',
    );
    return matches;
  }

  async getProduct(productId: string): Promise<Product> {
    const id = toGid('Product', productId.trim());
    const [currency, data] = await Promise.all([
      this.getCurrency(),
      this.client.request<GetProductData>(GET_PRODUCT_QUERY, { id }),
    ]);

    if (!data.product) {
      throw new ProductNotFoundError(`Producto ${productId} no encontrado`);
    }
    return mapProduct(data.product, currency);
  }

  async getVariants(productId: string): Promise<ProductVariant[]> {
    const id = toGid('Product', productId.trim());
    const [currency, data] = await Promise.all([
      this.getCurrency(),
      this.client.request<GetProductVariantsData>(GET_PRODUCT_VARIANTS_QUERY, { id }),
    ]);

    if (!data.product) {
      throw new ProductNotFoundError(`Producto ${productId} no encontrado`);
    }
    return data.product.variants.nodes.map((node) => mapVariant(node, currency));
  }

  async getStock(variantId: string): Promise<StockLevel> {
    const id = toGid('ProductVariant', variantId.trim());
    const data = await this.client.request<GetVariantStockData>(GET_VARIANT_STOCK_QUERY, { id });

    if (!data.productVariant) {
      throw new VariantNotFoundError(`Variante ${variantId} no encontrada`);
    }
    return {
      variantId: data.productVariant.id,
      available: data.productVariant.inventoryQuantity ?? 0,
      availableForSale: data.productVariant.availableForSale,
    };
  }

  async getPrice(variantId: string): Promise<Money> {
    const id = toGid('ProductVariant', variantId.trim());
    const [currency, data] = await Promise.all([
      this.getCurrency(),
      this.client.request<GetVariantPriceData>(GET_VARIANT_PRICE_QUERY, { id }),
    ]);

    if (!data.productVariant) {
      throw new VariantNotFoundError(`Variante ${variantId} no encontrada`);
    }
    return { amount: data.productVariant.price, currencyCode: currency };
  }
}

export interface CreateShopifyCatalogServiceOptions {
  storeDomain: string;
  accessToken: string;
  apiVersion: string;
  timeoutMs: number;
  maxRetries: number;
  logger: Logger;
}

/** Composición del servicio real (cliente HTTP + servicio). Usada en app.ts. */
export function createShopifyCatalogService(
  options: CreateShopifyCatalogServiceOptions,
): CatalogService {
  const client = new ShopifyGraphqlClient({
    storeDomain: options.storeDomain,
    accessToken: options.accessToken,
    apiVersion: options.apiVersion,
    timeoutMs: options.timeoutMs,
    maxRetries: options.maxRetries,
    logger: options.logger,
  });
  return new ShopifyCatalogService(client, options.logger);
}
