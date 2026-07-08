/**
 * Entidades del dominio de catálogo.
 * Modelan el catálogo tal como lo entiende el negocio, sin ningún
 * detalle de Shopify: los IDs son strings opacos y el mapeo desde
 * la Admin API vive en infrastructure/.
 */

/**
 * Monto monetario. `amount` es un string decimal (ej: "19990") para
 * evitar errores de coma flotante; el formateo para humanos ocurre
 * en el borde (panel/mensajes), nunca aquí.
 */
export interface Money {
  amount: string;
  currencyCode: string;
}

export type ProductStatus = 'ACTIVE' | 'ARCHIVED' | 'DRAFT';

export interface ProductImage {
  url: string;
  altText: string | null;
}

export interface SelectedOption {
  name: string;
  value: string;
}

export interface ProductVariant {
  id: string;
  productId: string;
  /** Título del producto padre — útil para responder sin otra consulta. */
  productTitle: string;
  title: string;
  sku: string | null;
  price: Money;
  compareAtPrice: Money | null;
  availableForSale: boolean;
  inventoryQuantity: number;
  selectedOptions: SelectedOption[];
  image: ProductImage | null;
}

export interface Product {
  id: string;
  title: string;
  description: string;
  handle: string;
  status: ProductStatus;
  vendor: string;
  productType: string;
  tags: string[];
  onlineStoreUrl: string | null;
  images: ProductImage[];
  /** Títulos de las colecciones a las que pertenece. */
  collections: string[];
  variants: ProductVariant[];
}

/**
 * Nivel de stock de una variante. SIEMPRE es una lectura en vivo
 * desde Shopify — nunca se persiste localmente (ver ADR-0008).
 */
export interface StockLevel {
  variantId: string;
  available: number;
  availableForSale: boolean;
}
