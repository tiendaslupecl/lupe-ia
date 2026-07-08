# ADR-0007: Clean Architecture con separación por módulos

**Estado:** aceptada · **Fecha:** 2026-07-08

## Contexto

Lupe AI integrará al menos cuatro sistemas externos: WhatsApp Cloud API, Shopify
Admin API, la API de Claude y PostgreSQL. Los proveedores externos cambian (versiones
de API, precios, incluso proveedor completo — p. ej. cambiar de WhatsApp Cloud API a
un BSP como Twilio). La regla de negocio ("cómo vende Lupe") debe sobrevivir a esos
cambios.

## Decisión

Clean Architecture **pragmática**, organizada por **módulos verticales de negocio**
(`conversations`, `catalog`, `whatsapp`), cada uno con cuatro capas:

```
src/modules/<modulo>/
├── domain/           # Entidades, value objects, interfaces de repositorio. Sin dependencias externas.
├── application/      # Casos de uso. Orquestan el dominio. Sin HTTP, sin SQL.
├── infrastructure/   # Prisma, clientes HTTP de Shopify/WhatsApp/Claude.
└── presentation/     # Rutas Fastify, validación de entrada, mapeo de errores a HTTP.
```

Regla de dependencia: siempre hacia adentro (`presentation → application → domain ← infrastructure`).

## Alternativas consideradas

| Opción | Ventajas | Desventajas | Veredicto |
| --- | --- | --- | --- |
| **Módulos verticales + capas** (elegida) | Cada feature vive en un lugar; testear casos de uso sin DB ni HTTP; cambiar de proveedor = reescribir solo `infrastructure/` | Más carpetas y más interfaces que un CRUD directo; disciplina manual (nada obliga a respetar las capas) | ✅ |
| Capas horizontales globales (`controllers/`, `services/`, `models/`) | Familiar, menos carpetas | Cada feature queda esparcida en 3+ carpetas; los `services` degeneran en bolsas de lógica; acoplamiento creciente | ❌ Es la estructura que obliga a "rehacer el proyecto en unos meses" |
| MVC clásico acoplado al framework | Rapidísimo para un CRUD | La lógica termina dentro de handlers de Fastify; imposible de testear sin HTTP; migrar de framework = reescribir todo | ❌ |
| Hexagonal/DDD estricto (agregados, eventos de dominio, CQRS) | Máximo rigor | Ceremonia enorme para un equipo chico; los conceptos (event sourcing, buses) no se justifican aún | ⏳ Se puede endurecer módulo a módulo si el dominio lo pide |

## Reglas prácticas (para no burocratizar)

1. **El dominio no importa nada externo.** Ni Prisma, ni Fastify, ni fetch.
2. **Un caso de uso = un archivo** en `application/`, con test unitario al lado.
3. **Las interfaces de repositorio se definen en `domain/`**, se implementan en
   `infrastructure/`. Los casos de uso reciben implementaciones por constructor
   (inyección manual — no necesitamos un contenedor de DI todavía).
4. **`presentation/` es tonta:** valida entrada, llama al caso de uso, mapea el
   resultado/error a HTTP. Nada más.
5. **Pragmatismo:** si un módulo es trivial (como `health`), no se le fuerzan las
   cuatro capas con archivos vacíos.

## Consecuencias

- Escribir una feature cuesta ~20% más de archivos que "todo en el handler".
- A cambio: los tests unitarios no necesitan DB ni red; cambiar WhatsApp Cloud API
  por Twilio, o Prisma por Drizzle, no toca las reglas de venta; y el código de
  negocio queda legible para quien no conoce Fastify.
