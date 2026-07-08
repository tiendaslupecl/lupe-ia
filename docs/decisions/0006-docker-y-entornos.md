# ADR-0006: Docker y estrategia de entornos

**Estado:** aceptada · **Fecha:** 2026-07-08

## Contexto

Necesitamos: (a) que cualquier máquina de desarrollo levante el proyecto igual,
(b) desplegar a producción de forma reproducible, y (c) no sacrificar la velocidad
de iteración en desarrollo (hot-reload).

## Decisión

**Docker híbrido:**

- **Desarrollo:** `docker-compose.yml` levanta **solo PostgreSQL**. El código Node
  corre nativo (`npm run dev`) con hot-reload de `tsx watch` y `next dev`.
- **Producción:** `docker-compose.prod.yml` construye y levanta el stack completo
  (postgres + api + web) con Dockerfiles multi-stage.

## Alternativas consideradas

| Opción | Ventajas | Desventajas | Veredicto |
| --- | --- | --- | --- |
| **Híbrido** (elegida) | Hot-reload a velocidad nativa (crítico en Windows, donde los volúmenes montados son lentos); la única pieza que de verdad necesita reproducibilidad local es la DB | El "works on my machine" de Node no queda 100% eliminado en dev (mitigado por `engines` en package.json y CI construyendo las imágenes) | ✅ |
| Todo en Docker también en dev | Paridad total dev/prod | File-watching a través de volúmenes en Windows/macOS es notoriamente lento y frágil; cada `npm install` obliga a rebuild; DX muy degradada | ❌ El costo diario supera el beneficio |
| Sin Docker (todo nativo + Postgres instalado) | Simplicidad máxima | "Instala Postgres 17 a mano" no es reproducible; producción sin imágenes = despliegues artesanales | ❌ |

## Detalles de diseño

- **Multi-stage builds:** la imagen final no contiene TypeScript, devDependencies ni
  código fuente — solo `dist/` y dependencias de producción. Menos superficie de
  ataque y imágenes más chicas.
- **Usuario no-root** en las imágenes finales (requisito básico de seguridad).
- **Healthcheck** de la API apuntando a `/health`, usado por compose para ordenar
  arranques y por cualquier orquestador futuro.
- **Contexto de build = raíz del monorepo** (los Dockerfiles necesitan el lockfile
  raíz y `packages/shared`). Por eso se invocan como
  `docker build -f apps/api/Dockerfile .`.
- **Migraciones:** nunca automáticas en el arranque del contenedor; se ejecutan como
  paso explícito de despliegue (`prisma migrate deploy`).

## Variables de entorno

- Cada entorno se configura **solo** por variables de entorno (12-factor).
- Archivos `.env.example` versionados como documentación; los `.env` reales jamás
  se commitean (están en `.gitignore`).
- La API valida su entorno al arrancar con Zod (`src/config/env.ts`): configuración
  inválida = la app no arranca, en vez de fallar a mitad de una venta.
