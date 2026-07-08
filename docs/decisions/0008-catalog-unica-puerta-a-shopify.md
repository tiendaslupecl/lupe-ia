# ADR-0008: Catalog como única puerta a Shopify, sin caché local de stock

**Estado:** aceptada · **Fecha:** 2026-07-08

## Contexto

Varios módulos van a necesitar datos de productos: el agente conversacional para
recomendar, el panel para mostrar, el futuro módulo de pedidos para vender. Shopify
impone rate limits (throttling por costo de query en la Admin GraphQL API) y sus
credenciales son el secreto más sensible del sistema después de la base de datos.

## Decisión

1. **`catalog` es el único módulo autorizado a comunicarse con Shopify.** El resto
   del sistema consume el puerto `CatalogService` (domain) o sus casos de uso
   (application). `infrastructure/` de catalog es privado.
2. **El stock nunca se almacena localmente.** Cada consulta de stock/precio es una
   lectura en vivo a Shopify.

## Alternativas consideradas

| Opción | Ventajas | Desventajas | Veredicto |
| --- | --- | --- | --- |
| **Única puerta + lectura en vivo** (elegida) | Rate limiting, retries, timeouts y credenciales en UN solo lugar; el stock que ve el cliente es el real (crítico: el bot no debe prometer stock que no existe); cambiar de API/versión toca un solo módulo | Latencia extra por consulta (~200-500 ms); dependencia dura de la disponibilidad de Shopify | ✅ |
| Cada módulo llama a Shopify | Sin indirección | Credenciales y manejo de rate limits duplicados; imposible razonar sobre el consumo de cuota; N implementaciones de retries | ❌ |
| Réplica local sincronizada (webhooks + cron) | Latencia mínima; búsquedas ricas (SQL/vectorial) | Consistencia eventual: ventana en la que el bot vende sin stock; más infraestructura (webhooks, jobs, reconciliación) | ⏳ Válida a futuro para **catálogo** (títulos, descripciones, embeddings) — nunca para stock |

## Consecuencias

- La resiliencia contra Shopify (timeout, retries exponenciales, mapeo de
  throttling) vive una sola vez en `ShopifyGraphqlClient`.
- `CatalogUnavailableError` (→ HTTP 503) hace explícito el modo de fallo "Shopify
  caído"; los consumidores (p. ej. el agente) deberán manejarlo con gracia
  ("déjame confirmar el stock y te escribo").
- Si el volumen de conversaciones exige cachear el catálogo (no el stock), se
  agregará dentro de catalog sin cambiar su interfaz pública — los consumidores
  no se enteran.
