/* ============================================================================
 * /v/[slug]/hecho-para-vos/[linkId] — MODO CLIENTE (página SERVER, 10A + 14)
 * ----------------------------------------------------------------------------
 * Ruta canónica del enlace compartido. El linkId es la única clave de
 * resolución; el slug del taller se VALIDA contra el vigente y, si cambió
 * (o la URL llegó con mayúsculas/forma vieja), se redirige a la canónica.
 *
 *   · link inexistente ⇒ notFound() con el aviso amable del segmento;
 *   · vencido ⇒ página de vigencia con la marca del taller (el contenido
 *     JAMÁS se muestra vencido);
 *   · vigente ⇒ jsonb crudo ⇒ buildPublicView ⇒ ClientViewer (R3F no SSR).
 * ============================================================================ */

import { notFound, redirect } from 'next/navigation';
import { canonicalizeLinkId } from '@/lib/links/identity';
import { publicLinkPath } from '@/lib/links/path';
import {
  loadPublicLinkPage,
  loadPublicLinkRow,
  resolvePublicLinkWorkshopSlug,
} from '@/lib/links/public-page';
import {
  ExpiredNotice,
  UnavailableNotice,
} from '@/components/links/public-link-notices';
import ClientViewer from '@/components/links/client-viewer';

export const dynamic = 'force-dynamic'; // vigencia en vivo: cache prohibida
export const runtime = 'nodejs';

export const metadata = {
  title: 'Propuesta 3D · YunqueDeIdeas',
  robots: { index: false, follow: false },
};

export default async function PublicLinkPage({
  params,
}: {
  params: Promise<{ slug: string; linkId: string }>;
}) {
  const { slug: requestedSlug, linkId: rawLinkId } = await params;
  const linkId = canonicalizeLinkId(rawLinkId);
  if (!linkId) notFound();

  const loaded = await loadPublicLinkRow(linkId);
  if (loaded.status === 'unavailable') return <UnavailableNotice view={null} />;
  if (loaded.status === 'not-found') notFound();

  /* El slug es decorativo para resolver (manda linkId), pero canonicaliza la
   * URL: si el taller cambió de nombre —o la URL trae otra forma/case— se
   * redirige a la ruta vigente sin perder la propuesta. */
  const workshopSlug = await resolvePublicLinkWorkshopSlug(loaded.row);
  if (requestedSlug !== workshopSlug || rawLinkId !== linkId) {
    redirect(publicLinkPath(linkId, workshopSlug));
  }

  const page = await loadPublicLinkPage(loaded.row, linkId, workshopSlug);
  if (page.status === 'expired') {
    return <ExpiredNotice view={page.view} logoAllowed={page.ownerPlan !== 'free'} />; // R5: contenido jamás vencido
  }

  return (
    <ClientViewer
      view={page.view}
      expiresAt={page.expiresAt}
      initialResponse={page.initialResponse}
      legacyApproval={page.legacyApproval}
      ownerPlan={page.ownerPlan}
    />
  );
}
