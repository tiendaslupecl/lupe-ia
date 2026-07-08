# ADR-0002: Fastify sobre Express y NestJS

**Estado:** aceptada · **Fecha:** 2026-07-08

## Contexto

La API tiene dos cargas de trabajo dominantes:

1. **Webhooks de WhatsApp Cloud API**: ráfagas de POSTs JSON que hay que aceptar,
   validar y encolar rápido (Meta reintenta y penaliza timeouts).
2. **Orquestación de I/O**: llamadas a Shopify, a la API de Claude y a PostgreSQL.

Es decir: mucho JSON entrando y saliendo, validación constante de payloads externos,
y casi nada de CPU. Además el equipo es pequeño y la arquitectura (Clean Architecture)
la definimos nosotros, no queremos que la imponga el framework.

## Decisión

**Fastify 5** con TypeScript nativo.

## Alternativas consideradas

### Fastify (elegida) ✅

- **Ventajas:**
  - 2-4× más throughput que Express en benchmarks de JSON (serialización compilada
    y router radix-tree) — relevante para ráfagas de webhooks.
  - Validación de entrada/salida por JSON Schema **integrada en la definición de ruta**:
    los payloads de WhatsApp/Shopify se validan en el borde, no dentro de la lógica.
  - Sistema de plugins con encapsulamiento real (un plugin no contamina al resto).
  - Logging estructurado (Pino) incluido — imprescindible para depurar conversaciones.
  - TypeScript de primera clase, mantenimiento activo.
- **Desventajas:**
  - Ecosistema de middleware menor que Express (aunque `@fastify/*` cubre lo esencial).
  - Menos desarrolladores lo conocen; hay curva si alguien viene de Express.
  - API de plugins con conceptos propios (encapsulamiento, decoradores).

### Express ❌

- **Ventajas:** el más conocido del mundo Node; infinitos tutoriales y middleware;
  contratar gente que lo sepa es trivial.
- **Desventajas:** notablemente más lento; sin validación integrada (hay que armar
  zod/celebrate a mano en cada ruta); los tipos TS son un añadido de la comunidad
  (`@types/express`) y son laxos; el manejo de errores async fue históricamente
  frágil; Express 5 salió tras años de estancamiento y el diseño sigue siendo de 2010.
- **Veredicto:** para un CRUD interno daría igual; para un servicio de webhooks con
  validación intensiva, elegirlo sería pagar peor rendimiento y más código manual a
  cambio de familiaridad.

### NestJS ⚖️ (la alternativa seria)

- **Ventajas:** arquitectura opinada (módulos, DI, decoradores) que estandariza
  equipos grandes; ecosistema oficial enorme (colas, microservicios, GraphQL, cron);
  documentación excelente. Puede correr sobre Fastify como motor HTTP.
- **Desventajas:** capa gruesa de abstracción y "magia" de decoradores/DI que hay que
  aprender además de Node; más boilerplate por endpoint; **se solapa con nuestra
  decisión de Clean Architecture propia** — Nest impone su propia forma de módulos y
  providers, y terminaríamos peleando contra el framework o duplicando conceptos;
  arranque y builds más pesados.
- **Veredicto:** sería la mejor opción si el equipo fuera a crecer a 8-10 backend devs
  y quisiéramos que el framework imponga la disciplina. Con un equipo chico y la
  disciplina impuesta por nuestra propia estructura de capas, Nest agrega costo sin
  agregar capacidad.

## Consecuencias

- La estructura de capas es responsabilidad nuestra (ver ADR-0007); Fastify solo
  aparece en la capa `presentation/` de cada módulo.
- Si algún día migráramos a NestJS, los casos de uso y el dominio se llevan tal cual:
  solo se reescribe la capa de presentación. Esa es exactamente la ventaja de no
  acoplar la lógica al framework.
