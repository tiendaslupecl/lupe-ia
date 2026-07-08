# Decisiones de arquitectura (ADRs)

Cada decisión técnica relevante del proyecto queda registrada aquí como un
**Architecture Decision Record**: qué decidimos, qué alternativas evaluamos y por qué.
Así, cuando en 6 meses alguien pregunte "¿por qué Fastify y no NestJS?", la respuesta
está escrita, con su contexto.

| #    | Decisión                                                    |
| ---- | ----------------------------------------------------------- |
| 0001 | [Monorepo con npm workspaces](0001-monorepo-npm-workspaces.md) |
| 0002 | [Fastify sobre Express y NestJS](0002-fastify-sobre-express-y-nestjs.md) |
| 0003 | [PostgreSQL + Prisma](0003-postgresql-y-prisma.md)           |
| 0004 | [Next.js para el panel](0004-nextjs-para-el-panel.md)        |
| 0005 | [Vitest para tests](0005-vitest.md)                          |
| 0006 | [Docker y estrategia de entornos](0006-docker-y-entornos.md) |
| 0007 | [Clean Architecture por módulos](0007-clean-architecture-por-modulos.md) |
| 0008 | [Catalog como única puerta a Shopify](0008-catalog-unica-puerta-a-shopify.md) |
| 0009 | [Capa de IA agnóstica del proveedor](0009-aiprovider-agnostico.md) |

## Formato

Cada ADR sigue la estructura: **Contexto → Decisión → Alternativas consideradas →
Consecuencias**. Si una decisión se revierte, no se borra el ADR: se marca como
"Reemplazado por ADR-XXXX" para conservar la historia.
