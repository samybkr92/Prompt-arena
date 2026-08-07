import { NextRequest, NextResponse } from 'next/server';

import { getPrisma, isDatabaseConfigured } from '@/lib/prisma';
import type { StoredSession } from '@/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DB_DISABLED = {
  sessions: [] as StoredSession[],
  available: false,
  message: 'History is disabled — set DATABASE_URL and run `npm run db:push` to enable it.',
};

/** GET /api/sessions?limit=25 — most recent benchmark runs with their outputs. */
export async function GET(req: NextRequest) {
  if (!isDatabaseConfigured()) return NextResponse.json(DB_DISABLED);

  const limitParam = Number(req.nextUrl.searchParams.get('limit'));
  const take = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 100) : 25;

  try {
    const sessions = await getPrisma().promptSession.findMany({
      orderBy: { createdAt: 'desc' },
      take,
      include: {
        responses: { orderBy: { createdAt: 'asc' } },
      },
    });

    return NextResponse.json({ sessions, available: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load history';
    return NextResponse.json({ sessions: [], available: false, message }, { status: 200 });
  }
}

/** DELETE /api/sessions?id=<uuid> — drops a run and its responses (cascade). */
export async function DELETE(req: NextRequest) {
  if (!isDatabaseConfigured()) {
    return NextResponse.json({ error: 'No database configured.' }, { status: 400 });
  }

  const id = req.nextUrl.searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Missing `id`.' }, { status: 400 });

  try {
    await getPrisma().promptSession.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Delete failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
