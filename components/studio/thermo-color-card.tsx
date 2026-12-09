'use client';

/* ============================================================================
 * MATERIALES Y ACABADOS DEL TERMO
 * ----------------------------------------------------------------------------
 * El termo no usa la virola de los mates: el cuerpo es pintado (o acero) y el
 * acabado define el PBR. Reusa `bodyColor` del store para el color pintado y
 * `thermo.finish` para mate/satinado/metálico. La paleta y los nombres salen
 * de lib/thermo (misma fuente que la escena y la ficha).
 * ============================================================================ */

import { useEffect, useMemo, useState } from 'react';
import { Palette, RotateCcw } from 'lucide-react';
import {
  THERMO_FINISH_OPTIONS,
  normalizeThermoFinish,
  thermoColorName,
  thermoDefaultBodyColor,
  thermoFinishLabel,
  thermoPaletteFor,
} from '@/lib/thermo';
import { isThermoProduct, resolveProduct, showsRecentColors } from '@/lib/catalog';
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
        active ? 'border-accent ring-2 ring-accent/60' : 'border-line-strong hover:border-accent/40',
      ].join(' ')}
      style={{ backgroundColor: hex }}
    />
  );
}

export default function ThermoColorCard() {
  const mateModel = useEditorStore((s) => s.mateModel);
  const bodyColor = useEditorStore((s) => s.bodyColor);
  const finish = useEditorStore((s) => s.thermo.finish);
  const setBodyColor = useEditorStore((s) => s.setBodyColor);
  const setThermoFinish = useEditorStore((s) => s.setThermoFinish);
  const addRecentColor = useEditorStore((s) => s.addRecentColor);
  const recent = useEditorStore((s) => s.recentColors.body);

  const product = useMemo(() => resolveProduct(mateModel), [mateModel]);
  const spec = useMemo(() => (isThermoProduct(product) ? product.thermo : null), [product]);
  const showRecent = showsRecentColors(product);
  const palette = useMemo(() => thermoPaletteFor(spec), [spec]);
  const defaultColor = useMemo(() => thermoDefaultBodyColor(spec), [spec]);

  const currentHex = normalizeHex(bodyColor ?? '') ?? defaultColor;
  const [hexText, setHexText] = useState(currentHex);

  useEffect(() => setHexText(currentHex), [currentHex]);

  function commitHex(raw: string): void {
    const norm = normalizeHex(raw);
    if (!norm) {
      setHexText(currentHex);
      return;
    }
    setBodyColor(norm);
    addRecentColor('body', norm);
    setHexText(norm);
  }

  return (
    <div className="rounded-xl border border-line bg-panel p-4 space-y-4">
      <div className="flex items-center gap-2">
        <Palette className="h-4 w-4 text-accent" aria-hidden />
        <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-accent/80">
          Materiales
        </p>
      </div>
      <div>
        <h2 className="text-base font-semibold text-foreground">Color y terminación</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Elegí el color del cuerpo y el acabado del producto. El acero inoxidable se aplica
          siempre con acabado metálico.
        </p>
      </div>

      <section className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-muted">
          Color del cuerpo
        </p>
        <div className="flex flex-wrap gap-2">
          {palette.map((color) => (
            <Swatch
              key={color.hex}
              hex={color.hex}
              title={`${color.name} · ${color.hex}`}
              active={currentHex.toUpperCase() === color.hex.toUpperCase()}
              onClick={() => {
                setBodyColor(color.hex);
                addRecentColor('body', color.hex);
              }}
            />
          ))}
        </div>
        {showRecent && recent.length > 0 && (
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-muted-soft">
              Recientes
            </p>
            <div className="flex flex-wrap gap-2">
              {recent.map((hex) => (
                <Swatch
                  key={hex}
                  hex={hex}
                  title={hex}
                  active={currentHex.toUpperCase() === hex.toUpperCase()}
                  onClick={() => setBodyColor(hex)}
                />
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center gap-2 pt-1">
          <span
            className="h-8 w-8 shrink-0 rounded-lg border border-line-strong"
            style={{ backgroundColor: currentHex }}
            aria-hidden="true"
          />
          <input
            type="text"
            value={hexText}
            aria-label="Color del cuerpo en hexadecimal"
            spellCheck={false}
            maxLength={7}
            onChange={(e) => setHexText(e.target.value)}
            onBlur={(e) => commitHex(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
            className="h-8 w-28 rounded-md border border-line bg-surface px-2 font-mono text-xs text-foreground outline-none transition focus:border-accent/50 focus:ring-1 focus:ring-accent/40"
          />
          <span className="text-[11px] text-muted-soft">{thermoColorName(currentHex, spec)}</span>
          <button
            type="button"
            title="Volver al color por defecto del producto"
            onClick={() => {
              setBodyColor(defaultColor);
              addRecentColor('body', defaultColor);
            }}
            className="ml-auto flex items-center gap-1 text-[11px] text-muted-soft transition hover:text-muted-strong focus:outline-none"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        </div>
      </section>

      <hr className="border-line" />

      <section className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-muted">Acabado</p>
        <div className="grid grid-cols-3 gap-1.5">
          {THERMO_FINISH_OPTIONS.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={finish === option.id}
              onClick={() => setThermoFinish(normalizeThermoFinish(option.id))}
              className={[
                'rounded-lg border px-2 py-2 text-[11px] transition-all focus:outline-none',
                finish === option.id
                  ? 'border-accent bg-accent/10 text-foreground ring-2 ring-accent'
                  : 'border-line text-muted hover:border-accent/50 hover:text-foreground',
              ].join(' ')}
            >
              {option.label}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-muted-soft">
          Acabado vigente: <span className="text-muted-strong">{thermoFinishLabel(finish)}</span>.
        </p>
      </section>
    </div>
  );
}
