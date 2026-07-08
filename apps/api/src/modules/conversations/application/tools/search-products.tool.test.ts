import { describe, expect, it, vi } from 'vitest';
import type { CatalogService } from '../../../catalog/domain/catalog-service.js';
import type { Product } from '../../../catalog/domain/product.js';
import { SearchProductsTool } from './search-products.tool.js';

const PRODUCT: Product = {
  id: 'gid://shopify/Product/1',
  title: 'Hilo Poliéster Negro 5000 yardas',
  description: 'Hilo para máquina',
  handle: 'hilo-negro-5000',
  status: 'ACTIVE',
  vendor: 'Tiendas Lupe',
  productType: 'Hilos',
  tags: ['negro'],
  onlineStoreUrl: 'https://tiendaslupe.cl/products/hilo-negro-5000',
  images: [],
  collections: ['Hilos'],
  variants: [
    {
      id: 'gid://shopify/ProductVariant/11',
      productId: 'gid://shopify/Product/1',
      productTitle: 'Hilo Poliéster Negro 5000 yardas',
      title: 'Unidad',
      sku: 'HIL-NEG-5000',
      price: { amount: '2990', currencyCode: 'CLP' },
      compareAtPrice: null,
      availableForSale: true,
      inventoryQuantity: 42,
      selectedOptions: [],
      image: null,
    },
  ],
};

function makeCatalog(): CatalogService {
  return {
    searchProducts: vi.fn().mockResolvedValue([PRODUCT]),
    searchBySku: vi.fn(),
    searchByColor: vi.fn(),
    getProduct: vi.fn(),
    getVariants: vi.fn(),
    getStock: vi.fn(),
    getPrice: vi.fn(),
  };
}

describe('SearchProductsTool', () => {
  it('consulta el CatalogService y devuelve JSON compacto para el modelo', async () => {
    const catalog = makeCatalog();
    const tool = new SearchProductsTool(catalog);

    const raw = await tool.execute({ query: 'hilo negro 5000 yardas' });
    const parsed = JSON.parse(raw);

    expect(catalog.searchProducts).toHaveBeenCalledWith('hilo negro 5000 yardas', 5);
    expect(parsed.found).toBe(1);
    expect(parsed.products[0].title).toBe('Hilo Poliéster Negro 5000 yardas');
    expect(parsed.products[0].variants[0]).toEqual({
      id: 'gid://shopify/ProductVariant/11',
      title: 'Unidad',
      sku: 'HIL-NEG-5000',
      price: '2990 CLP',
      available: true,
      stock: 42,
    });
  });

  it('respeta y acota el limit', async () => {
    const catalog = makeCatalog();
    const tool = new SearchProductsTool(catalog);

    await tool.execute({ query: 'hilo', limit: 99 });

    expect(catalog.searchProducts).toHaveBeenCalledWith('hilo', 10);
  });

  it('devuelve un error legible si falta query', async () => {
    const tool = new SearchProductsTool(makeCatalog());

    const parsed = JSON.parse(await tool.execute({}));

    expect(parsed.error).toContain('query');
  });
});
