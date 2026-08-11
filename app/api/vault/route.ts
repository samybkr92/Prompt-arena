import { NextRequest, NextResponse } from 'next/server';

import { getPrisma, isDatabaseConfigured } from '@/lib/prisma';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Encrypted key sync.
 *
 * This route stores and returns opaque ciphertext. It cannot decrypt anything
 * it holds: the passphrase never leaves the browser, and the AES key is
 * derived there (see lib/vaultCrypto.ts). The `verifier` is a separate
 * derivation from the same passphrase, used only to prove ownership on write.
 *
 * That means a read is deliberately unauthenticated — handing back ciphertext
 * to someone without the passphrase gives them nothing, and requiring a
 * verifier to read would let an attacker probe passphrases against this route
 * instead of failing locally at the AES-GCM integrity check.
 */

const DISABLED = {
  available: false,
  message: 'Key sync is disabled — set DATABASE_URL and run `npm run db:push` to enable it.',
};

/**
 * A message safe to put on screen.
 *
 * Prisma's errors carry the failing query, server paths and source excerpts —
 * one of them was rendered verbatim in the sign-in dialog. This keeps the
 * cause and drops everything else.
 */
function friendly(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/Can't reach|P1001|ENOTFOUND|timeout/i.test(raw)) {
    return 'Could not reach the database. It may be waking up — try again in a moment.';
  }
  if (/Authentication failed|P1000/i.test(raw)) return 'The database rejected its credentials.';
  if (/does not exist|P2021/i.test(raw)) return 'The accounts table is missing on this deployment.';
  return 'Something went wrong reaching the vault. Try again.';
}

const normalise = (email: unknown) =>
  typeof email === 'string' ? email.trim().toLowerCase() : '';

/** GET /api/vault?email=… — the sealed blob, if one exists. */
export async function GET(req: NextRequest) {
  if (!isDatabaseConfigured()) return NextResponse.json(DISABLED);

  const email = normalise(req.nextUrl.searchParams.get('email'));
  if (!email) return NextResponse.json({ available: true, found: false });

  try {
    const vault = await getPrisma().keyVault.findUnique({
      where: { email },
      select: { ciphertext: true, iv: true, updatedAt: true },
    });

    return NextResponse.json(
      vault ? { available: true, found: true, ...vault } : { available: true, found: false },
    );
  } catch (err) {
    return NextResponse.json({ available: false, message: friendly(err) });
  }
}

/** PUT /api/vault — create or replace, gated on the verifier. */
export async function PUT(req: NextRequest) {
  if (!isDatabaseConfigured()) return NextResponse.json(DISABLED, { status: 503 });

  const body = (await req.json().catch(() => null)) as {
    email?: string;
    verifier?: string;
    salt?: string;
    ciphertext?: string;
    iv?: string;
  } | null;

  const email = normalise(body?.email);
  const { verifier, salt, ciphertext, iv } = body ?? {};

  if (!email || !verifier || !salt || !ciphertext || !iv) {
    return NextResponse.json({ error: 'Incomplete payload.' }, { status: 400 });
  }

  try {
    const prisma = getPrisma();

    /*
      One statement in the common case.
      
      This previously read the row, compared the verifier, then upserted —
      two round trips per save, and with keys syncing automatically that was
      enough to saturate the pooler and time out. `updateMany` filters on the
      verifier in the same query, so an existing owner is a single write; the
      extra lookups happen only when it does not match, which is rare.
    */
    const updated = await prisma.keyVault.updateMany({
      where: { email, verifier },
      data: { salt, ciphertext, iv },
    });

    if (updated.count === 0) {
      const existing = await prisma.keyVault.findUnique({
        where: { email },
        select: { id: true },
      });

      // Present but not updated means the verifier did not match, so a
      // stranger cannot overwrite someone's keys by guessing their email.
      if (existing) {
        return NextResponse.json(
          { error: 'That passphrase does not match the one this email was saved with.' },
          { status: 403 },
        );
      }

      await prisma.keyVault.create({ data: { email, verifier, salt, ciphertext, iv } });
    }

    return NextResponse.json({ available: true, saved: true });
  } catch (err) {
    return NextResponse.json({ available: false, message: friendly(err) }, { status: 500 });
  }
}
