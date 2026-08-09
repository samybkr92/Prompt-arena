/**
 * Enables row-level security on every table.
 *
 * Supabase publishes the `public` schema through PostgREST, reachable with the
 * project's anon key — a key that is meant to be public and shipped to
 * browsers. With RLS off, that endpoint will read and write these tables to
 * anyone who has it: prompts and outputs in `PromptSession`/`ModelResponse`,
 * and in `KeyVault` the ability to overwrite or delete someone's saved keys.
 * The ciphertext itself stays unreadable without the passphrase, but
 * destroying it does not require reading it.
 *
 * Enabling RLS with no policies denies that path completely. The app is
 * unaffected: it connects over Postgres as the table owner, and an owner
 * bypasses RLS unless FORCE ROW LEVEL SECURITY is also set — which it is not.
 * So PostgREST gets nothing while Prisma keeps full access.
 *
 * Safe to re-run; ENABLE on an already-enabled table is a no-op.
 */
import { PrismaClient } from '@prisma/client';

const url = ['DATABASE_URL', 'POSTGRES_PRISMA_URL', 'POSTGRES_URL']
  .map((n) => process.env[n]?.trim())
  .find(Boolean);

if (!url) {
  console.error('\n✗ No database URL found. Add DATABASE_URL to .env.\n');
  process.exit(1);
}

const TABLES = ['KeyVault', 'User', 'PromptSession', 'ModelResponse'];

const prisma = new PrismaClient({ datasources: { db: { url } } });

try {
  for (const table of TABLES) {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE public."${table}" ENABLE ROW LEVEL SECURITY;`,
    );
    console.log(`✓ RLS enabled on public."${table}"`);
  }

  // Confirm from the catalogue rather than trusting the statements above.
  const rows = await prisma.$queryRawUnsafe(
    `SELECT c.relname AS table_name, c.relrowsecurity AS rls
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind = 'r'
      ORDER BY c.relname;`,
  );

  console.log('\nVerified from pg_class:');
  let allOn = true;
  for (const r of rows) {
    console.log(`  ${r.rls ? '✓' : '✗'} ${r.table_name}: RLS ${r.rls ? 'on' : 'OFF'}`);
    if (!r.rls) allOn = false;
  }

  console.log(
    allOn
      ? '\nEvery table is protected. The app is unaffected — it connects as the owner.\n'
      : '\n✗ Some tables are still unprotected.\n',
  );
  process.exit(allOn ? 0 : 1);
} catch (err) {
  const raw = err instanceof Error ? err.message : String(err);
  const summary = raw.split('\n').map((l) => l.trim()).find(Boolean) ?? 'Failed';
  console.error(`\n✗ ${summary}`);
  process.exit(1);
} finally {
  await prisma.$disconnect();
}
