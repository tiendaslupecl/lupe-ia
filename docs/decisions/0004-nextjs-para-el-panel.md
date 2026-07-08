# ADR-0004: Next.js para el panel de administración

**Estado:** aceptada · **Fecha:** 2026-07-08

## Contexto

El frontend inicial es un **panel interno**: ver conversaciones, métricas de ventas,
configurar el comportamiento del agente. No necesita SEO. Pero el proyecto puede
crecer hacia superficies públicas (página de estado, landing del producto, widget).

## Decisión

**Next.js 15 (App Router)**, desplegado como servidor Node standalone en Docker.

## Alternativas consideradas

### Next.js (elegida) ✅

- **Ventajas:**
  - Framework React con más inversión y comunidad; las convenciones (rutas por
    archivos, layouts, Server Components) eliminan decenas de micro-decisiones.
  - Server Components permiten leer datos en el servidor sin montar un BFF aparte.
  - Si mañana hay superficie pública, SSR/SEO ya están resueltos sin migrar.
  - `output: 'standalone'` produce una imagen Docker pequeña y autocontenida.
- **Desventajas:**
  - Más complejo que una SPA: frontera server/client components tiene curva.
  - Cierto acople al rumbo de Vercel (mitigado: self-host en Docker funciona bien).
  - Builds más pesados que Vite.

### Vite + React (SPA) ⚖️

- **Ventajas:** más simple de razonar (todo corre en el navegador), dev server
  ultrarrápido, cero servidor Node propio (se sirve como estáticos).
- **Desventajas:** para hablar con la API con credenciales/tokens conviene un BFF que
  habría que montar aparte; routing, data-fetching y estructura hay que elegirlos y
  cablearlos a mano (React Router + TanStack Query + …); sin camino a SSR.
- **Veredicto:** opción perfectamente válida para un panel interno puro. Elegimos
  Next.js porque el costo extra hoy es bajo y compra opcionalidad (SSR, superficies
  públicas, BFF integrado) que una SPA no da.

### Remix / React Router 7 ⚖️

- Excelente modelo de datos (loaders/actions), pero comunidad menor y en plena
  transición de marca/API. Menos apuesta segura a 2 años que Next.

### Plantilla de servidor (EJS/Handlebars sobre Fastify) ❌

- Mínima infraestructura, pero un panel de conversaciones en tiempo casi real exige
  interactividad rica; terminaría reinventándose React a mano con JS suelto.

## Consecuencias

- El panel vive en `apps/web` y habla con la API vía `NEXT_PUBLIC_API_URL`.
- Los contratos de datos compartidos con la API van en `@lupe/shared`.
- Regla de oro: nada de lógica de negocio en el panel; es una vista sobre la API.
