'use client';

/* ============================================================================
 * GUÍAS DEL MATE TORPEDO — el prototipo tiene cotas FIJAS y no escala con
 * D_ext/D_int, así que no hay sliders de diámetro. La tarjeta muestra solo las
 * guías de simetría del proyecto; las medidas fijas ya no se muestran.
 * ============================================================================ */

import { Check, Ruler } from 'lucide-react';
import { useEditorStore } from '@/lib/store/editor';
import { GUIDE_COLORS, type GuideKey } from '@/lib/virola';
import { cn } from '@/lib/cn';
import { resolveProduct, isTorpedoProduct } from '@/lib/catalog';

const GUIDE_CHECKBOXES: Array<{ key: GuideKey; label: string }> = [
  { key: 'bordes', label: 'Bordes de la Banda (Boca y Brida)' },
  { key: 'centro', label: 'Línea Central de Posición' },
  { key: 'ejes', label: 'Ejes Simétricos (12h y 6h)' },
];

export default function TorpedoDimensionsCard() {
  const guidesState = useEditorStore((s) => s.guidesState);
  const setGuidesState = useEditorStore((s) => s.setGuidesState);
  const mateModel = useEditorStore((s) => s.mateModel);

  const product = resolveProduct(mateModel);
  if (!isTorpedoProduct(product)) return null;

  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <div className="flex items-center gap-2">
        <Ruler className="h-4 w-4 text-accent" aria-hidden />
        <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-accent/80">
          Guías de simetría
        </p>
      </div>

      <div className="mt-3 space-y-1.5">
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
        <p className="px-1 pt-1.5 text-[11px] leading-relaxed text-muted-soft">
          Se guardan con el proyecto y nunca salen en los exportes ni en los enlaces.
        </p>
      </div>
    </div>
  );
}
