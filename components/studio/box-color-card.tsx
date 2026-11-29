'use client';

/* ============================================================================
 * MATERIALES DE LA CAJA — color de cartón + tinte del estampado
 * ----------------------------------------------------------------------------
 * La caja no usa la paleta de cuerpos/virolas del mate: su estado vive en
 * `box` (color + tint) y la paleta sale de lib/box, la misma fuente que la
 * escena, la ficha y el visor.
 * ============================================================================ */

import { useEffect, useMemo, useState } from 'react';
import { Palette, RotateCcw } from 'lucide-react';
import {
  BOX_DEFAULT_COLOR,
  BOX_PALETTE,
  BOX_TINT_OPTIONS,
  boxBodyColor,
  boxColorName,
  boxPrintColor,
  boxTintLabel,
  normalizeBoxTint,
} from '@/lib/box';
import { normalizeHex } from '@/lib/color';
import { useEditorStore } from '@/lib/store/editor';

function Swatch({
  hex,
  title,
  active,
  onClick,
}: {
  hex: string;
  title: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      aria-pressed={active}
      onClick={onClick}
      className={[
        'h-7 w-7 rounded-full border transition-all focus:outline-none',
        active ? 'border-gold ring-2 ring-gold/60' : 'border-white/15 hover:border-white/40',
      ].join(' ')}
      style={{ backgroundColor: hex }}
    />
  );
}

export default function BoxColorCard() {
  const box = useEditorStore((s) => s.box);
  const setBoxColor = useEditorStore((s) => s.setBoxColor);
  const setBoxTint = useEditorStore((s) => s.setBoxTint);

  const currentHex = boxBodyColor(box);
  const [hexText, setHexText] = useState(currentHex);

  useEffect(() => setHexText(currentHex), [currentHex]);

  const printHex = useMemo(
    () => boxPrintColor(box.color, box.tint) ?? 'Original',
    [box.color, box.tint],
  );

  function commitHex(raw: string): void {
    const norm = normalizeHex(raw);
    if (!norm) {
      setHexText(currentHex);
      return;
    }
    setBoxColor(norm);
    setHexText(norm);
  }

  return (
    <div className="rounded-xl border border-line bg-panel p-4 space-y-4">
      <div className="flex items-center gap-2">
        <Palette className="h-4 w-4 text-gold" />
        <h2 className="text-sm font-semibold tracking-wide text-cream">Materiales y Estampado</h2>
      </div>
      <p className="text-[10px] leading-relaxed text-stone-600">
        Color del cartón rígido y tinte del estampado sobre la tapa. El tinte se aplica a SVG e
        imágenes; “Original” conserva los colores del archivo.
      </p>

      <section className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-stone-400">Color del cartón</p>
        <div className="flex flex-wrap gap-2">
          {BOX_PALETTE.map((color) => (
            <Swatch
              key={color.hex}
              hex={color.hex}
              title={`${color.name} · ${color.hex}`}
              active={currentHex.toUpperCase() === color.hex.toUpperCase()}
              onClick={() => setBoxColor(color.hex)}
            />
          ))}
        </div>

        <div className="flex items-center gap-2 pt-1">
          <span
            className="h-8 w-8 shrink-0 rounded-lg border border-white/15"
            style={{ backgroundColor: currentHex }}
            aria-hidden="true"
          />
          <input
            type="text"
            value={hexText}
            aria-label="Color del cartón en hexadecimal"
            spellCheck={false}
            maxLength={7}
            onChange={(e) => setHexText(e.target.value)}
            onBlur={(e) => commitHex(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
            className="h-8 w-28 rounded-md border border-white/10 bg-black/30 px-2 font-mono text-xs text-stone-100 outline-none transition focus:border-gold/50 focus:ring-1 focus:ring-gold/40"
          />
          <span className="text-[10px] text-stone-500">{boxColorName(currentHex)}</span>
          <button
            type="button"
            title="Volver al cartón por defecto"
            onClick={() => setBoxColor(BOX_DEFAULT_COLOR)}
            className="ml-auto flex items-center gap-1 text-[10px] text-stone-500 transition hover:text-stone-300 focus:outline-none"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        </div>
      </section>

      <hr className="border-line" />

      <section className="space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-stone-400">Tinte del estampado</p>
        <div className="grid grid-cols-4 gap-1.5">
          {BOX_TINT_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={box.tint === option.id}
              onClick={() => setBoxTint(normalizeBoxTint(option.id))}
              className={[
                'rounded-lg border px-2 py-2 text-[11px] transition-all focus:outline-none',
                box.tint === option.id
                  ? 'border-gold bg-gold/10 text-cream ring-2 ring-gold'
                  : 'border-line text-stone-400 hover:border-gold/50 hover:text-cream',
              ].join(' ')}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="flex items-center gap-2 text-[10px] text-stone-600">
          Tinte vigente: <span className="text-stone-300">{boxTintLabel(box.tint)}</span>
          {printHex !== 'Original' && (
            <span
              className="inline-block h-3 w-3 rounded-full border border-white/20"
              style={{ backgroundColor: printHex }}
              aria-hidden="true"
            />
          )}
          {box.tint === 'auto' && ' · usa el color de estampado del cartón'}
        </p>
      </section>
    </div>
  );
}
