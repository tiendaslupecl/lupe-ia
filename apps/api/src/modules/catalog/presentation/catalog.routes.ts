import type { FastifyError, FastifyPluginAsync } from 'fastify';
import { NotFoundError, ValidationError } from '../../../shared/domain/domain-error.js';
import {
  CatalogIntegrationError,
  CatalogUnavailableError,
} from '../domain/catalog-errors.js';
import type { CatalogService } from '../domain/catalog-service.js';
import { buildCatalogUseCases } from '../application/build-catalog-use-cases.js';

export interface CatalogRoutesOptions {
  catalogService: CatalogService;
}

const limitSchema = { type: 'integer', minimum: 1, maximum: 50 } as const;

function errorBody(code: string, message: string) {
  return { error: { code, message } };
}

/**
 * Capa de presentación del módulo catalog: valida la entrada con
 * JSON Schema (en el borde, ver ADR-0002), delega en los casos de
 * uso y traduce errores de dominio a códigos HTTP.
 *
 * Los :id aceptan el ID numérico de Shopify o el GID URL-encoded.
 */
export const catalogRoutes: FastifyPluginAsync<CatalogRoutesOptions> = async (app, options) => {
  const useCases = buildCatalogUseCases(options.catalogService);

  // Mapeo de errores propio del módulo (scoped: no afecta a otros módulos).
  app.setErrorHandler((error, request, reply) => {
    if ((error as FastifyError).validation) {
      return reply.status(400).send(errorBody('VALIDATION_ERROR', (error as FastifyError).message));
    }
    if (error instanceof ValidationError) {
      return reply.status(400).send(errorBody(error.code, error.message));
    }
    if (error instanceof NotFoundError) {
      return reply.status(404).send(errorBody(error.code, error.message));
    }
    if (error instanceof CatalogUnavailableError) {
      return reply.status(503).send(errorBody(error.code, error.message));
    }
    if (error instanceof CatalogIntegrationError) {
      return reply.status(502).send(errorBody(error.code, error.message));
    }
    request.log.error({ err: error }, 'Error no controlado en el módulo catalog');
    return reply.status(500).send(errorBody('INTERNAL_ERROR', 'Error interno del servidor'));
  });

  app.get<{ Querystring: { search: string; limit?: number } }>(
    '/products',
    {
      schema: {
        querystring: {
          type: 'object',
          required: ['search'],
          additionalProperties: false,
          properties: {
            search: { type: 'string', minLength: 1 },
            limit: limitSchema,
          },
        },
      },
    },
    async (request) => ({
      products: await useCases.searchProducts.execute({
        query: request.query.search,
        ...(request.query.limit !== undefined && { limit: request.query.limit }),
      }),
    }),
  );

  app.get<{ Params: { color: string }; Querystring: { limit?: number } }>(
    '/products/by-color/:color',
    {
      schema: {
        params: {
          type: 'object',
          required: ['color'],
          properties: { color: { type: 'string', minLength: 1 } },
        },
        querystring: {
          type: 'object',
          additionalProperties: false,
          properties: { limit: limitSchema },
        },
      },
    },
    async (request) => ({
      products: await useCases.searchByColor.execute({
        color: request.params.color,
        ...(request.query.limit !== undefined && { limit: request.query.limit }),
      }),
    }),
  );

  app.get<{ Params: { id: string } }>(
    '/products/:id',
    {
      schema: {
        params: {
          type: 'object',
          required: ['id'],
          properties: { id: { type: 'string', minLength: 1 } },
        },
      },
    },
    async (request) => ({
      product: await useCases.getProduct.execute({ productId: request.params.id }),
    }),
  );

  app.get<{ Params: { id: string } }>(
    '/products/:id/variants',
    {
      schema: {
        params: {
          type: 'object',
          required: ['id'],
          properties: { id: { type: 'string', minLength: 1 } },
        },
      },
    },
    async (request) => ({
      variants: await useCases.getVariants.execute({ productId: request.params.id }),
    }),
  );

  app.get<{ Params: { sku: string } }>(
    '/variants/by-sku/:sku',
    {
      schema: {
        params: {
          type: 'object',
          required: ['sku'],
          properties: { sku: { type: 'string', minLength: 1 } },
        },
      },
    },
    async (request) => ({
      variants: await useCases.searchBySku.execute({ sku: request.params.sku }),
    }),
  );

  app.get<{ Params: { id: string } }>(
    '/variants/:id/stock',
    {
      schema: {
        params: {
          type: 'object',
          required: ['id'],
          properties: { id: { type: 'string', minLength: 1 } },
        },
      },
    },
    async (request) => ({
      stock: await useCases.getStock.execute({ variantId: request.params.id }),
    }),
  );

  app.get<{ Params: { id: string } }>(
    '/variants/:id/price',
    {
      schema: {
        params: {
          type: 'object',
          required: ['id'],
          properties: { id: { type: 'string', minLength: 1 } },
        },
      },
    },
    async (request) => ({
      price: await useCases.getPrice.execute({ variantId: request.params.id }),
    }),
  );
};
