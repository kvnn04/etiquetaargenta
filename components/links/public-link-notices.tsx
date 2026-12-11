/* ============================================================================
 * AVISOS AMABLES DEL VISOR PÚBLICO — server components
 * ----------------------------------------------------------------------------
 * Páginas de §4/§6: limpias, con marca, sin pantallas de error técnica.
 * Las comparten la ruta canónica y la legacy.
 * ============================================================================ */

import type { ReactNode } from 'react';
import { BRAND_FALLBACK_TITLE } from '@/lib/brand';
import type { PublicLinkView } from '@/lib/links/view-shape';

export function WorkshopMark({
  view,
  large,
  logoAllowed = true,
}: {
  view: PublicLinkView | null;
  large?: boolean;
  /** Plan FREE del dueño ⇒ branding neutral: se oculta solo el logo subido. */
  logoAllowed?: boolean;
}) {
  const name = view?.workshop.name ?? BRAND_FALLBACK_TITLE;
  return (
    <div className="flex items-center gap-2.5">
      {logoAllowed && view?.workshop.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={view.workshop.logoUrl}
          alt=""
          className={`${large ? 'size-12' : 'size-9'} rounded-lg object-cover`}
        />
      ) : (
        <span
          className={`${large ? 'size-12 text-sm' : 'size-9 text-[11px]'} flex items-center justify-center rounded-lg bg-accent/20 font-bold text-accent`}
        >
          {name
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase() ?? '')
            .join('') || 'YI'}
        </span>
      )}
      <p className="text-xs font-bold text-foreground/90">{name}</p>
    </div>
  );
}

function FriendlyShell({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 py-10">
      <div className="max-w-sm space-y-4 text-center">{children}</div>
    </main>
  );
}

/** R5: vencido — marca del taller + CTA de contacto (si hay número vía wa.me). */
export function ExpiredNotice({
  view,
  logoAllowed = true,
}: {
  view: PublicLinkView;
  /** Plan FREE del dueño ⇒ sin logo subido (nombre e iniciales se mantienen). */
  logoAllowed?: boolean;
}) {
  const digits =
    view.workshop.whatsapp && view.workshop.whatsapp.length >= 6
      ? view.workshop.whatsapp
      : null;
  const label = view.workshop.name || BRAND_FALLBACK_TITLE;
  return (
    <FriendlyShell>
      <div className="flex flex-col items-center gap-3">
        <WorkshopMark view={view} large logoAllowed={logoAllowed} />
      </div>
      <h1 className="text-sm font-bold text-foreground">Esta propuesta finalizó su vigencia</h1>
      <p className="text-xs leading-relaxed text-muted">
        Las propuestas 3D quedan disponibles 48 horas. Si querés volver a ver tus opciones, pedí a{' '}
        {label} un enlace actualizado.
      </p>
      {digits ? (
        <a
          href={`https://wa.me/${digits}?text=${encodeURIComponent(
            `¡Hola! Consulto por la propuesta 3D de mi mate personalizado (${label}).`,
          )}`}
          target="_blank"
          rel="noreferrer"
          className="inline-block rounded-full border border-accent/40 bg-accent/10 px-4 py-2 text-xs font-semibold text-accent transition hover:border-accent/60 hover:bg-accent/15"
        >
          Contactar al taller por WhatsApp
        </a>
      ) : (
        <p className="text-[11px] leading-relaxed text-muted-soft">
          Ponete en contacto con el taller para recibir una propuesta nueva.
        </p>
      )}
    </FriendlyShell>
  );
}

/** Error transitorio de BD (503-honesto, con el mismo tono amable). */
export function UnavailableNotice({ view }: { view: PublicLinkView | null }) {
  return (
    <FriendlyShell>
      <WorkshopMark view={view} />
      <h1 className="text-sm font-bold text-foreground">La propuesta no se puede leer ahora</h1>
      <p className="text-xs leading-relaxed text-muted">
        Es un problema nuestro, no tuyo. Probá de nuevo en un momento o pedile al taller el enlace
        otra vez.
      </p>
    </FriendlyShell>
  );
}
