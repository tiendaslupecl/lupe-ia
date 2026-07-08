/**
 * Tipos de las respuestas de la Shopify Admin GraphQL API,
 * acotados a los campos que consultamos. Solo infrastructure/
 * conoce estas formas; el resto del sistema usa las entidades
 * de domain/product.ts.
 */

import type { ProductStatus } from '../domain/product.js';

export interface ShopifyImage {
  url: string;
  altText: string | null;
}

export interface ShopifySelectedOption {
  name: string;
  value: string;
}

export interface ShopifyVariantNode {
  id: string;
  title: string;
  sku: string | null;
  /** Scalar Money de la Admin API: string decimal, ej "19990.00". */
  price: string;
  compareAtPrice: string | null;
  availableForSale: boolean;
  inventoryQuantity: number | null;
  selectedOptions: ShopifySelectedOption[];
  image: ShopifyImage | null;
  product: { id: string; title: string };
}

export interface ShopifyProductNode {
  id: string;
  title: string;
  description: string;
  handle: string;
  status: ProductStatus;
  vendor: string;
  productType: string;
  tags: string[];
  onlineStoreUrl: string | null;
  images: { nodes: ShopifyImage[] };
  collections: { nodes: { title: string }[] };
  variants: { nodes: ShopifyVariantNode[] };
}

// --- Formas de respuesta por query ---

export interface ShopCurrencyData {
  shop: { currencyCode: string };
}

export interface SearchProductsData {
  products: { nodes: ShopifyProductNode[] };
}

export interface GetProductData {
  product: ShopifyProductNode | null;
}

export interface GetProductVariantsData {
  product: { variants: { nodes: ShopifyVariantNode[] } } | null;
}

export interface SearchVariantsData {
  productVariants: { nodes: ShopifyVariantNode[] };
}

export interface GetVariantStockData {
  productVariant: {
    id: string;
    availableForSale: boolean;
    inventoryQuantity: number | null;
  } | null;
}

export interface GetVariantPriceData {
  productVariant: { id: string; price: string } | null;
}
