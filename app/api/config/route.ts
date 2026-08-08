import { NextResponse } from 'next/server';

import { PROVIDER_ENV_VAR } from '@/lib/telemetry';
import { PROVIDER_KEYS } from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Which panes the server can already answer for.
 *
 * When a deployment sets provider keys in its environment, nobody visiting it
 * needs a key of their own — but the UI had no way to know that, so every
 * visitor was still told to go and get one. This reports presence only: a
 * boolean per provider, never the key or any part of it.
 */
export function GET() {
  const serverKeys = PROVIDER_KEYS.filter((p) =>
    Boolean(process.env[PROVIDER_ENV_VAR[p]]?.trim()),
  );

  return NextResponse.json(
    { serverKeys },
    // Deployment-level config; safe to hold briefly, and it keeps the modal
    // from re-asking on every open.
    { headers: { 'Cache-Control': 'private, max-age=60' } },
  );
}
