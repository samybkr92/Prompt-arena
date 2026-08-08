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
    const message = err instanceof Error ? err.message : 'Could not reach the vault';
    return NextResponse.json({ available: false, message });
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
    const existing = await prisma.keyVault.findUnique({
      where: { email },
      select: { verifier: true },
    });

    // First write claims the address; later ones must prove the passphrase, so
    // a stranger cannot overwrite someone's keys by guessing their email.
    if (existing && existing.verifier !== verifier) {
      return NextResponse.json(
        { error: 'That passphrase does not match the one this email was saved with.' },
        { status: 403 },
      );
    }

    await prisma.keyVault.upsert({
      where: { email },
      create: { email, verifier, salt, ciphertext, iv },
      update: { verifier, salt, ciphertext, iv },
    });

    return NextResponse.json({ available: true, saved: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Could not save';
    return NextResponse.json({ available: false, message }, { status: 500 });
  }
}
