# Lupe AI

Vendedor inteligente por WhatsApp para **Tiendas Lupe** (Shopify). Atiende clientes,
recomienda productos del catálogo y acompaña la venta, con un panel de administración
para supervisar conversaciones y métricas.

> **Estado:** esqueleto profesional. La estructura, tooling, capas y contratos están
> definidos; la lógica de negocio (WhatsApp, Shopify, IA) se implementa módulo a módulo
> sobre esta base.

## Stack

| Pieza          | Tecnología                | ¿Por qué? (ADR)                                                    |
| -------------- | ------------------------- | ------------------------------------------------------------------ |
| Monorepo       | npm workspaces            | [ADR-0001](docs/decisions/0001-monorepo-npm-workspaces.md)          |
| API            | Node 22+ · Fastify 5 · TS | [ADR-0002](docs/decisions/0002-fastify-sobre-express-y-nestjs.md)   |
| Base de datos  | PostgreSQL 17 · Prisma 6  | [ADR-0003](docs/decisions/0003-postgresql-y-prisma.md)              |
| Panel web      | Next.js 15 (App Router)   | [ADR-0004](docs/decisions/0004-nextjs-para-el-panel.md)             |
| Tests          | Vitest                    | [ADR-0005](docs/decisions/0005-vitest.md)                           |
| Infraestructura| Docker + Compose          | [ADR-0006](docs/decisions/0006-docker-y-entornos.md)                |
| Arquitectura   | Clean Architecture modular| [ADR-0007](docs/decisions/0007-clean-architecture-por-modulos.md)   |

Toda decisión técnica relevante queda registrada en [`docs/decisions/`](docs/decisions/README.md).

## Estructura

```
lupe-ai/
├── apps/
│   ├── api/                  # Backend Fastify
│   │   ├── prisma/           # schema.prisma + migraciones
│   │   └── src/
│   │       ├── config/       # Carga y validación de entorno (Zod)
│   │       ├── shared/       # Errores de dominio base, cliente Prisma, logger
│   │       └── modules/      # Módulos verticales (Clean Architecture)
│   │           ├── health/         # Implementado (sirve de ejemplo)
│   │           ├── catalog/        # Implementado: catálogo Shopify en vivo (ADR-0008)
│   │           ├── conversations/  # Implementado: motor conversacional POST /chat
│   │           ├── ai/             # Implementado: AIProvider agnóstico + OpenAI (ADR-0009)
│   │           └── whatsapp/
│   └── web/                  # Panel Next.js (App Router)
├── packages/
│   └── shared/               # Tipos/contratos compartidos API ⇄ panel
├── docs/decisions/           # ADRs (decisiones de arquitectura)
├── docker-compose.yml        # Desarrollo: solo PostgreSQL
└── docker-compose.prod.yml   # Producción: postgres + api + web
```

## Requisitos

- Node.js ≥ 22
- Docker Desktop (para PostgreSQL)

## Puesta en marcha (desarrollo)

```bash
# 1. Instalar dependencias (todo el monorepo)
npm install

# 2. Variables de entorno
cp .env.example .env
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local

# 3. Levantar PostgreSQL
npm run db:up

# 4. Aplicar migraciones
npm run db:migrate

# 5. Levantar API (http://localhost:3001) + panel (http://localhost:3000)
npm run dev
```

Comprobación rápida: `curl http://localhost:3001/health`

### Conectar Shopify (módulo catalog)

El módulo [catalog](apps/api/src/modules/catalog/README.md) lee el catálogo en vivo
desde la Shopify Admin GraphQL API. Para habilitarlo, en `apps/api/.env`:

```bash
SHOPIFY_STORE_DOMAIN=tu-tienda.myshopify.com     # el dominio *.myshopify.com, no el público
SHOPIFY_ADMIN_ACCESS_TOKEN=shpat_xxxxxxxx        # app personalizada con read_products, read_inventory
```

Sin estas variables la API arranca igual y el módulo queda deshabilitado (lo avisa
en el log). Opcionales: `SHOPIFY_API_VERSION` (default `2025-10`),
`SHOPIFY_TIMEOUT_MS` (`5000`), `SHOPIFY_MAX_RETRIES` (`2`).

Prueba rápida con la tienda conectada:

```bash
curl "http://localhost:3001/catalog/products?search=polera"
curl "http://localhost:3001/catalog/variants/by-sku/POL-ROJ-M"
```

### Hablar con Lupe (POST /chat)

El motor conversacional ([conversations](apps/api/src/modules/conversations/README.md))
necesita además `OPENAI_API_KEY` en `apps/api/.env` y la base de datos migrada:

```bash
npm run db:up && npm run db:migrate
npm run dev
```

```bash
curl -X POST http://localhost:3001/chat \
  -H "Content-Type: application/json" \
  -d '{"message": "Necesito hilo negro de 5000 yardas"}'
# → { "conversationId": "...", "message": "Hola 😊 Encontré estos hilos..." }
```

El flujo completo: `POST /chat` → `ChatUseCase` → `AgentRunner` (IA con
tool-calling) → `search_products` → `CatalogService` → Shopify en vivo →
respuesta persistida (mensajes USER/TOOL/ASSISTANT) y devuelta con su
`conversationId` para continuar el hilo.

## Scripts (raíz)

| Script                 | Qué hace                                              |
| ---------------------- | ----------------------------------------------------- |
| `npm run dev`          | API + panel en paralelo con hot-reload                |
| `npm run build`        | Build de producción de todos los workspaces (en orden)|
| `npm test`             | Tests de todos los workspaces (no requieren DB)       |
| `npm run typecheck`    | Chequeo de tipos de todos los workspaces              |
| `npm run lint` / `lint:fix` | ESLint en todo el repo                           |
| `npm run format`       | Prettier en todo el repo                              |
| `npm run db:up` / `db:down` | Levanta/detiene PostgreSQL (Docker)              |
| `npm run db:migrate`   | `prisma migrate dev` (crea/aplica migraciones)        |
| `npm run db:studio`    | Prisma Studio (UI para inspeccionar datos)            |

## Producción

```bash
cp .env.example .env   # completar con valores reales
docker compose -f docker-compose.prod.yml up -d --build

# Migraciones (paso explícito, nunca automático en el arranque)
docker compose -f docker-compose.prod.yml run --rm api \
  npx prisma migrate deploy --schema apps/api/prisma/schema.prisma
```

## Convenciones

- **Regla de dependencia:** `presentation → application → domain ← infrastructure`.
  Detalle y reglas prácticas en [apps/api/src/modules/README.md](apps/api/src/modules/README.md).
- **Tests junto al código** (`*.test.ts`); la suite por defecto no toca red ni DB.
- **Variables de entorno validadas al arrancar** ([env.ts](apps/api/src/config/env.ts)):
  configuración inválida = la app no arranca.
- **Contratos compartidos** entre API y panel viven en `@lupe/shared`, nunca duplicados.
- **Secretos jamás en el repo**: `.env*` está en `.gitignore`; los `.env.example` son
  la documentación de qué variables existen.

## Hoja de ruta de módulos

1. ~~`catalog/` — catálogo en vivo desde Shopify Admin GraphQL API.~~ ✅ Hecho (Sprint 1A).
2. ~~`conversations/` + `ai/` — motor conversacional con tool-calling (POST /chat).~~ ✅ Hecho (Sprint 2).
3. `whatsapp/` — webhook de WhatsApp Cloud API (verificación + recepción) y envío de mensajes.
4. Panel: bandeja de conversaciones en `apps/web`.
