# ADR-0001: Monorepo con npm workspaces

**Estado:** aceptada · **Fecha:** 2026-07-08

## Contexto

Lupe AI tiene al menos dos aplicaciones (API y panel web) que comparten contratos
(tipos de las respuestas HTTP, enums de estado). Necesitamos que evolucionen juntas
sin duplicar código ni desincronizar tipos.

## Decisión

Monorepo con **npm workspaces** nativo: `apps/*` para aplicaciones desplegables,
`packages/*` para código compartido.

## Alternativas consideradas

| Opción | Ventajas | Desventajas | Veredicto |
| --- | --- | --- | --- |
| **npm workspaces** (elegida) | Cero herramientas extra; viene con npm; un solo `npm install`; un solo lockfile | Sin caché de builds ni orquestación de tareas; los scripts encadenan a mano | ✅ Suficiente para 2 apps + 1 paquete |
| pnpm + Turborepo | Instalación más rápida, caché de builds incremental, aislamiento estricto de dependencias | Dos herramientas más que aprender y mantener; beneficio real recién con 5+ paquetes o CI lento | ⏳ Migración natural si el monorepo crece; el layout `apps/`/`packages/` ya es compatible |
| Nx | Grafo de dependencias, generadores, caché distribuida | Mucha maquinaria y convenciones propias para un equipo pequeño; lock-in de estructura | ❌ Sobredimensionado hoy |
| Polyrepo (repos separados) | Repos pequeños, permisos independientes | Compartir tipos exige publicar paquetes versionados; cada cambio de contrato son 2-3 PRs coordinados | ❌ El costo de sincronización mata la velocidad de un equipo chico |

## Consecuencias

- Un `npm install` en la raíz instala todo; `@lupe/shared` se enlaza por symlink.
- El orden de build (shared → api → web) se encadena en los scripts de la raíz.
- Si el proyecto suma paquetes o el CI se vuelve lento, migrar a pnpm + Turborepo es
  un cambio de tooling, no de estructura: las carpetas ya están organizadas así.
