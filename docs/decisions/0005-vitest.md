# ADR-0005: Vitest como framework de tests

**Estado:** aceptada · **Fecha:** 2026-07-08

## Contexto

El proyecto es TypeScript + ESM en todos los workspaces. Necesitamos tests unitarios
(casos de uso con repositorios mockeados) y de integración (rutas Fastify con
`app.inject()`, sin levantar un puerto real).

## Decisión

**Vitest** en los tres workspaces, con configuración independiente por workspace.

## Alternativas consideradas

| Opción | Ventajas | Desventajas | Veredicto |
| --- | --- | --- | --- |
| **Vitest** (elegida) | ESM y TypeScript nativos sin transformadores; API compatible con Jest (migración mental gratis); rápido (workers + esbuild); mismo config que Vite si el front lo necesita | Ecosistema de plugins algo menor que Jest; proyecto más joven | ✅ |
| Jest | El estándar histórico, ecosistema gigante | ESM sigue siendo experimental/doloroso; necesita `ts-jest` o Babel para TS (config frágil y lenta); nuestro stack es 100% ESM — elegir Jest es elegir fricción permanente | ❌ |
| node:test (nativo) | Cero dependencias | Sin watch mode cómodo, sin mocking rico, sin UI de cobertura integrada; ergonomía aún básica | ⏳ Interesante a futuro, inmaduro hoy |

## Consecuencias

- `npm test` en la raíz corre los tests de todos los workspaces; ninguno requiere
  base de datos ni red (los de integración usan `app.inject()` de Fastify).
- Convención: los tests viven junto al código (`*.test.ts`), se excluyen del build
  (`tsconfig.build.json`).
- Cuando haya lógica con base de datos real, se agregará una suite de integración
  separada que use el PostgreSQL de Docker (`npm run db:up`) — no mezclar con la
  suite unitaria rápida.
