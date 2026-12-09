import Link from 'next/link';
import {
  LEGAL_ATTENTION_AREA,
  LEGAL_ENTITY,
  LEGAL_LINKS,
  legalIdentityMissing,
} from '@/lib/legal/config';

/* ============================================================================
 * BLOQUE DE IDENTIDAD DEL PROVEEDOR — posición 12 (R13.1 + §3.2/§3.3)
 * ----------------------------------------------------------------------------
 * Server component. Los datos salen de LEGAL_ENTITY_* / LEGAL_* (Q1): si falta
 * alguno, NO se inventa: se declara visiblemente qué falta completar antes del
 * go-live. La página sigue siendo navegable y el canal de formularios funciona.
 * ============================================================================ */

export default function LegalIdentity({ compact = false }: { compact?: boolean }) {
  const missing = legalIdentityMissing();
  const hasPhone = Boolean(LEGAL_ENTITY.phone || LEGAL_ENTITY.whatsapp);

  return (
    <section
      aria-labelledby="identidad-proveedor"
      className={`not-prose rounded-xl border border-line bg-panel/70 ${
        compact ? 'p-3.5' : 'p-4 sm:p-5'
      }`}
    >
      <h2
        id="identidad-proveedor"
        className="text-[11px] font-semibold uppercase tracking-[.18em] text-accent"
      >
        Identidad del proveedor
      </h2>

      <dl className="mt-3 grid gap-x-6 gap-y-2.5 text-xs sm:grid-cols-2">
        <div>
          <dt className="text-[11px] uppercase tracking-[.1em] text-muted-soft">Nombre comercial</dt>
          <dd className="mt-0.5 text-foreground/90">{LEGAL_ENTITY.name}</dd>
        </div>
        {LEGAL_ENTITY.legalName && (
          <div>
            <dt className="text-[11px] uppercase tracking-[.1em] text-muted-soft">Razón social</dt>
            <dd className="mt-0.5 text-foreground/90">{LEGAL_ENTITY.legalName}</dd>
          </div>
        )}
        {LEGAL_ENTITY.cuit && (
          <div>
            <dt className="text-[11px] uppercase tracking-[.1em] text-muted-soft">CUIT</dt>
            <dd className="mt-0.5 font-mono text-foreground/90">{LEGAL_ENTITY.cuit}</dd>
          </div>
        )}
        {LEGAL_ENTITY.taxCondition && (
          <div>
            <dt className="text-[11px] uppercase tracking-[.1em] text-muted-soft">
              Condición fiscal
            </dt>
            <dd className="mt-0.5 text-foreground/90">{LEGAL_ENTITY.taxCondition}</dd>
          </div>
        )}
        {LEGAL_ENTITY.address && (
          <div className="sm:col-span-2">
            <dt className="text-[11px] uppercase tracking-[.1em] text-muted-soft">Domicilio legal</dt>
            <dd className="mt-0.5 text-foreground/90">{LEGAL_ENTITY.address}</dd>
          </div>
        )}
        <div>
          <dt className="text-[11px] uppercase tracking-[.1em] text-muted-soft">Atención</dt>
          <dd className="mt-0.5 text-foreground/90">
            {LEGAL_ATTENTION_AREA}
            <br />
            {LEGAL_ENTITY.hours}
          </dd>
        </div>
        <div>
          <dt className="text-[11px] uppercase tracking-[.1em] text-muted-soft">Canal</dt>
          <dd className="mt-0.5 space-y-1 text-foreground/90">
            {LEGAL_ENTITY.email ? (
              <a className="underline decoration-accent/40 underline-offset-2 hover:text-accent" href={`mailto:${LEGAL_ENTITY.email}`}>
                {LEGAL_ENTITY.email}
              </a>
            ) : (
              <span>
                Formularios de{' '}
                <Link className="underline decoration-accent/40 underline-offset-2 hover:text-accent" href={LEGAL_LINKS.withdrawal}>
                  arrepentimiento
                </Link>{' '}
                y{' '}
                <Link className="underline decoration-accent/40 underline-offset-2 hover:text-accent" href={LEGAL_LINKS.privacyRights}>
                  derechos de datos
                </Link>
                .
              </span>
            )}
            {LEGAL_ENTITY.phone && (
              <span className="block">
                Teléfono: <span className="font-mono">{LEGAL_ENTITY.phone}</span>
              </span>
            )}
            {LEGAL_ENTITY.whatsapp && (
              <span className="block">
                WhatsApp: <span className="font-mono">{LEGAL_ENTITY.whatsapp}</span>
              </span>
            )}
            {!hasPhone && (
              <span className="block text-[11px] text-muted-soft">
                Atención electrónica por email y formularios.
              </span>
            )}
          </dd>
        </div>
      </dl>

      {missing.length > 0 && (
        <p
          role="status"
          className="mt-3 rounded-lg border border-warning/35 bg-warning/10 px-3 py-2 text-[11px] leading-relaxed text-warning"
        >
          Estamos completando los datos del proveedor. Mientras tanto, podés contactarnos desde
          los formularios de arrepentimiento o de derechos de datos.
        </p>
      )}
    </section>
  );
}
