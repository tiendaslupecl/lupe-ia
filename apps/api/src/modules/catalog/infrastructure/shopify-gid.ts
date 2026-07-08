/**
 * Helpers para los Global IDs de Shopify (gid://shopify/Tipo/123).
 * El dominio trabaja con IDs opacos; aquí se normalizan para la API.
 */

export type ShopifyResource = 'Product' | 'ProductVariant';

/** Acepta un ID numérico ("123") o un GID completo y devuelve el GID. */
export function toGid(resource: ShopifyResource, id: string): string {
  return id.startsWith('gid://') ? id : `gid://shopify/${resource}/${id}`;
}
