import type { FastifyPluginAsync } from 'fastify';

/**
 * Módulo health: único módulo implementado en el esqueleto inicial.
 * Sirve como ejemplo de la capa de presentación y como endpoint
 * para healthchecks de Docker / balanceadores.
 */
export const healthRoutes: FastifyPluginAsync = async (app) => {
  app.get('/', async () => ({
    status: 'ok' as const,
    service: 'lupe-ai-api',
    environment: app.env.NODE_ENV,
    timestamp: new Date().toISOString(),
  }));
};
