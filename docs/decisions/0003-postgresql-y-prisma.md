# ADR-0003: PostgreSQL + Prisma

**Estado:** aceptada · **Fecha:** 2026-07-08

## Contexto

El dominio es fuertemente **relacional**: clientes → conversaciones → mensajes,
productos ↔ pedidos. Además necesitamos guardar payloads semiestructurados (webhooks
de WhatsApp, respuestas de Shopify) para auditoría, y a futuro probablemente búsqueda
vectorial para el catálogo (embeddings de productos).

## Decisión: PostgreSQL

| Opción | Ventajas | Desventajas | Veredicto |
| --- | --- | --- | --- |
| **PostgreSQL** (elegida) | Relacional con `JSONB` para lo semiestructurado (lo mejor de ambos mundos); transacciones sólidas; extensión `pgvector` si sumamos embeddings; disponible en todos los proveedores (Neon, Supabase, RDS, Railway) | Requiere administrar un servidor (mitigado con Docker/servicios gestionados) | ✅ |
| MySQL | Muy maduro, hosting barato | JSON menos potente que JSONB; sin equivalente maduro de pgvector; sin ventaja concreta para nosotros | ❌ Postgres domina en igualdad de condiciones |
| MongoDB | Esquema flexible, natural para "documentos de conversación" | Nuestro dominio ES relacional (joins cliente-conversación-pedido constantes); consistencia transaccional más débil; JSONB de Postgres ya cubre el caso "documento" | ❌ |
| SQLite | Cero infraestructura | Concurrencia de escritura limitada — un bot que recibe webhooks concurrentes lo sufre; migración a Postgres después es trabajo evitable | ❌ Bien para prototipos, no para esta base |

## Decisión: Prisma como ORM

| Opción | Ventajas | Desventajas | Veredicto |
| --- | --- | --- | --- |
| **Prisma** (elegida) | Tipos generados automáticamente (una query devuelve tipos exactos); migraciones declarativas versionadas (`schema.prisma` = fuente de verdad); Prisma Studio para inspeccionar datos; documentación y comunidad enormes | Motor de queries propio (menos control fino del SQL); queries muy complejas requieren `$queryRaw`; el cliente generado agrega peso | ✅ Máxima productividad con seguridad de tipos |
| Drizzle | Más liviano, más cercano al SQL, sin engine intermedio, tipos también excelentes | Migraciones y ecosistema menos maduros; más verboso para relaciones profundas; la ventaja de rendimiento no es nuestro cuello de botella (lo son las APIs externas) | ⚖️ Alternativa legítima; Prisma gana por DX de migraciones y madurez |
| TypeORM | Veterano, estilo decoradores | Mantenimiento irregular histórico, tipos poco confiables (`any` frecuentes), migraciones frágiles | ❌ |
| Knex / SQL crudo | Control total | Sin tipos generados: cada cambio de esquema puede romper queries silenciosamente | ❌ Costo de mantenimiento alto sin tipado |

## Consecuencias

- `apps/api/prisma/schema.prisma` es la fuente de verdad del esquema; toda alteración
  pasa por `prisma migrate dev` y queda versionada en `prisma/migrations/`.
- El acceso a Prisma queda **encerrado en la capa `infrastructure/`** de cada módulo
  (repositorios). El dominio no importa `@prisma/client`; si algún día cambiáramos de
  ORM, se reescriben repositorios, no reglas de negocio.
- Payloads crudos de WhatsApp se guardan en columnas `Json` (JSONB) para auditoría.
