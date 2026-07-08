import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import sensible from '@fastify/sensible';
import { hasShopifyConfig, type Env } from './config/env.js';
import { disconnectPrisma, getPrismaClient } from './shared/infrastructure/prisma/prisma-client.js';
import { healthRoutes } from './modules/health/presentation/health.routes.js';
import { catalogRoutes } from './modules/catalog/presentation/catalog.routes.js';
import { createShopifyCatalogService } from './modules/catalog/infrastructure/shopify-catalog-service.js';
import type { CatalogService } from './modules/catalog/domain/catalog-service.js';
import { OpenAIProvider } from './modules/ai/infrastructure/openai-provider.js';
import { AgentRunner } from './modules/ai/application/agent-runner.js';
import { SearchProductsTool } from './modules/conversations/application/tools/search-products.tool.js';
import { ChatUseCase } from './modules/conversations/application/chat.use-case.js';
import { PrismaCustomerRepository } from './modules/conversations/infrastructure/prisma-customer.repository.js';
import { PrismaConversationRepository } from './modules/conversations/infrastructure/prisma-conversation.repository.js';
import { chatRoutes } from './modules/conversations/presentation/chat.routes.js';

/**
 * Construye la instancia de Fastify con todos sus plugins y módulos.
 * Recibe `env` por parámetro (en vez de leer process.env) para que
 * los tests puedan inyectar su propia configuración.
 */
export async function buildApp(env: Env): Promise<FastifyInstance> {
  const app = Fastify({
    logger:
      env.NODE_ENV === 'test'
        ? false
        : {
            level: env.LOG_LEVEL,
            ...(env.NODE_ENV === 'development' && {
              transport: { target: 'pino-pretty' },
            }),
          },
  });

  app.decorate('env', env);

  await app.register(helmet);
  await app.register(cors, {
    origin: env.NODE_ENV === 'development' ? true : [],
  });
  await app.register(sensible);

  // Registro de módulos (capa de presentación de cada módulo).
  await app.register(healthRoutes, { prefix: '/health' });

  // --- Módulo catalog: requiere credenciales de Shopify ---
  let catalogService: CatalogService | undefined;
  if (hasShopifyConfig(env)) {
    catalogService = createShopifyCatalogService({
      storeDomain: env.SHOPIFY_STORE_DOMAIN,
      accessToken: env.SHOPIFY_ADMIN_ACCESS_TOKEN,
      apiVersion: env.SHOPIFY_API_VERSION,
      timeoutMs: env.SHOPIFY_TIMEOUT_MS,
      maxRetries: env.SHOPIFY_MAX_RETRIES,
      logger: app.log,
    });
    await app.register(catalogRoutes, { prefix: '/catalog', catalogService });
  } else {
    app.log.warn(
      'Módulo catalog deshabilitado: define SHOPIFY_STORE_DOMAIN y SHOPIFY_ADMIN_ACCESS_TOKEN para habilitarlo',
    );
  }

  // --- Módulo conversations (POST /chat): requiere OpenAI + catálogo ---
  if (env.OPENAI_API_KEY && catalogService) {
    const prisma = getPrismaClient();
    app.addHook('onClose', async () => {
      await disconnectPrisma();
    });

    const aiProvider = new OpenAIProvider({
      apiKey: env.OPENAI_API_KEY,
      model: env.OPENAI_MODEL,
      timeoutMs: env.OPENAI_TIMEOUT_MS,
      maxRetries: env.OPENAI_MAX_RETRIES,
      logger: app.log,
    });
    const agentRunner = new AgentRunner({
      provider: aiProvider,
      tools: [new SearchProductsTool(catalogService)],
      logger: app.log,
    });
    const chatUseCase = new ChatUseCase({
      customers: new PrismaCustomerRepository(prisma),
      conversations: new PrismaConversationRepository(prisma),
      agentRunner,
    });
    await app.register(chatRoutes, { prefix: '/chat', chatUseCase });
  } else {
    app.log.warn(
      'Módulo conversations (/chat) deshabilitado: requiere OPENAI_API_KEY y la configuración de Shopify',
    );
  }

  return app;
}
