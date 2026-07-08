# Módulos de la API

Cada módulo es una **vertical de negocio autocontenida** con las cuatro capas de Clean
Architecture. La regla de dependencia es siempre hacia adentro:

```
presentation ──> application ──> domain <── infrastructure
```

| Capa               | Qué contiene                                                                 | Qué NO puede hacer                                        |
| ------------------ | ---------------------------------------------------------------------------- | --------------------------------------------------------- |
| `domain/`          | Entidades, value objects, errores de dominio, **interfaces** de repositorios | Importar Prisma, Fastify, fetch ni nada externo            |
| `application/`     | Casos de uso (un archivo = un caso de uso), DTOs de entrada/salida           | Conocer HTTP ni SQL; solo orquesta el dominio               |
| `infrastructure/`  | Implementaciones concretas: repositorios Prisma, clientes Shopify/WhatsApp   | Contener reglas de negocio                                  |
| `presentation/`    | Rutas Fastify, schemas de validación, mapeo de errores a HTTP                | Contener lógica de negocio; solo traduce HTTP ⇄ casos de uso |

## Módulos

- **`health/`** — implementado; sirve de ejemplo de la estructura.
- **`catalog/`** — **implementado**: catálogo leído en vivo desde la Shopify Admin GraphQL
  API. Única puerta a Shopify de todo el sistema (ADR-0008). Ver [catalog/README.md](catalog/README.md).
- **`conversations/`** — **implementado**: motor conversacional (POST /chat) — Customer,
  Conversation, Message + orquestación del agente. Ver [conversations/README.md](conversations/README.md).
- **`ai/`** — **implementado**: puerto `AIProvider` agnóstico + OpenAI Responses API +
  `AgentRunner` con tool-calling (ADR-0009). Ver [ai/README.md](ai/README.md).
- **`whatsapp/`** — canal de entrada/salida: webhook de WhatsApp Cloud API y envío de mensajes.

## Para agregar un módulo nuevo

1. Crear `modules/<nombre>/` con las cuatro carpetas.
2. Definir primero el dominio (entidades e interfaces de repositorio).
3. Escribir casos de uso en `application/` con tests unitarios (mockeando los repositorios).
4. Implementar `infrastructure/` (Prisma, APIs externas).
5. Exponer rutas en `presentation/` y registrarlas en `src/app.ts`.
