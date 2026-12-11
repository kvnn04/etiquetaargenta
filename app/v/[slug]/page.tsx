/* ============================================================================
 * /v/[slug] — COMPATIBILIDAD CON EL ENLACE LEGADO
 * ----------------------------------------------------------------------------
 * Los links ya compartidos con el formato viejo `/v/{linkId}` NO se rompen:
 * se resuelve el linkId, se lee el slug VIGENTE del taller y se redirige a la
 * ruta canónica `/v/{taller}/hecho-para-vos/{linkId}`.
 *
 * Si el taller cambió su nombre comercial, el slug guardado también cambió:
 * este redirect es el que mantiene válidos todos los enlaces viejos.
 * ============================================================================ */

import { notFound, redirect } from 'next/navigation';
import { canonicalizeLinkId } from '@/lib/links/identity';
import { publicLinkPath } from '@/lib/links/path';
import {
  loadPublicLinkRow,
  resolvePublicLinkWorkshopSlug,
} from '@/lib/links/public-page';
import { UnavailableNotice } from '@/components/links/public-link-notices';

export const dynamic = 'force-dynamic'; // vigencia/slug en vivo: cache prohibida
export const runtime = 'nodejs';

export const metadata = {
  title: 'Propuesta 3D · YunqueDeIdeas',
  robots: { index: false, follow: false },
};

export default async function LegacyPublicLinkPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug: raw } = await params;
  const linkId = canonicalizeLinkId(raw); // R2: canónico/case-insensitive; raro ⇒ null
  if (!linkId) notFound();

  const loaded = await loadPublicLinkRow(linkId);
  if (loaded.status === 'unavailable') return <UnavailableNotice view={null} />;
  if (loaded.status === 'not-found') notFound();

  const workshopSlug = await resolvePublicLinkWorkshopSlug(loaded.row);
  redirect(publicLinkPath(linkId, workshopSlug));
}
