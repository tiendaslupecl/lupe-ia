# Módulo Catalog

Catálogo de productos de Tiendas Lupe, leído **en vivo** desde la Shopify Admin
GraphQL API. Es la **única puerta a Shopify** de todo el sistema (ver
[ADR-0008](../../../../../docs/decisions/0008-catalog-unica-puerta-a-shopify.md)):
ningún otro módulo puede hablar con Shopify directamente — consumen el puerto
`CatalogService` (o sus casos de uso).

## Reglas del módulo

1. **Stock y precio nunca se persisten localmente.** Cada consulta va a Shopify;
   el vendedor jamás promete stock desactualizado.
2. **Solo lectura.** Este módulo no escribe en Shopify.
3. Otros módulos importan **solo** `domain/` y `application/` de catalog;
   `infrastructure/` (Shopify) es privado del módulo.

## Estructura

```
catalog/
├── domain/
│   ├── product.ts             # Product, ProductVariant, Money, StockLevel
│   ├── catalog-service.ts     # Puerto CatalogService (la interfaz pública)
│   └── catalog-errors.ts      # ProductNotFound, VariantNotFound, CatalogUnavailable, CatalogIntegration
├── application/               # 7 casos de uso + composición (build-catalog-use-cases)
├── infrastructure/
│   ├── shopify-graphql-client.ts   # HTTP + timeout + retries exponenciales + logs Pino
│   ├── shopify-catalog-service.ts  # Implementación del puerto contra la Admin API
│   ├── shopify-queries.ts          # Queries GraphQL
│   ├── shopify-types.ts            # Formas de respuesta de Shopify
│   ├── shopify-mappers.ts          # Mapeo puro Shopify → dominio
│   └── shopify-gid.ts              # Normalización de IDs (numérico ⇄ GID)
└── presentation/
    └── catalog.routes.ts      # Rutas REST + mapeo de errores a HTTP
```

## Configuración

| Variable | Obligatoria | Default | Descripción |
| --- | --- | --- | --- |
| `SHOPIFY_STORE_DOMAIN` | Sí* | — | Dominio `*.myshopify.com` (no el dominio público) |
| `SHOPIFY_ADMIN_ACCESS_TOKEN` | Sí* | — | Token Admin API (`shpat_...`) con `read_products`, `read_inventory` |
| `SHOPIFY_API_VERSION` | No | `2025-10` | Versión trimestral de la Admin API |
| `SHOPIFY_TIMEOUT_MS` | No | `5000` | Timeout por intento |
| `SHOPIFY_MAX_RETRIES` | No | `2` | Reintentos ante fallos transitorios (429/5xx/timeout/throttling) |

\* Sin el par dominio+token la API arranca igual, pero el módulo queda
deshabilitado (aviso en el log). Deben definirse juntas — Zod lo valida.

Para crear el token: Shopify Admin → Settings → Apps and sales channels →
Develop apps → crear app → Admin API access scopes: `read_products`,
`read_inventory` → instalar y copiar el token `shpat_...`.

## Endpoints

| Método y ruta | Descripción |
| --- | --- |
| `GET /catalog/products?search=polera&limit=10` | Búsqueda de texto libre |
| `GET /catalog/products/by-color/:color` | Productos por color (opción/tag/título) |
| `GET /catalog/products/:id` | Detalle de producto (ID numérico o GID URL-encoded) |
| `GET /catalog/products/:id/variants` | Variantes de un producto |
| `GET /catalog/variants/by-sku/:sku` | Variantes por SKU exacto |
| `GET /catalog/variants/:id/stock` | Stock EN VIVO de una variante |
| `GET /catalog/variants/:id/price` | Precio de una variante |

Errores: `400` validación · `404` no encontrado · `502` error de integración
(credenciales/permisos/query) · `503` Shopify no disponible (reintentos agotados).
Formato: `{ "error": { "code": "...", "message": "..." } }`.

## Resiliencia

`ShopifyGraphqlClient` implementa por cada petición:

- **Timeout** por intento (`AbortController`).
- **Reintentos exponenciales con jitter** ante fallos transitorios: red caída,
  timeout, HTTP 429/5xx y throttling GraphQL (`extensions.code = THROTTLED`).
- **Sin reintentos** ante errores permanentes (401/403, query inválida): se
  traducen a `CatalogIntegrationError` de inmediato.
- **Logs estructurados con Pino** en cada reintento y al agotar intentos.

## Tests

```bash
npm test -w @lupe/api
```

Todo mockeado — cero llamadas reales a Shopify:

- `shopify-graphql-client.test.ts` — retries, timeout, throttling, errores permanentes (fetch falso).
- `shopify-catalog-service.test.ts` — mapeo Shopify→dominio, GIDs, not-found, cache de moneda (cliente GraphQL falso).
- `catalog.routes.test.ts` — códigos HTTP por cada error de dominio (CatalogService falso + `app.inject`).
- `search-products.use-case.test.ts` — validación de entrada en la capa de aplicación.
