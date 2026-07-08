/**
 * Test del flujo COMPLETO de POST /chat:
 * endpoint → ChatUseCase → AgentRunner real → SearchProductsTool real →
 * CatalogService (falso) y AIProvider (guionado). Sin red, sin DB.
 */
import Fastify, { type FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Logger } from '../../../shared/logging/logger.js';
import type { AIGenerateInput, AIGenerateResult, AIProvider } from '../../ai/domain/ai-provider.js';
import { AgentRunner } from '../../ai/application/agent-runner.js';
import { AIUnavailableError } from '../../ai/domain/ai-errors.js';
import type { CatalogService } from '../../catalog/domain/catalog-service.js';
import type { Product } from '../../catalog/domain/product.js';
import { SearchProductsTool } from '../application/tools/search-products.tool.js';
import { ChatUseCase } from '../application/chat.use-case.js';
import {
  InMemoryConversationRepository,
  InMemoryCustomerRepository,
} from '../testing/in-memory-repositories.js';
import { chatRoutes } from './chat.routes.js';

const noopLogger: Logger = {
  debug() {},
  info() {},
  warn() {},
  error() {},
  child() {
    return this;
  },
};

const PRODUCT: Product = {
  id: 'gid://shopify/Product/1',
  title: 'Hilo Poliéster Negro 5000 yardas',
  description: 'Hilo para máquina de coser',
  handle: 'hilo-negro-5000',
  status: 'ACTIVE',
  vendor: 'Tiendas Lupe',
  productType: 'Hilos',
  tags: ['negro'],
  onlineStoreUrl: 'https://tiendaslupe.cl/products/hilo-negro-5000',
  images: [],
  collections: ['Hilos'],
  variants: [
    {
      id: 'gid://shopify/ProductVariant/11',
      productId: 'gid://shopify/Product/1',
      productTitle: 'Hilo Poliéster Negro 5000 yardas',
      title: 'Unidad',
      sku: 'HIL-NEG-5000',
      price: { amount: '2990', currencyCode: 'CLP' },
      compareAtPrice: null,
      availableForSale: true,
      inventoryQuantity: 42,
      selectedOptions: [],
      image: null,
    },
  ],
};

function fakeCatalog(): CatalogService {
  return {
    searchProducts: vi.fn().mockResolvedValue([PRODUCT]),
    searchBySku: vi.fn(),
    searchByColor: vi.fn(),
    getProduct: vi.fn(),
    getVariants: vi.fn(),
    getStock: vi.fn(),
    getPrice: vi.fn(),
  };
}

function scriptedProvider(script: Array<AIGenerateResult | Error>): AIProvider {
  return {
    async generate(_input: AIGenerateInput): Promise<AIGenerateResult> {
      const next = script.shift();
      if (!next) throw new Error('script agotado');
      if (next instanceof Error) throw next;
      return next;
    },
  };
}

interface TestContext {
  app: FastifyInstance;
  conversations: InMemoryConversationRepository;
  customers: InMemoryCustomerRepository;
  catalog: CatalogService;
}

let currentApp: FastifyInstance | undefined;

async function makeApp(script: Array<AIGenerateResult | Error>): Promise<TestContext> {
  const customers = new InMemoryCustomerRepository();
  const conversations = new InMemoryConversationRepository();
  const catalog = fakeCatalog();
  const agentRunner = new AgentRunner({
    provider: scriptedProvider(script),
    tools: [new SearchProductsTool(catalog)],
    logger: noopLogger,
  });
  const chatUseCase = new ChatUseCase({ customers, conversations, agentRunner });

  const app = Fastify({ logger: false });
  await app.register(chatRoutes, { prefix: '/chat', chatUseCase });
  currentApp = app;
  return { app, conversations, customers, catalog };
}

afterEach(async () => {
  await currentApp?.close();
  currentApp = undefined;
});

describe('POST /chat (flujo completo)', () => {
  it('conversa, ejecuta search_products contra el catálogo y persiste todo', async () => {
    const { app, conversations, catalog } = await makeApp([
      {
        text: null,
        toolCalls: [
          { id: 'call_1', name: 'search_products', arguments: '{"query":"hilo negro 5000 yardas"}' },
        ],
      },
      {
        text: 'Hola 😊 Soy Lupe de Tiendas Lupe. Encontré el Hilo Poliéster Negro 5000 yardas a $2.990. ¿Es para máquina doméstica o industrial?',
        toolCalls: [],
      },
    ]);

    const res = await app.inject({
      method: 'POST',
      url: '/chat',
      payload: { message: 'Necesito hilo negro de 5000 yardas' },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.message).toContain('Encontré');
    expect(body.message).toContain('¿'); // avanza la venta con una pregunta
    expect(body.conversationId).toBeTruthy();

    // La herramienta consultó el catálogo (nunca Shopify directo).
    expect(catalog.searchProducts).toHaveBeenCalledWith('hilo negro 5000 yardas', 5);

    // Persistencia: USER + TOOL (auditoría) + ASSISTANT.
    const roles = conversations.messages.map((m) => m.role);
    expect(roles).toEqual(['USER', 'TOOL', 'ASSISTANT']);
  });

  it('continúa la conversación con el conversationId devuelto', async () => {
    const { app, conversations, customers } = await makeApp([
      { text: '¡Hola! ¿Qué andas buscando? 😊', toolCalls: [] },
      { text: '¡Al tiro! ¿De qué color lo necesitas?', toolCalls: [] },
    ]);

    const first = await app.inject({
      method: 'POST',
      url: '/chat',
      payload: { message: 'hola' },
    });
    const { conversationId } = first.json();

    const second = await app.inject({
      method: 'POST',
      url: '/chat',
      payload: { message: 'busco hilo', conversationId },
    });

    expect(second.statusCode).toBe(200);
    expect(second.json().conversationId).toBe(conversationId);
    expect(customers.customers).toHaveLength(1); // no crea otro cliente
    expect(conversations.messages.filter((m) => m.role === 'USER')).toHaveLength(2);
  });

  it('valida la entrada: message es obligatorio', async () => {
    const { app } = await makeApp([]);

    const res = await app.inject({ method: 'POST', url: '/chat', payload: {} });

    expect(res.statusCode).toBe(400);
    expect(res.json().error.code).toBe('VALIDATION_ERROR');
  });

  it('responde 404 ante un conversationId inexistente', async () => {
    const { app } = await makeApp([]);

    const res = await app.inject({
      method: 'POST',
      url: '/chat',
      payload: { message: 'hola', conversationId: 'no-existe' },
    });

    expect(res.statusCode).toBe(404);
    expect(res.json().error.code).toBe('NOT_FOUND');
  });

  it('responde 503 si el proveedor de IA no está disponible', async () => {
    const { app } = await makeApp([new AIUnavailableError('OpenAI no respondió tras 3 intento(s)')]);

    const res = await app.inject({
      method: 'POST',
      url: '/chat',
      payload: { message: 'hola' },
    });

    expect(res.statusCode).toBe(503);
    expect(res.json().error.code).toBe('AI_UNAVAILABLE');
  });
});
