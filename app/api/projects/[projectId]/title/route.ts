import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isProjectId } from '@/lib/projects/persistence';
import { normalizeProjectTitle } from '@/lib/projects/title';

/* ============================================================================
 * PATCH /api/projects/[projectId]/title — título editable del proyecto
 * ----------------------------------------------------------------------------
 * El dueño puede renombrar cualquier proyecto propio (incluso uno cuyo respaldo
 * editable ya se limpió: el título es parte del registro histórico). La RLS de
 * `projects` ya limita a `auth.uid()`, y además se filtra `user_id` de forma
 * explícita. No se toca `state` ni los links.
 * ============================================================================ */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ projectId: string }> },
) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'AUTH_REQUIRED' }, { status: 401 });
  }

  const { projectId } = await params;
  if (!isProjectId(projectId)) {
    return NextResponse.json({ error: 'BAD_REQUEST', reason: 'project_id' }, { status: 400 });
  }

  const body = (await request.json().catch(() => null)) as { title?: unknown } | null;
  const title = normalizeProjectTitle(body?.title);
  if (!title) {
    return NextResponse.json({ error: 'BAD_REQUEST', reason: 'title' }, { status: 400 });
  }

  const updated = await supabase
    .from('projects')
    .update({ title })
    .eq('id', projectId)
    .eq('user_id', user.id)
    .select('id, title')
    .maybeSingle<{ id: string; title: string }>();

  if (updated.error) {
    console.error('[project title update]:', updated.error.message);
    return NextResponse.json({ error: 'PROJECT_UNAVAILABLE' }, { status: 503 });
  }
  if (!updated.data) {
    return NextResponse.json({ error: 'PROJECT_NOT_FOUND' }, { status: 404 });
  }

  return NextResponse.json({ ok: true as const, id: updated.data.id, title: updated.data.title });
}
