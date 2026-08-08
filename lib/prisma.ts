import { PrismaClient } from '@prisma/client';

/**
 * Prisma singleton, constructed lazily.
 *
 * Deliberately not built at module load: `new PrismaClient()` throws when no
 * connection URL is set, and the database is an optional feature — importing
 * this module must never be what takes the app down on a deployment without
 * one. Callers gate on `isDatabaseConfigured()` first, so the client is only
 * ever constructed when a URL actually exists.
 *
 * The global cache exists because Next.js dev re-evaluates modules on every hot
 * reload, which would otherwise leak a connection pool each time.
 */
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

/**
 * Where the connection URL may live, in order of preference.
 *
 * Vercel's Supabase integration provisions its own names and never sets
 * `DATABASE_URL`, so a project wired up through it looked unconfigured and the
 * database features silently stayed off. `POSTGRES_PRISMA_URL` is the one that
 * integration intends for Prisma — already pooled — with `POSTGRES_URL` as the
 * generic fallback. An explicit `DATABASE_URL` still wins, so local setups and
 * other hosts are unaffected.
 */
const URL_ENV_VARS = ['DATABASE_URL', 'POSTGRES_PRISMA_URL', 'POSTGRES_URL'] as const;

export function databaseUrl(): string | undefined {
  for (const name of URL_ENV_VARS) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return undefined;
}

export const isDatabaseConfigured = () => Boolean(databaseUrl());

export function getPrisma(): PrismaClient {
  if (globalForPrisma.prisma) return globalForPrisma.prisma;

  const client = new PrismaClient({
    // Passed explicitly rather than left to the schema's `env("DATABASE_URL")`,
    // which cannot express the fallback above.
    datasources: { db: { url: databaseUrl() } },
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

  if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = client;
  return client;
}
