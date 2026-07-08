import { PrismaClient } from '@prisma/client';

/**
 * Singleton de PrismaClient. Prisma abre su pool de conexiones de
 * forma perezosa (en la primera query), por lo que importar este
 * módulo no requiere que la base de datos esté disponible.
 */
let client: PrismaClient | undefined;

export function getPrismaClient(): PrismaClient {
  client ??= new PrismaClient();
  return client;
}

export async function disconnectPrisma(): Promise<void> {
  await client?.$disconnect();
  client = undefined;
}
