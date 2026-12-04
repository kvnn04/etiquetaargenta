import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { canonicalizeLinkId } from '@/lib/links/identity';
import { normalizeLinkTitle } from '@/lib/links/title';

/* ============================================================================
 * PATCH /api/links/[linkId]/title — nombre propio de UNA versión
 * ----------------------------------------------------------------------------
 * · Cada link tiene su título, independiente del proyecto y de las demás
 *   versiones. Editarlo NO toca `projects.title` ni el payload congelado.
 * · `links` no tiene policy de UPDATE para authenticated (R1): la escritura
 *   va con service-role y SIEMPRE filtrada por `user_id` (ownership).
 * · Un link ajeno/inexistente responde 404 sin revelar cuál fue el caso.
 * ============================================================================ */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ linkId: string }> },
) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'AUTH_REQUIRED' }, { status: 401 });
  }

  const { linkId: rawLinkId } = await params;
  const linkId = canonicalizeLinkId(rawLinkId);
  if (!linkId) {
    return NextResponse.json({ error: 'BAD_REQUEST', reason: 'link_id' }, { status: 400 });
  }

  const body = (await request.json().catch(() => null)) as { title?: unknown } | null;
  const title = normalizeLinkTitle(body?.title);
  if (!title) {
    return NextResponse.json({ error: 'BAD_REQUEST', reason: 'title' }, { status: 400 });
  }

  const service = createSupabaseServiceClient();
  const updated = await service
    .from('links')
    .update({ title })
    .eq('link_id', linkId)
    .eq('user_id', user.id)
    .select('link_id, title')
    .maybeSingle<{ link_id: string; title: string }>();

  if (updated.error) {
    console.error('[link title update]:', updated.error.message);
    return NextResponse.json({ error: 'LINK_UNAVAILABLE' }, { status: 503 });
  }
  if (!updated.data) {
    return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });
  }

  return NextResponse.json({
    ok: true as const,
    linkId: updated.data.link_id,
    title: updated.data.title,
  });
}
