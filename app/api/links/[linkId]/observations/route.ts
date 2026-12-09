import { NextResponse, type NextRequest } from 'next/server';
import { canonicalizeLinkId } from '@/lib/links/identity';
import {
  isLinkChannel,
  normalizeObservation,
  observationLength,
} from '@/lib/links/responses';
import { registerObservation } from '@/lib/links/response-service';

/* ============================================================================
 * POST /api/links/[linkId]/observations — OBSERVACIÓN DEL CLIENTE (pos 14)
 * ÚNICA FUENTE: spec_decision_y_observaciones_del_cliente.md §6.2 + R14.4
 * ----------------------------------------------------------------------------
 * PÚBLICA SIN SESIÓN. Escribe UN comentario por link (1..300 code points) y
 * marca el proyecto como `con_observaciones`. El visor nuevo siempre manda
 * `email`; se conserva `whatsapp` para clientes legacy. Si ya existe, la RPC
 * solo acepta el mismo texto/canal (idempotente) o el fallback email→WhatsApp
 * cuando el email no salió. Después de aprobar, la RPC bloquea comentarios
 * nuevos para no bajar el proyecto de `aprobado`.
 * ============================================================================ */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ linkId: string }> },
) {
  const { linkId: rawLinkId } = await params;
  const linkId = canonicalizeLinkId(rawLinkId);
  if (!linkId) {
    return NextResponse.json({ error: 'BAD_REQUEST', reason: 'link_id' }, { status: 400 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const normalized = normalizeObservation(body?.message);
  if (!normalized.ok) {
    return NextResponse.json({ error: 'BAD_REQUEST', reason: 'observation' }, { status: 400 });
  }
  if (!isLinkChannel(body?.channel)) {
    return NextResponse.json({ error: 'BAD_REQUEST', reason: 'channel' }, { status: 400 });
  }

  const result = await registerObservation({
    linkId,
    message: normalized.text,
    channel: body.channel,
    userAgent: request.headers.get('user-agent'),
    origin: request.nextUrl.origin,
  });

  if (result.status === 200) {
    console.log(
      '[link observation QA registro]',
      JSON.stringify({
        artifact: 'observation',
        linkId,
        channel: body.channel,
        observationLength: observationLength(normalized.text),
        at: new Date().toISOString(),
      }),
    );
  }

  return NextResponse.json(result.body, { status: result.status });
}
