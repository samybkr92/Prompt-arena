/**
 * Writes DATABASE_URL from a raw password, encoding it correctly.
 *
 * A Postgres URL is a URL, so a password containing @ : / ? # [ ] or & has to
 * be percent-encoded or it is parsed as part of the host. Pasting a generated
 * password straight in is the most common way this breaks — and it fails as
 * "can't reach the server", which points at the wrong thing entirely.
 *
 * Usage:  node scripts/set-db-url.mjs 'your-raw-password'
 *
 * Quote the password in single quotes so the shell does not touch it. The
 * password is read from argv only, never echoed back.
 */
import { readFileSync, writeFileSync, existsSync } from 'fs';

const PROJECT_REF = 'ymnvcavqvwvfpihxtooa';
const HOST = 'aws-1-eu-west-1.pooler.supabase.com';

const raw = process.argv[2];

if (!raw) {
  console.error("\nUsage: node scripts/set-db-url.mjs 'your-raw-password'\n");
  process.exit(1);
}

const url = `postgresql://postgres.${PROJECT_REF}:${encodeURIComponent(raw)}@${HOST}:5432/postgres`;

const existing = existsSync('.env') ? readFileSync('.env', 'utf8').split('\n') : [];
const kept = existing.filter((l) => !l.startsWith('DATABASE_URL='));
writeFileSync('.env', [...kept.filter(Boolean), `DATABASE_URL="${url}"`].join('\n') + '\n');

const specials = [...new Set(raw.replace(/[A-Za-z0-9]/g, ''))];
console.log(`\n✓ DATABASE_URL written  (${raw.length} chars, host ${HOST})`);
console.log(
  specials.length
    ? `  Encoded these characters: ${specials.join(' ')}`
    : '  Password is alphanumeric — nothing needed encoding.',
);
console.log('\nNow run:  npm run db:verify\n');
