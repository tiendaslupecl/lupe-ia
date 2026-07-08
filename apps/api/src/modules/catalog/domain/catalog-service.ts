import type { Money, Product, ProductVariant, StockLevel } from './product.js';

/**
 * Puerto del catálogo: la ÚNICA forma en que el resto del sistema
 * accede a datos de productos. Ningún módulo fuera de catalog puede
 * hablar con Shopify directamente (ADR-0008).
 *
 * Los IDs aceptan tanto el ID numérico de Shopify ("123") como el
 * GID completo ("gid://shopify/Product/123").
 */
export interface CatalogService {
  /** Búsqueda de texto libre sobre el catálogo (título, tags, tipo, etc.). */
  searchProducts(query: string, limit?: number): Promise<Product[]>;

  /** Busca variantes por SKU exacto. Devuelve [] si no hay coincidencias. */
  searchBySku(sku: string): Promise<ProductVariant[]>;

  /**
   * Busca productos disponibles en un color. Coincide contra el valor
   * de las opciones de variante (ej: Color=Rojo), los tags y el título.
   */
  searchByColor(color: string, limit?: number): Promise<Product[]>;

  /** @throws ProductNotFoundError si el producto no existe. */
  getProduct(productId: string): Promise<Product>;

  /** @throws ProductNotFoundError si el producto no existe. */
  getVariants(productId: string): Promise<ProductVariant[]>;

  /**
   * Stock EN VIVO de una variante, consultado a Shopify en el momento.
   * @throws VariantNotFoundError si la variante no existe.
   */
  getStock(variantId: string): Promise<StockLevel>;

  /** @throws VariantNotFoundError si la variante no existe. */
  getPrice(variantId: string): Promise<Money>;
}
