'use client';

import { useRef, useState, useCallback } from 'react';
import { Palette, RotateCcw } from 'lucide-react';
import {
  METAL_PRESETS,
  BODY_PRESETS,
  COMMERCIAL_QUICK_COLORS,
  DEFAULT_BODY_PRESET,
  LEATHER_BODY_PRESET,
  adaptiveLaserBurn,
  normalizeHex,
  type MetalPresetId,
  type BodyPresetId,
} from '@/lib/color';
import { useEditorStore } from '@/lib/store/editor';
import {
  isTorpedoProduct,
  resolveProduct,
  showsQuickColorPalette,
  showsRecentColors,
  usesLeatherBody,
} from '@/lib/catalog';

/* ─────────────────────────── helpers ─────────────────────────── */

function isValidHex(raw: string): boolean {
  return /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(raw.trim());
}

/* ─────────────────────────── sub-components ─────────────────────────── */

interface SwatchProps {
  hex: string;
  title?: string;
  size?: number;
  onClick: () => void;
  active?: boolean;
}

function Swatch({ hex, title, size = 20, onClick, active = false }: SwatchProps) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={[
        'rounded-full border border-line-strong transition-transform hover:scale-110 focus:outline-none',
        active ? 'ring-2 ring-accent ring-offset-1 ring-offset-panel' : '',
      ].join(' ')}
      style={{ width: size, height: size, backgroundColor: hex, flexShrink: 0 }}
    />
  );
}

interface HexInputProps {
  value: string;
  onChange: (hex: string) => void;
  onOpenPicker: () => void;
}

function HexInput({ value, onChange, onOpenPicker }: HexInputProps) {
  const [raw, setRaw] = useState(value);
  const [invalid, setInvalid] = useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = e.target.value;
    setRaw(v);
    const withHash = v.startsWith('#') ? v : `#${v}`;
    if (isValidHex(withHash)) {
      setInvalid(false);
      onChange(withHash);
    } else {
      setInvalid(true);
    }
  };

  // Keep raw in sync when value changes externally
  const handleBlur = () => {
    if (!invalid) setRaw(value);
  };

  return (
    <div className="flex items-center gap-2">
      {/* Colour dot — opens native picker */}
      <button
        type="button"
        title="Elegir color"
        onClick={onOpenPicker}
        className="w-7 h-7 rounded-md border border-line transition-transform hover:scale-110 focus:outline-none"
        style={{ backgroundColor: isValidHex(value) ? value : '#888' }}
      />
      <input
        type="text"
        value={raw}
        onChange={handleChange}
        onBlur={handleBlur}
        placeholder="#RRGGBB"
        maxLength={7}
        spellCheck={false}
        className={[
          'font-mono text-xs bg-transparent rounded px-2 py-1 w-28 border focus:outline-none focus:ring-1',
          invalid
            ? 'border-danger focus:ring-danger text-danger'
            : 'border-line focus:ring-accent text-foreground',
        ].join(' ')}
      />
    </div>
  );
}

/* ─────────────────────────── main component ─────────────────────────── */

export default function ColorPickerCard() {
  const {
    mateModel,
    bodyPreset,
    metalPreset,
    bodyColor,
    virolaColor,
    recentColors,
    setBodyPreset,
    setMetalPreset,
    setBodyColor,
    setVirolaColor,
    addRecentColor,
  } = useEditorStore();

  /* Torpedo: la banda metálica cónica usa el mismo selector de metal que la
   * virola del resto de los mates. */
  const product = resolveProduct(mateModel);
  const torpedo = isTorpedoProduct(product);
  const defaultBodyPreset: BodyPresetId = usesLeatherBody(product)
    ? LEATHER_BODY_PRESET
    : DEFAULT_BODY_PRESET;
  const defaultBodyLabel = BODY_PRESETS[defaultBodyPreset].label.split('/')[0]!.trim();

  /* Camionero, Imperial y Torpedo: sin paleta rápida ni colores recientes, ni
   * en el cuerpo ni en la virola/banda. El color personalizado sigue disponible. */
  const showQuickColors = showsQuickColorPalette(product);
  const showRecentColors = showsRecentColors(product);

  /* Refs for hidden native <input type="color"> */
  const bodyPickerRef = useRef<HTMLInputElement>(null);
  const virolaPickerRef = useRef<HTMLInputElement>(null);

  /* ── Body: color-libre helpers ── */
  const handleBodyColorChange = useCallback(
    (hex: string) => {
      const norm = normalizeHex(hex);
      setBodyColor(norm);
      if (norm) addRecentColor('body', norm);
    },
    [setBodyColor, addRecentColor],
  );

  const handleBodyPickerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    handleBodyColorChange(e.target.value);
  };

  /* ── Virola: color-libre helpers ── */
  const handleVirolaColorChange = useCallback(
    (hex: string) => {
      const norm = normalizeHex(hex);
      setVirolaColor(norm);
      if (norm) addRecentColor('virola', norm);
    },
    [setVirolaColor, addRecentColor],
  );

  const handleVirolaPickerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    handleVirolaColorChange(e.target.value);
  };

  /* ── Laser burn indicator (R4) ── */
  const laserBurn = adaptiveLaserBurn(virolaColor ?? null);

  /* ── Derived display values ── */
  const bodyFreeColor = bodyColor ?? '#888888';
  const virolaFreeColor = virolaColor ?? '#888888';

  return (
    <div className="rounded-xl border border-line bg-panel p-4 space-y-4">
      {/* Header */}
      <div className="flex items-center gap-2">
        <Palette className="h-4 w-4 text-accent" aria-hidden />
        <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-accent/80">
          Materiales
        </p>
      </div>
      <div>
        <h2 className="text-base font-semibold text-foreground">Color y terminación</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Elegí una terminación de la paleta o definí tu propio color.
        </p>
      </div>

      {/* ══════════════════ SECCIÓN A — CUERPO ══════════════════ */}
      <section className="space-y-3">
        <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-muted">
          Cuerpo
        </p>

        {/* A1 — Presets de madera */}
        <div className="flex flex-wrap gap-2">
          {(Object.keys(BODY_PRESETS) as BodyPresetId[]).map((id) => {
            const preset = BODY_PRESETS[id];
            const isActive = bodyColor === null && bodyPreset === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setBodyPreset(id)}
                className={[
                  'flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs transition-all focus:outline-none',
                  isActive
                    ? 'border-accent ring-2 ring-accent bg-accent/10 text-foreground'
                    : 'border-line text-muted hover:border-accent/50 hover:text-foreground',
                ].join(' ')}
              >
                <span
                  className="w-4 h-4 rounded-sm border border-line-strong inline-block shrink-0"
                  style={{ backgroundColor: preset.pbr.color }}
                />
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* A2 — Color libre */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium uppercase tracking-[.12em] text-muted-soft">Color personalizado</p>
          <div className="flex items-center gap-3">
            {/* Hidden native color picker */}
            <input
              ref={bodyPickerRef}
              type="color"
              value={isValidHex(bodyFreeColor) ? bodyFreeColor : '#888888'}
              onChange={handleBodyPickerChange}
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
            />
            <HexInput
              value={bodyFreeColor}
              onChange={handleBodyColorChange}
              onOpenPicker={() => bodyPickerRef.current?.click()}
            />
            {bodyColor !== null && (
              <span className="text-[11px] text-accent">● activo</span>
            )}
          </div>
        </div>

        {/* A3 — Paleta rápida */}
        {showQuickColors && (
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-[.12em] text-muted-soft">Colores rápidos</p>
            <div className="flex flex-wrap gap-1.5">
              {COMMERCIAL_QUICK_COLORS.map((c) => (
                <Swatch
                  key={c.hex}
                  hex={c.hex}
                  title={c.name}
                  onClick={() => {
                    setBodyColor(c.hex);
                    addRecentColor('body', c.hex);
                  }}
                  active={bodyColor === c.hex}
                />
              ))}
            </div>
          </div>
        )}

        {/* A4 — Recientes */}
        {showRecentColors && recentColors?.body && recentColors.body.length > 0 && (
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-[.12em] text-muted-soft">Recientes</p>
            <div className="flex flex-wrap gap-1.5">
              {recentColors.body.slice(0, 6).map((hex) => (
                <Swatch
                  key={hex}
                  hex={hex}
                  title={hex}
                  onClick={() => {
                    setBodyColor(hex);
                    addRecentColor('body', hex);
                  }}
                  active={bodyColor === hex}
                />
              ))}
            </div>
          </div>
        )}

        {/* A5 — Restaurar */}
        <button
          type="button"
          onClick={() => setBodyPreset(defaultBodyPreset)}
          className="flex items-center gap-1.5 text-[11px] text-muted transition-colors hover:text-foreground/90 focus:outline-none"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Restaurar {defaultBodyLabel}
        </button>
      </section>

      <hr className="border-line my-4" />

      {/* ══════════════════ SECCIÓN B — VIROLA / BANDA ══════════════════ */}
      <section className="space-y-3">
        <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-muted">
          {torpedo ? 'Banda metálica' : 'Virola'}
        </p>

        {/* B1 — Presets metálicos */}
        <div className="flex flex-wrap gap-2">
          {(Object.keys(METAL_PRESETS) as MetalPresetId[]).map((id) => {
            const preset = METAL_PRESETS[id];
            const isActive = virolaColor === null && metalPreset === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setMetalPreset(id)}
                className={[
                  'flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs transition-all focus:outline-none',
                  isActive
                    ? 'border-accent ring-2 ring-accent bg-accent/10 text-foreground'
                    : 'border-line text-muted hover:border-accent/50 hover:text-foreground',
                ].join(' ')}
              >
                <span
                  className="w-4 h-4 rounded-sm border border-line-strong inline-block shrink-0"
                  style={{ backgroundColor: preset.pbr.color }}
                />
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* B2 — Color libre */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium uppercase tracking-[.12em] text-muted-soft">Color personalizado</p>
          <div className="flex items-center gap-3">
            <input
              ref={virolaPickerRef}
              type="color"
              value={isValidHex(virolaFreeColor) ? virolaFreeColor : '#888888'}
              onChange={handleVirolaPickerChange}
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
            />
            <HexInput
              value={virolaFreeColor}
              onChange={handleVirolaColorChange}
              onOpenPicker={() => virolaPickerRef.current?.click()}
            />
            {virolaColor !== null && (
              <span className="text-[11px] text-accent">● activo</span>
            )}
          </div>
        </div>

        {/* B3 — Paleta rápida */}
        {showQuickColors && (
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-[.12em] text-muted-soft">Colores rápidos</p>
            <div className="flex flex-wrap gap-1.5">
              {COMMERCIAL_QUICK_COLORS.map((c) => (
                <Swatch
                  key={c.hex}
                  hex={c.hex}
                  title={c.name}
                  onClick={() => {
                    setVirolaColor(c.hex);
                    addRecentColor('virola', c.hex);
                  }}
                  active={virolaColor === c.hex}
                />
              ))}
            </div>
          </div>
        )}

        {/* B4 — Recientes */}
        {showRecentColors && recentColors?.virola && recentColors.virola.length > 0 && (
          <div className="space-y-1">
            <p className="text-[11px] font-medium uppercase tracking-[.12em] text-muted-soft">Recientes</p>
            <div className="flex flex-wrap gap-1.5">
              {recentColors.virola.slice(0, 6).map((hex) => (
                <Swatch
                  key={hex}
                  hex={hex}
                  title={hex}
                  onClick={() => {
                    setVirolaColor(hex);
                    addRecentColor('virola', hex);
                  }}
                  active={virolaColor === hex}
                />
              ))}
            </div>
          </div>
        )}

        {/* B5 — Restaurar */}
        <button
          type="button"
          onClick={() => setMetalPreset('alpaca')}
          className="flex items-center gap-1.5 text-[11px] text-muted transition-colors hover:text-foreground/90 focus:outline-none"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Restaurar Alpaca / Plata
        </button>

        {/* B6 — Indicador grabado láser adaptativo (R4) */}
        <div
          className="flex items-start gap-2 rounded-lg border border-line/60 bg-surface-soft px-3 py-2 mt-1"
        >
          <span
            className="mt-0.5 w-3 h-3 rounded-full shrink-0 border border-line-strong"
            style={{ backgroundColor: laserBurn.color }}
          />
          <div>
            <p className="text-xs font-medium text-foreground leading-tight">
              {laserBurn.mode === 'dark' ? '🔥 Quemado oscuro' : '✨ Destapado plateado'}
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-muted">
              {laserBurn.mode === 'dark'
                ? `El láser quema la superficie dejando un tono oscuro sobre ${torpedo ? 'la banda' : 'la virola'}.`
                : 'El láser retira la capa de color, revelando el metal plateado subyacente.'}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
