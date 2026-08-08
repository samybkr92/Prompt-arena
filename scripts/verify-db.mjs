/**
 * Confirms the database is actually reachable and the tables exist.
 *
 * `prisma db push` reports success even when it has only talked to a pooler,
 * and Supabase hands out several connection strings that fail in different
 * ways — so this checks the thing that matters: that every table the app
 * queries can be read through the exact URL the app will use.
 */
import { PrismaClient } from '@prisma/client';

const url = process.env.DATABASE_URL?.trim();

if (!url) {
  console.error('\n✗ DATABASE_URL is not set.\n  Add it to .env, then run this again.\n');
  process.exit(1);
}

// Never print the password back out.
const redacted = url.replace(/:\/\/([^:]+):[^@]+@/, '://$1:••••••@');
console.log(`\nConnecting to ${redacted}`);

const prisma = new PrismaClient();

try {
  const [vaults, sessions] = await Promise.all([
    prisma.keyVault.count(),
    prisma.promptSession.count(),
  ]);

  console.log(`✓ KeyVault reachable       (${vaults} saved vault${vaults === 1 ? '' : 's'})`);
  console.log(`✓ PromptSession reachable  (${sessions} run${sessions === 1 ? '' : 's'})`);
  console.log('\nKey sync and run history are both live.\n');
} catch (err) {
  const message = err instanceof Error ? err.message : String(err);
  // Prisma prefixes its messages with blank lines, so take the first line
  // that actually says something.
  const summary = message.split('\n').map((l) => l.trim()).find(Boolean) ?? 'Connection failed';
  console.error(`\n✗ ${summary}`);

  if (/does not exist|P2021|relation/i.test(message)) {
    console.error('\n  The tables are missing. Run:  npm run db:push\n');
  } else if (/Can't reach|P1001|ENOTFOUND|timeout/i.test(message)) {
    console.error(
      '\n  Could not reach the server. On Supabase use the **Session pooler** string\n' +
        '  (port 5432, host contains "pooler") — the direct db.<ref>.supabase.co host\n' +
        '  is IPv6-only and unreachable from most networks.\n',
    );
  } else if (/password authentication|P1000/i.test(message)) {
    console.error(
      '\n  Password rejected. If it contains @ : / ? # or &, URL-encode it\n' +
        '  (@ becomes %40, # becomes %23).\n',
    );
  }
  process.exit(1);
} finally {
  await prisma.$disconnect();
}
