import Fastify from 'fastify';
import { afterAll, describe, expect, it } from 'vitest';
import type { CatalogService } from '../domain/catalog-service.js';
import type { Money, Product, ProductVariant, StockLevel } from '../domain/product.js';
import {
  CatalogUnavailableError,
  ProductNotFoundError,
} from '../domain/catalog-errors.js';
import { catalogRoutes } from './catalog.routes.js';

const VARIANT: ProductVariant = {
  id: 'gid://shopify/ProductVariant/111',
  productId: 'gid://shopify/Product/1',
  productTitle: 'Polera Básica',
  title: 'M / Rojo',
  sku: 'POL-ROJ-M',
  price: { amount: '19990', currencyCode: 'CLP' },
  compareAtPrice: null,
  availableForSale: true,
  inventoryQuantity: 5,
  selectedOptions: [{ name: 'Color', value: 'Rojo' }],
  image: null,
};

const PRODUCT: Product = {
  id: 'gid://shopify/Product/1',
  title: 'Polera Básica',
  description: 'Polera de algodón',
  handle: 'polera-basica',
  status: 'ACTIVE',
  vendor: 'Tiendas Lupe',
  productType: 'Poleras',
  tags: ['rojo'],
  onlineStoreUrl: null,
  images: [],
  collections: ['Verano'],
  variants: [VARIANT],
};

class FakeCatalogService implements CatalogService {
  async searchProducts(query: string): Promise<Product[]> {
    if (query === 'shopify-caido') {
      throw new CatalogUnavailableError('Shopify no respondió tras 3 intento(s)');
    }
    return [PRODUCT];
  }
  async searchBySku(): Promise<ProductVariant[]> {
    return [VARIANT];
  }
  async searchByColor(): Promise<Product[]> {
    return [PRODUCT];
  }
  async getProduct(productId: string): Promise<Product> {
    if (productId === '404') {
      throw new ProductNotFoundError(`Producto ${productId} no encontrado`);
    }
    return PRODUCT;
  }
  async getVariants(): Promise<ProductVariant[]> {
    return [VARIANT];
  }
  async getStock(): Promise<StockLevel> {
    return { variantId: VARIANT.id, available: 5, availableForSale: true };
  }
  async getPrice(): Promise<Money> {
    return { amount: '19990', currencyCode: 'CLP' };
  }
}

const app = Fastify({ logger: false });
await app.register(catalogRoutes, { prefix: '/catalog', catalogService: new FakeCatalogService() });

afterAll(async () => {
  await app.close();
});

describe('rutas del módulo catalog', () => {
  it('GET /catalog/products?search= devuelve productos', async () => {
    const res = await app.inject({ method: 'GET', url: '/catalog/products?search=polera' });

    expect(res.statusCode).toBe(200);
    expect(res.json().products[0].title).toBe('Polera Básica');
  });

  it('GET /catalog/products sin search responde 400', async () => {
    const res = await app.inject({ method: 'GET', url: '/catalog/products' });

    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('GET /catalog/products responde 503 si Shopify no está disponible', async () => {
    const res = await app.inject({ method: 'GET', url: '/catalog/products?search=shopify-caido' });

    expect(res.statusCode).toBe(503);
    expect(res.json().error.code).toBe('CATALOG_UNAVAILABLE');
  });

  it('GET /catalog/products/:id responde 404 si no existe', async () => {
    const res = await app.inject({ method: 'GET', url: '/catalog/products/404' });

    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
  });

  it('GET /catalog/products/:id devuelve el producto', async () => {
    const res = await app.inject({ method: 'GET', url: '/catalog/products/1' });

    expect(res.statusCode).toBe(200);
    expect(res.json().product.handle).toBe('polera-basica');
  });

  it('GET /catalog/products/by-color/:color devuelve productos', async () => {
    const res = await app.inject({ method: 'GET', url: '/catalog/products/by-color/rojo' });

    expect(res.statusCode).toBe(200);
    expect(res.json().products).toHaveLength(1);
  });

  it('GET /catalog/products/:id/variants devuelve las variantes', async () => {
    const res = await app.inject({ method: 'GET', url: '/catalog/products/1/variants' });

    expect(res.statusCode).toBe(200);
    expect(res.json().variants[0].sku).toBe('POL-ROJ-M');
  });

  it('GET /catalog/variants/by-sku/:sku devuelve variantes', async () => {
    const res = await app.inject({ method: 'GET', url: '/catalog/variants/by-sku/POL-ROJ-M' });

    expect(res.statusCode).toBe(200);
    expect(res.json().variants[0].productTitle).toBe('Polera Básica');
  });

  it('GET /catalog/variants/:id/stock devuelve el stock', async () => {
    const res = await app.inject({ method: 'GET', url: '/catalog/variants/111/stock' });

    expect(res.statusCode).toBe(200);
    expect(res.json().stock).toEqual({
      variantId: VARIANT.id,
      available: 5,
      availableForSale: true,
    });
  });

  it('GET /catalog/variants/:id/price devuelve el precio', async () => {
    const res = await app.inject({ method: 'GET', url: '/catalog/variants/111/price' });

    expect(res.statusCode).toBe(200);
    expect(res.json().price).toEqual({ amount: '19990', currencyCode: 'CLP' });
  });
});
