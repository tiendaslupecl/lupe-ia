/**
 * Queries GraphQL contra la Shopify Admin API.
 * Los límites de variantes/imágenes/colecciones son fijos y generosos
 * para una tienda retail; si el catálogo los supera, paginar aquí.
 */

const VARIANT_FIELDS = /* GraphQL */ `
  id
  title
  sku
  price
  compareAtPrice
  availableForSale
  inventoryQuantity
  selectedOptions {
    name
    value
  }
  image {
    url
    altText
  }
  product {
    id
    title
  }
`;

const PRODUCT_FIELDS = /* GraphQL */ `
  id
  title
  description
  handle
  status
  vendor
  productType
  tags
  onlineStoreUrl
  images(first: 10) {
    nodes {
      url
      altText
    }
  }
  collections(first: 10) {
    nodes {
      title
    }
  }
  variants(first: 50) {
    nodes {
      ${VARIANT_FIELDS}
    }
  }
`;

export const SHOP_CURRENCY_QUERY = /* GraphQL */ `
  query ShopCurrency {
    shop {
      currencyCode
    }
  }
`;

export const SEARCH_PRODUCTS_QUERY = /* GraphQL */ `
  query SearchProducts($query: String!, $first: Int!) {
    products(first: $first, query: $query) {
      nodes {
        ${PRODUCT_FIELDS}
      }
    }
  }
`;

export const GET_PRODUCT_QUERY = /* GraphQL */ `
  query GetProduct($id: ID!) {
    product(id: $id) {
      ${PRODUCT_FIELDS}
    }
  }
`;

export const GET_PRODUCT_VARIANTS_QUERY = /* GraphQL */ `
  query GetProductVariants($id: ID!) {
    product(id: $id) {
      variants(first: 100) {
        nodes {
          ${VARIANT_FIELDS}
        }
      }
    }
  }
`;

export const SEARCH_VARIANTS_QUERY = /* GraphQL */ `
  query SearchVariants($query: String!, $first: Int!) {
    productVariants(first: $first, query: $query) {
      nodes {
        ${VARIANT_FIELDS}
      }
    }
  }
`;

export const GET_VARIANT_STOCK_QUERY = /* GraphQL */ `
  query GetVariantStock($id: ID!) {
    productVariant(id: $id) {
      id
      availableForSale
      inventoryQuantity
    }
  }
`;

export const GET_VARIANT_PRICE_QUERY = /* GraphQL */ `
  query GetVariantPrice($id: ID!) {
    productVariant(id: $id) {
      id
      price
    }
  }
`;
