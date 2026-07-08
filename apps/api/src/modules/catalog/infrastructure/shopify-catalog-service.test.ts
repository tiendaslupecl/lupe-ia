import { describe, expect, it } from 'vitest';
import type { Logger } from '../../../shared/logging/logger.js';
import { ProductNotFoundError, VariantNotFoundError } from '../domain/catalog-errors.js';
import type { GraphqlRequester } from './shopify-graphql-client.js';
import { ShopifyCatalogService } from './shopify-catalog-service.js';
import type { ShopifyProductNode, ShopifyVariantNode } from './shopify-types.js';

const noopLogger: Logger = {
  debug() {},
  info() {},
  warn() {},
  error() {},
  child() {
    return this;
  },
};

const VARIANT_NODE: ShopifyVariantNode = {
  id: 'gid://shopify/ProductVariant/111',
  title: 'M / Rojo',
  sku: 'POL-ROJ-M',
  price: '19990',
  compareAtPrice: '24990',
  availableForSale: true,
  inventoryQuantity: 5,
  selectedOptions: [
    { name: 'Talla', value: 'M' },
    { name: 'Color', value: 'Rojo' },
  ],
  image: null,
  product: { id: 'gid://shopify/Product/1', title: 'Polera Básica' },
};

const PRODUCT_NODE: ShopifyProductNode = {
  id: 'gid://shopify/Product/1',
  title: 'Polera Básica',
  description: 'Polera de algodón peinado',
  handle: 'polera-basica',
  status: 'ACTIVE',
  vendor: 'Tiendas Lupe',
  productType: 'Poleras',
  tags: ['rojo', 'algodon'],
  onlineStoreUrl: 'https://tiendaslupe.cl/products/polera-basica',
  images: { nodes: [{ url: 'https://cdn.shopify.com/1.jpg', altText: null }] },
  collections: { nodes: [{ title: 'Verano' }] },
  variants: { nodes: [VARIANT_NODE] },
};

/** Cliente falso: responde la moneda automáticamente y delega el resto al handler del test. */
class FakeGraphqlClient implements GraphqlRequester {
  calls: Array<{ query: string; variables?: Record<string, unknown> }> = [];

  constructor(
    private readonly respond: (query: string, variables?: Record<string, unknown>) => unknown,
  ) {}

  async request<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
    this.calls.push({ query, ...(variables !== undefined && { variables }) });
    if (query.includes('currencyCode')) {
      return { shop: { currencyCode: 'CLP' } } as T;
    }
    return this.respond(query, variables) as T;
  }
}

describe('ShopifyCatalogService', () => {
  it('searchProducts mapea los nodos de Shopify al dominio', async () => {
    const client = new FakeGraphqlClient(() => ({ products: { nodes: [PRODUCT_NODE] } }));
    const service = new ShopifyCatalogService(client, noopLogger);

    const products = await service.searchProducts('polera');

    expect(products).toHaveLength(1);
    const product = products[0]!;
    expect(product.title).toBe('Polera Básica');
    expect(product.collections).toEqual(['Verano']);
    expect(product.variants[0]!.price).toEqual({ amount: '19990', currencyCode: 'CLP' });
    expect(product.variants[0]!.compareAtPrice).toEqual({ amount: '24990', currencyCode: 'CLP' });
    expect(product.variants[0]!.productTitle).toBe('Polera Básica');
  });

  it('searchProducts con query vacía devuelve [] sin llamar a Shopify', async () => {
    const client = new FakeGraphqlClient(() => ({ products: { nodes: [] } }));
    const service = new ShopifyCatalogService(client, noopLogger);

    await expect(service.searchProducts('   ')).resolves.toEqual([]);
    expect(client.calls).toHaveLength(0);
  });

  it('searchBySku construye la query sku:"..." con escape', async () => {
    const client = new FakeGraphqlClient(() => ({ productVariants: { nodes: [VARIANT_NODE] } }));
    const service = new ShopifyCatalogService(client, noopLogger);

    const variants = await service.searchBySku('POL-ROJ-M');

    expect(variants[0]!.sku).toBe('POL-ROJ-M');
    const searchCall = client.calls.find((c) => c.query.includes('productVariants'));
    expect(searchCall?.variables?.['query']).toBe('sku:"POL-ROJ-M"');
  });

  it('searchByColor filtra por valor de opción de variante', async () => {
    const productAzul: ShopifyProductNode = {
      ...PRODUCT_NODE,
      id: 'gid://shopify/Product/2',
      title: 'Chaqueta Urbana',
      tags: [],
      variants: {
        nodes: [
          {
            ...VARIANT_NODE,
            id: 'gid://shopify/ProductVariant/222',
            selectedOptions: [{ name: 'Color', value: 'Azul' }],
            product: { id: 'gid://shopify/Product/2', title: 'Chaqueta Urbana' },
          },
        ],
      },
    };
    const client = new FakeGraphqlClient(() => ({
      products: { nodes: [PRODUCT_NODE, productAzul] },
    }));
    const service = new ShopifyCatalogService(client, noopLogger);

    const products = await service.searchByColor('Rojo');

    expect(products).toHaveLength(1);
    expect(products[0]!.id).toBe('gid://shopify/Product/1');
  });

  it('getProduct normaliza el ID numérico a GID', async () => {
    const client = new FakeGraphqlClient(() => ({ product: PRODUCT_NODE }));
    const service = new ShopifyCatalogService(client, noopLogger);

    await service.getProduct('1');

    const call = client.calls.find((c) => c.query.includes('query GetProduct'));
    expect(call?.variables?.['id']).toBe('gid://shopify/Product/1');
  });

  it('getProduct lanza ProductNotFoundError si Shopify devuelve null', async () => {
    const client = new FakeGraphqlClient(() => ({ product: null }));
    const service = new ShopifyCatalogService(client, noopLogger);

    await expect(service.getProduct('999')).rejects.toBeInstanceOf(ProductNotFoundError);
  });

  it('getVariants devuelve las variantes mapeadas', async () => {
    const client = new FakeGraphqlClient(() => ({
      product: { variants: { nodes: [VARIANT_NODE] } },
    }));
    const service = new ShopifyCatalogService(client, noopLogger);

    const variants = await service.getVariants('1');

    expect(variants).toHaveLength(1);
    expect(variants[0]!.selectedOptions).toEqual([
      { name: 'Talla', value: 'M' },
      { name: 'Color', value: 'Rojo' },
    ]);
  });

  it('getStock devuelve el stock en vivo de la variante', async () => {
    const client = new FakeGraphqlClient(() => ({
      productVariant: {
        id: 'gid://shopify/ProductVariant/111',
        availableForSale: true,
        inventoryQuantity: 5,
      },
    }));
    const service = new ShopifyCatalogService(client, noopLogger);

    await expect(service.getStock('111')).resolves.toEqual({
      variantId: 'gid://shopify/ProductVariant/111',
      available: 5,
      availableForSale: true,
    });
  });

  it('getStock lanza VariantNotFoundError si la variante no existe', async () => {
    const client = new FakeGraphqlClient(() => ({ productVariant: null }));
    const service = new ShopifyCatalogService(client, noopLogger);

    await expect(service.getStock('999')).rejects.toBeInstanceOf(VariantNotFoundError);
  });

  it('getPrice devuelve Money con la moneda de la tienda', async () => {
    const client = new FakeGraphqlClient(() => ({
      productVariant: { id: 'gid://shopify/ProductVariant/111', price: '19990' },
    }));
    const service = new ShopifyCatalogService(client, noopLogger);

    await expect(service.getPrice('111')).resolves.toEqual({
      amount: '19990',
      currencyCode: 'CLP',
    });
  });

  it('cachea la moneda de la tienda entre llamadas', async () => {
    const client = new FakeGraphqlClient(() => ({
      productVariant: { id: 'gid://shopify/ProductVariant/111', price: '19990' },
    }));
    const service = new ShopifyCatalogService(client, noopLogger);

    await service.getPrice('111');
    await service.getPrice('111');

    const currencyCalls = client.calls.filter((c) => c.query.includes('currencyCode'));
    expect(currencyCalls).toHaveLength(1);
  });
});
