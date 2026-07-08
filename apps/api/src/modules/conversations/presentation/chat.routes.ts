import type { FastifyError, FastifyPluginAsync } from 'fastify';
import { NotFoundError, ValidationError } from '../../../shared/domain/domain-error.js';
import { AIIntegrationError, AIUnavailableError } from '../../ai/domain/ai-errors.js';
import {
  CatalogIntegrationError,
  CatalogUnavailableError,
} from '../../catalog/domain/catalog-errors.js';
import type { ChatUseCase } from '../application/chat.use-case.js';

export interface ChatRoutesOptions {
  chatUseCase: ChatUseCase;
}

function errorBody(code: string, message: string) {
  return { error: { code, message } };
}

/**
 * POST /chat — el flujo completo del vendedor:
 * valida entrada → ChatUseCase → AgentRunner (IA + herramientas) →
 * CatalogService → respuesta persistida y devuelta.
 */
export const chatRoutes: FastifyPluginAsync<ChatRoutesOptions> = async (app, options) => {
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
    if (error instanceof AIUnavailableError || error instanceof CatalogUnavailableError) {
      return reply.status(503).send(errorBody(error.code, error.message));
    }
    if (error instanceof AIIntegrationError || error instanceof CatalogIntegrationError) {
      return reply.status(502).send(errorBody(error.code, error.message));
    }
    request.log.error({ err: error }, 'Error no controlado en el módulo conversations');
    return reply.status(500).send(errorBody('INTERNAL_ERROR', 'Error interno del servidor'));
  });

  app.post<{ Body: { message: string; conversationId?: string } }>(
    '/',
    {
      schema: {
        body: {
          type: 'object',
          required: ['message'],
          additionalProperties: false,
          properties: {
            message: { type: 'string', minLength: 1, maxLength: 4000 },
            conversationId: { type: 'string', minLength: 1 },
          },
        },
      },
    },
    async (request) =>
      options.chatUseCase.execute({
        message: request.body.message,
        ...(request.body.conversationId !== undefined && {
          conversationId: request.body.conversationId,
        }),
      }),
  );
};
