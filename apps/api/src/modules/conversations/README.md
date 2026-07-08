# Módulo Conversations

El corazón del vendedor: orquesta la conversación entre el cliente, la IA
(módulo `ai`) y el catálogo (módulo `catalog`), y persiste todo en PostgreSQL.

## Flujo de POST /chat

```
Cliente
  │  POST /chat { message, conversationId? }
  ▼
chat.routes.ts (validación + errores → HTTP)
  ▼
ChatUseCase
  ├─ resuelve/crea Customer + Conversation (Prisma)
  ├─ guarda mensaje USER
  ├─ arma historial (últimos 20, sin mensajes TOOL)
  ▼
AgentRunner (módulo ai)
  ├─ AIProvider.generate(prompt de Lupe + historial + tools)
  ├─ ¿tool call? → SearchProductsTool → CatalogService → Shopify (en vivo)
  └─ reinyecta resultados y repite (máx. 4 rondas) hasta obtener texto
  ▼
ChatUseCase
  ├─ guarda rastro TOOL (auditoría: qué consultó y qué respondió el catálogo)
  ├─ guarda respuesta ASSISTANT
  ▼
{ conversationId, message }
```

## Entidades (fuente de verdad: prisma/schema.prisma)

- **Customer** — `id`, `phone` (nullable hasta que llegue WhatsApp), `name`, `createdAt`.
- **Conversation** — `id`, `customerId`, `status` (ACTIVE/CLOSED/HANDED_OFF), timestamps.
- **Message** — `id`, `conversationId`, `role` (USER/ASSISTANT/TOOL), `content`,
  `metadata` (ej. nombre de la herramienta), `createdAt`.

Los mensajes TOOL son auditoría: registran cada consulta al catálogo y su
resultado, pero **no** se reinyectan al modelo en turnos siguientes.

## El prompt de Lupe

Vive en [application/lupe-prompt.ts](application/lupe-prompt.ts). Reglas duras:
español chileno cercano, nunca dice ser IA, nunca inventa productos/precios/stock
(todo sale de herramientas), y **siempre avanza la venta** terminando con una
pregunta concreta o el siguiente paso.

## Herramientas del agente

- **`search_products`** ([application/tools/](application/tools/search-products.tool.ts)) —
  busca en el catálogo vía `CatalogService` (nunca Shopify directo, ADR-0008) y
  devuelve JSON compacto (título, variantes, precio, stock real, link).

## Ejemplo de uso

```bash
curl -X POST http://localhost:3001/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "Necesito hilo negro de 5000 yardas"}'

# → { "conversationId": "5f0c...", "message": "Hola 😊 Encontré estos hilos... ¿para máquina doméstica o industrial?" }

# Continuar la conversación:
curl -X POST http://localhost:3001/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "Doméstica", "conversationId": "5f0c..."}'
```

Requiere en `apps/api/.env`: `OPENAI_API_KEY` + credenciales de Shopify +
PostgreSQL migrado (`npm run db:up && npm run db:migrate`).

Errores: `400` validación · `404` conversación inexistente · `503` OpenAI o
Shopify caídos · `502` credenciales/configuración rota.
