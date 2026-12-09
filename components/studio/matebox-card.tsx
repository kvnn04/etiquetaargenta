'use client';

/* ============================================================================
 * MATERIALES Y ACABADO DE LA CAJA BOLSA MATE
 * ----------------------------------------------------------------------------
 * El producto tiene estado propio (`matebox`): modo de aplicación, color del
 * cartón, color de la manija, posición del diseño e intensidad. La paleta y los
 * rangos salen de lib/matebox — la misma fuente que la escena, la ficha y el
 * visor. No hay rotación 2D ni espejo: el diseño se mueve con X/Y.
 * ============================================================================ */

import { useEffect, useState } from 'react';
import { Crosshair, Flame, Palette, RotateCcw, Sticker } from 'lucide-react';
import { isMateBoxProduct, resolveProduct } from '@/lib/catalog';
import { normalizeHex } from '@/lib/color';
import {
  MATEBOX_BOX_COLORS,
  MATEBOX_BURN_RANGE,
  MATEBOX_HANDLE_COLORS,
  MATEBOX_MODE_OPTIONS,
  MATEBOX_POSITION_RANGE,
  mateBoxBodyColor,
  mateBoxColorName,
  mateBoxHandleColor,
  mateBoxHandleColorName,
  mateBoxModeDescription,
  mateBoxModeTitle,
} from '@/lib/matebox';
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

/** Selector de color libre con el mismo patrón de texto + nativo del editor. */
function CustomColor({
  value,
  label,
  onChange,
}: {
  value: string;
  label: string;
  onChange: (hex: string) => void;
}) {
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);

  function commit(raw: string): void {
    const norm = normalizeHex(raw);
    if (!norm) {
      setText(value);
      return;
    }
    onChange(norm);
    setText(norm);
  }

  return (
    <div className="flex items-center gap-2">
      <label
        className="relative h-8 w-8 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-line-strong"
        title="Elegir color libre"
        style={{ backgroundColor: value }}
      >
        <input
          type="color"
          value={value}
          aria-label={label}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
        />
      </label>
      <input
        type="text"
        value={text}
        aria-label={`${label} en hexadecimal`}
        spellCheck={false}
        maxLength={7}
        onChange={(e) => setText(e.target.value)}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
        className="h-8 w-24 rounded-md border border-line bg-surface px-2 font-mono text-xs text-foreground outline-none transition focus:border-accent/50 focus:ring-1 focus:ring-accent/40"
      />
    </div>
  );
}

export default function MateBoxCard() {
  const matebox = useEditorStore((s) => s.matebox);
  const mateModel = useEditorStore((s) => s.mateModel);
  const setMateBoxMode = useEditorStore((s) => s.setMateBoxMode);
  const setMateBoxBoxColor = useEditorStore((s) => s.setMateBoxBoxColor);
  const setMateBoxHandleColor = useEditorStore((s) => s.setMateBoxHandleColor);
  const setMateBoxPosition = useEditorStore((s) => s.setMateBoxPosition);
  const setMateBoxBurn = useEditorStore((s) => s.setMateBoxBurn);

  const product = resolveProduct(mateModel);
  const spec = isMateBoxProduct(product) ? product.matebox : null;

  const boxHex = mateBoxBodyColor(matebox);
  const handleHex = mateBoxHandleColor(matebox);

  return (
    <div className="rounded-xl border border-line bg-panel p-4 space-y-4">
      <div className="flex items-center gap-2">
        <Palette className="h-4 w-4 text-accent" aria-hidden />
        <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-accent/80">
          Materiales
        </p>
      </div>
      <div>
        <h2 className="text-base font-semibold text-foreground">Color y acabado</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Elegí el modo de aplicación, el color del cartón y el de la manija. El sticker conserva
          los colores del archivo.
        </p>
      </div>

      {/* ─────────────── MODO DE APLICACIÓN ─────────────── */}
      <section className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-muted">
          Modo de aplicación
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {MATEBOX_MODE_OPTIONS.map((option) => {
            const on = matebox.mode === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={on}
                onClick={() => setMateBoxMode(option.id)}
                className={[
                  'flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-[11px] transition-all focus:outline-none',
                  on
                    ? 'border-accent bg-accent/10 text-foreground ring-2 ring-accent'
                    : 'border-line text-muted hover:border-accent/50 hover:text-foreground',
                ].join(' ')}
              >
                {option.id === 'laser' ? (
                  <Flame className="h-3.5 w-3.5" />
                ) : (
                  <Sticker className="h-3.5 w-3.5" />
                )}
                {option.label}
              </button>
            );
          })}
        </div>
        <p className="text-[11px] leading-relaxed text-muted-soft">
          {mateBoxModeDescription(matebox.mode)}
        </p>
      </section>

      <hr className="border-line" />

      {/* ─────────────── COLOR DEL CARTÓN ─────────────── */}
      <section className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-muted">
          Color del cartón
        </p>
        <div className="flex flex-wrap gap-2">
          {MATEBOX_BOX_COLORS.map((color) => (
            <Swatch
              key={color.hex}
              hex={color.hex}
              title={`${color.name} · ${color.hex}`}
              active={boxHex.toUpperCase() === color.hex.toUpperCase()}
              onClick={() => setMateBoxBoxColor(color.hex)}
            />
          ))}
        </div>
        <div className="flex items-center gap-2 pt-1">
          <CustomColor
            value={boxHex}
            label="Color del cartón"
            onChange={setMateBoxBoxColor}
          />
          <span className="text-[11px] text-muted-soft">{mateBoxColorName(boxHex)}</span>
          <button
            type="button"
            title="Volver al Kraft Natural"
            onClick={() => setMateBoxBoxColor(MATEBOX_BOX_COLORS[0]!.hex)}
            className="ml-auto flex items-center gap-1 text-[11px] text-muted-soft transition hover:text-muted-strong focus:outline-none"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        </div>
      </section>

      <hr className="border-line" />

      {/* ─────────────── COLOR DE LA MANIJA ─────────────── */}
      <section className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-muted">
          Color de la manija
        </p>
        <div className="flex flex-wrap gap-2">
          {MATEBOX_HANDLE_COLORS.map((color) => (
            <Swatch
              key={color.hex}
              hex={color.hex}
              title={`${color.name} · ${color.hex}`}
              active={handleHex.toUpperCase() === color.hex.toUpperCase()}
              onClick={() => setMateBoxHandleColor(color.hex)}
            />
          ))}
        </div>
        <div className="flex items-center gap-2 pt-1">
          <CustomColor
            value={handleHex}
            label="Color de la manija"
            onChange={setMateBoxHandleColor}
          />
          <span className="text-[11px] text-muted-soft">{mateBoxHandleColorName(handleHex)}</span>
          <button
            type="button"
            title="Volver al negro"
            onClick={() => setMateBoxHandleColor(MATEBOX_HANDLE_COLORS[0]!.hex)}
            className="ml-auto flex items-center gap-1 text-[11px] text-muted-soft transition hover:text-muted-strong focus:outline-none"
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </button>
        </div>
      </section>

      <hr className="border-line" />

      {/* ─────────────── INTENSIDAD / OPACIDAD ─────────────── */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[.14em] text-muted">
            <Flame className="h-3.5 w-3.5 text-accent" />
            {mateBoxModeTitle(matebox.mode)}
          </p>
          <span className="font-mono text-xs text-foreground">{matebox.burnIntensity}%</span>
        </div>
        <input
          type="range"
          min={MATEBOX_BURN_RANGE.min}
          max={MATEBOX_BURN_RANGE.max}
          step={1}
          value={matebox.burnIntensity}
          aria-label={mateBoxModeTitle(matebox.mode)}
          onChange={(e) => setMateBoxBurn(Number(e.target.value))}
          className="w-full accent-accent"
        />
        <div className="flex justify-between text-[11px] text-muted-soft">
          <span>
            {MATEBOX_BURN_RANGE.min}% · {matebox.mode === 'sticker' ? 'suave' : 'apenas visible'}
          </span>
          <span>
            {MATEBOX_BURN_RANGE.max}% · {matebox.mode === 'sticker' ? 'opaco' : 'profundo'}
          </span>
        </div>
      </section>

      <hr className="border-line" />

      {/* ─────────────── POSICIÓN DEL DISEÑO ─────────────── */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[.14em] text-muted">
            <Crosshair className="h-3.5 w-3.5 text-accent" />
            Posición del diseño
          </p>
          <button
            type="button"
            onClick={() => setMateBoxPosition({ x: 0, y: 0 })}
            className="flex items-center gap-1 text-[11px] text-muted-soft transition hover:text-muted-strong focus:outline-none"
          >
            Centrar
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2 text-[11px] text-muted-soft">
          <label className="flex items-center gap-2">
            <span className="w-3">X</span>
            <input
              type="range"
              min={MATEBOX_POSITION_RANGE.min}
              max={MATEBOX_POSITION_RANGE.max}
              step={1}
              value={matebox.posX}
              aria-label="Posición horizontal del diseño"
              onChange={(e) => setMateBoxPosition({ x: Number(e.target.value) })}
              className="w-full accent-accent"
            />
            <span className="w-8 text-right font-mono text-muted-strong">{matebox.posX}</span>
          </label>
          <label className="flex items-center gap-2">
            <span className="w-3">Y</span>
            <input
              type="range"
              min={MATEBOX_POSITION_RANGE.min}
              max={MATEBOX_POSITION_RANGE.max}
              step={1}
              value={matebox.posY}
              aria-label="Posición vertical del diseño"
              onChange={(e) => setMateBoxPosition({ y: Number(e.target.value) })}
              className="w-full accent-accent"
            />
            <span className="w-8 text-right font-mono text-muted-strong">{matebox.posY}</span>
          </label>
        </div>
        <p className="text-[11px] leading-relaxed text-muted-soft">
          Mové el diseño con estos sliders X/Y. El área útil es de {spec?.printWidthMm ?? 134} ×{' '}
          {spec?.printHeightMm ?? 134} mm, con {spec?.printMarginMm ?? 8} mm de margen en los cuatro
          bordes.
        </p>
      </section>
    </div>
  );
}
