import type { Tool } from '../../../ai/domain/tool.js';
import type { ToolDefinition } from '../../../ai/domain/ai-provider.js';
import type { CatalogService } from '../../../catalog/domain/catalog-service.js';

const DEFAULT_LIMIT = 5;
const MAX_LIMIT = 10;

/**
 * Herramienta search_products: puente entre el agente y el catálogo.
 * Consume EXCLUSIVAMENTE el puerto CatalogService (nunca Shopify directo,
 * ADR-0008) y devuelve JSON compacto para no inflar el contexto del modelo.
 */
export class SearchProductsTool implements Tool {
  readonly definition: ToolDefinition = {
    name: 'search_products',
    description:
      'Busca productos en el catálogo de Tiendas Lupe por texto libre (nombre, tipo, color, ' +
      'característica). Devuelve productos con sus variantes, precio y stock REAL en este momento. ' +
      'Úsala siempre antes de afirmar que un producto existe, su precio o su disponibilidad.',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Términos de búsqueda, ej: "hilo negro 5000 yardas"',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: MAX_LIMIT,
          description: `Máximo de productos a devolver (default ${DEFAULT_LIMIT})`,
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
  };

  constructor(private readonly catalog: CatalogService) {}

  async execute(args: Record<string, unknown>): Promise<string> {
    const query = typeof args['query'] === 'string' ? args['query'].trim() : '';
    if (!query) {
      return JSON.stringify({ error: 'El parámetro query es obligatorio y no puede estar vacío' });
    }

    const rawLimit = typeof args['limit'] === 'number' ? args['limit'] : DEFAULT_LIMIT;
    const limit = Math.min(Math.max(Math.trunc(rawLimit), 1), MAX_LIMIT);

    const products = await this.catalog.searchProducts(query, limit);

    return JSON.stringify({
      found: products.length,
      products: products.map((product) => ({
        id: product.id,
        title: product.title,
        type: product.productType,
        url: product.onlineStoreUrl,
        variants: product.variants.slice(0, MAX_LIMIT).map((variant) => ({
          id: variant.id,
          title: variant.title,
          sku: variant.sku,
          price: `${variant.price.amount} ${variant.price.currencyCode}`,
          available: variant.availableForSale,
          stock: variant.inventoryQuantity,
        })),
      })),
    });
  }
}
