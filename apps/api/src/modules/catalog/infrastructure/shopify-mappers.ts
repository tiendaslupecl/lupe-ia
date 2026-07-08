import type { Product, ProductVariant } from '../domain/product.js';
import type { ShopifyProductNode, ShopifyVariantNode } from './shopify-types.js';

/**
 * Mapeo puro Shopify → dominio. La moneda viene por parámetro porque
 * la Admin API entrega `price` como string decimal sin currency
 * (la moneda es la de la tienda, consultada una sola vez).
 */

export function mapVariant(node: ShopifyVariantNode, currencyCode: string): ProductVariant {
  return {
    id: node.id,
    productId: node.product.id,
    productTitle: node.product.title,
    title: node.title,
    sku: node.sku,
    price: { amount: node.price, currencyCode },
    compareAtPrice: node.compareAtPrice
      ? { amount: node.compareAtPrice, currencyCode }
      : null,
    availableForSale: node.availableForSale,
    inventoryQuantity: node.inventoryQuantity ?? 0,
    selectedOptions: node.selectedOptions,
    image: node.image,
  };
}

export function mapProduct(node: ShopifyProductNode, currencyCode: string): Product {
  return {
    id: node.id,
    title: node.title,
    description: node.description,
    handle: node.handle,
    status: node.status,
    vendor: node.vendor,
    productType: node.productType,
    tags: node.tags,
    onlineStoreUrl: node.onlineStoreUrl,
    images: node.images.nodes.map((image) => ({ url: image.url, altText: image.altText })),
    collections: node.collections.nodes.map((collection) => collection.title),
    variants: node.variants.nodes.map((variant) => mapVariant(variant, currencyCode)),
  };
}
