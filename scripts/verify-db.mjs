/**
 * Confirms the database is actually reachable and the tables exist.
 *
 * `prisma db push` reports success even when it has only talked to a pooler,
 * and Supabase hands out several connection strings that fail in different
 * ways — so this checks the thing that matters: that every table the app
 * queries can be read through the exact URL the app will use.
 */
import { PrismaClient } from '@prisma/client';

// Same order the app uses — Vercel's Supabase integration sets
// POSTGRES_PRISMA_URL rather than DATABASE_URL.
const url = ['DATABASE_URL', 'POSTGRES_PRISMA_URL', 'POSTGRES_URL']
  .map((n) => process.env[n]?.trim())
  .find(Boolean);

if (!url) {
  console.error(
    '\n✗ No database URL found.\n' +
      '  Checked DATABASE_URL, POSTGRES_PRISMA_URL, POSTGRES_URL.\n' +
      '  Add one to .env, then run this again.\n',
  );
  process.exit(1);
}

// Never print the password back out.
const redacted = url.replace(/:\/\/([^:]+):[^@]+@/, '://$1:••••••@');
console.log(`\nConnecting to ${redacted}`);

const prisma = new PrismaClient({ datasources: { db: { url } } });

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

  // Order matters: a bad password can surface as a connection error on a cold
  // first attempt, so authentication is tested before reachability — checking
  // the other way round reports "server unreachable" for what is really a
  // wrong password, and sends you chasing the network instead of the credential.
  if (/Authentication failed|password authentication|P1000/i.test(message)) {
    console.error(
      '\n  The password is wrong — the server was reached and rejected it.\n\n' +
        '  Supabase → Settings → Database → Reset database password, copy it from\n' +
        '  the reveal box (it is shown only once), then run:\n\n' +
        "    node scripts/set-db-url.mjs 'THE-PASSWORD'\n\n" +
        '  Any characters are fine — that script percent-encodes them.\n',
    );
  } else if (/does not exist|P2021|relation/i.test(message)) {
    console.error('\n  The tables are missing. Run:  npm run db:push\n');
  } else if (/Can't reach|P1001|ENOTFOUND|timeout/i.test(message)) {
    console.error(
      '\n  Could not reach the server. On Supabase use the **Session pooler** string\n' +
        '  (port 5432, host contains "pooler") — the direct db.<ref>.supabase.co host\n' +
        '  is IPv6-only and unreachable from most networks.\n\n' +
        '  If this is the first attempt after an idle period, run it once more:\n' +
        '  a cold pooler can refuse the first connection.\n',
    );
  }

  process.exit(1);
} finally {
  await prisma.$disconnect();
}
