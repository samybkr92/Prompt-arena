import { PrismaClient } from '@prisma/client';

/**
 * Prisma singleton, constructed lazily.
 *
 * Deliberately not built at module load: `new PrismaClient()` throws when
 * `DATABASE_URL` is unset, and history is an optional feature — importing this
 * module must never be what takes the app down on a deployment without a
 * database. Callers gate on `isDatabaseConfigured()` first, so the client is
 * only ever constructed when a URL actually exists.
 *
 * The global cache exists because Next.js dev re-evaluates modules on every hot
 * reload, which would otherwise leak a connection pool each time.
 */
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

export const isDatabaseConfigured = () => Boolean(process.env.DATABASE_URL);

export function getPrisma(): PrismaClient {
  if (globalForPrisma.prisma) return globalForPrisma.prisma;

  const client = new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

  if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = client;
  return client;
}
