'use client';

/* ============================================================================
 * MEDIDAS DEL MATE TORPEDO — cotas FIJAS del prototipo
 * ----------------------------------------------------------------------------
 * El Torpedo no escala con D_ext/D_int: reproduce `Mate_torpedo.html`
 * (base Ø90, boca Ø64, alto ≈98.8 mm) con banda metálica cónica sobre el
 * hombro del cuero. La tarjeta muestra esas cotas y conserva las guías de
 * simetría del proyecto; no hay sliders de diámetro.
 * ============================================================================ */

import { Check, Ruler } from 'lucide-react';
import { useEditorStore } from '@/lib/store/editor';
import { GUIDE_COLORS, type GuideKey } from '@/lib/virola';
import { cn } from '@/lib/cn';
import { resolveProduct, isTorpedoProduct } from '@/lib/catalog';
import { torpedoDimensions } from '@/lib/torpedo-geometry';

const GUIDE_CHECKBOXES: Array<{ key: GuideKey; label: string }> = [
  { key: 'bordes', label: 'Bordes de la Banda (Boca y Brida)' },
  { key: 'centro', label: 'Línea Central de Posición' },
  { key: 'ejes', label: 'Ejes Simétricos (12h y 6h)' },
];

function fmtMm(n: number): string {
  return n.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export default function TorpedoDimensionsCard() {
  const guidesState = useEditorStore((s) => s.guidesState);
  const setGuidesState = useEditorStore((s) => s.setGuidesState);
  const mateModel = useEditorStore((s) => s.mateModel);

  const product = resolveProduct(mateModel);
  if (!isTorpedoProduct(product)) return null;
  const fixed = product.fixed;
  if (!fixed) return null;

  /* La banda de grabado es un CONO: el arte se desarrolla como una tira de
   * perímetro medio × generatriz (~254 × 19,8 mm), no como un ancho radial. */
  const dims = torpedoDimensions(product);

  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <div className="flex items-center gap-2">
        <Ruler className="h-4 w-4 text-accent" aria-hidden />
        <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-accent/80">
          Medidas fijas
        </p>
      </div>
      <h2 className="mt-1 text-base font-semibold text-foreground">Mate Torpedo</h2>
      <p className="mt-1 text-xs leading-relaxed text-muted">
        Este producto reproduce el prototipo: sus medidas no cambian con los diámetros globales.
      </p>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-line bg-surface-soft p-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-[.12em] text-muted-soft">
            Diámetro exterior
          </p>
          <p className="mt-1 text-lg font-semibold leading-none text-foreground/90">
            {fmtMm(fixed.extDiameterMm)}
            <span className="ml-1 text-[11px] font-medium text-muted-soft">mm</span>
          </p>
        </div>
        <div className="rounded-lg border border-line bg-surface-soft p-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-[.12em] text-muted-soft">
            Diámetro de la boca
          </p>
          <p className="mt-1 text-lg font-semibold leading-none text-foreground/90">
            {fmtMm(fixed.intDiameterMm)}
            <span className="ml-1 text-[11px] font-medium text-muted-soft">mm</span>
          </p>
        </div>
        <div className="rounded-lg border border-line bg-surface-soft p-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-[.12em] text-muted-soft">
            Alto total
          </p>
          <p className="mt-1 text-lg font-semibold leading-none text-foreground/90">
            {fmtMm(fixed.totalHeightMm)}
            <span className="ml-1 text-[11px] font-medium text-muted-soft">mm</span>
          </p>
        </div>
        <div className="rounded-lg border border-accent/35 bg-accent/10 p-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-[.12em] text-accent/90">
            Banda de grabado
          </p>
          <p className="mt-1 text-lg font-semibold leading-none text-accent">
            {fmtMm(fixed.engravingInnerDiameterMm)}–{fmtMm(fixed.engravingOuterDiameterMm)}
            <span className="ml-1 text-[11px] font-medium text-accent/70">mm</span>
          </p>
          <p className="mt-1 text-[10px] text-accent/70">
            tira envolvente · desarrollo {fmtMm(dims.bandEngravingCircumferenceMm)} ×{' '}
            {fmtMm(dims.bandEngravingSlantMm)} mm
          </p>
        </div>
      </div>

      {/* ---- Checkbox group de guías (R5/R6) ---- */}
      <div className="mt-3 space-y-1.5 border-t border-line pt-3">
        <p className="text-[11px] font-semibold uppercase tracking-[.12em] text-muted-soft">
          Guías de simetría
        </p>
        {GUIDE_CHECKBOXES.map(({ key, label }) => {
          const active = guidesState[key];
          return (
            <button
              key={key}
              type="button"
              role="checkbox"
              aria-checked={active}
              className="flex w-full select-none items-center gap-2 rounded-md px-1 py-1 text-left transition hover:bg-foreground/[.04]"
              onClick={() => setGuidesState({ [key]: !active })}
            >
              <span
                className={cn(
                  'inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border transition',
                  active ? 'border-accent/60 bg-accent/20' : 'border-line-strong bg-surface',
                )}
              >
                {active && <Check className="h-2.5 w-2.5 text-accent" />}
              </span>
              <span
                className="h-2 w-2 shrink-0 rounded-full ring-1 ring-black/60"
                style={{ backgroundColor: GUIDE_COLORS[key] }}
              />
              <span className={cn('text-xs', active ? 'text-foreground/90' : 'text-muted-soft')}>
                {label}
              </span>
            </button>
          );
        })}
        <p className="px-1 text-[11px] leading-relaxed text-muted-soft">
          Se guardan con el proyecto y nunca salen en los exportes ni en los enlaces.
        </p>
      </div>
    </div>
  );
}
