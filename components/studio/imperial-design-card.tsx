'use client';

/* ============================================================================
 * TARJETA "DISEÑO IMPERIAL" — cuerpo de cuero + banda metálica
 * ÚNICA FUENTE: prototipo `Mate_imperial_nuevas_funcionalidades.html`.
 * ----------------------------------------------------------------------------
 * Dos personalizaciones independientes del Mate Imperial:
 *   1. CUERPO DE CUERO — envolvente 360°, logo central o mosaico; unión
 *      trasera suavizada, posición X/Y, escala, rotación, espejo y acabado de
 *      grabado (bajorrelieve oscuro / claro).
 *   2. BANDA METÁLICA — grabado en relieve sobre el metal; la imagen aporta
 *      SOLO la altura (trazo claro = hundido) y el panel controla espejo,
 *      repetición, profundidad y acabado (AO/rugosidad).
 * Los COLORES no se duplican acá: salen de la tarjeta de Materiales
 * (`bodyColor`/`bodyPreset` y `virolaColor`/`metalPreset`). El cuerpo hornea el
 * color del cuero; la banda conserva el metal del preset y usa la imagen solo
 * como relieve. Las imágenes son de SESIÓN (canvas en memoria); solo los
 * ajustes persisten.
 * ============================================================================ */

import { useMemo, useRef, useState } from 'react';
import { FileImage, FlipHorizontal2, ImagePlus, RotateCcw, X } from 'lucide-react';
import { useEditorStore } from '@/lib/store/editor';
import {
  DEFAULT_IMPERIAL_BAND_DESIGN,
  DEFAULT_IMPERIAL_BODY_DESIGN,
  imperialDesignAssetFromCanvas,
  rasterizeImperialDesignFile,
  type ImperialBandFinish,
  type ImperialBodyFinish,
  type ImperialBodyMode,
} from '@/lib/imperial-design';
import { bodyEngravingDepthLabel } from '@/lib/leather-engraving';
import { bandReliefStats } from '@/lib/band-relief';

const FILE_ACCEPT = 'image/svg+xml,image/png,.svg,.png';

const BODY_MODES: Array<{ value: ImperialBodyMode; label: string }> = [
  { value: 'wrap360', label: 'Envolvente 360° (cuerpo completo)' },
  { value: 'logo', label: 'Logo / diseño central' },
  { value: 'mosaico', label: 'Mosaico (repetir patrón)' },
];

const BODY_FINISHES: Array<{ value: ImperialBodyFinish; label: string }> = [
  { value: 'bajorrelieve', label: 'Bajorrelieve oscuro (Cuero)' },
  { value: 'claro', label: 'Grabado claro / Dorado tenue' },
];

const BAND_FINISHES: Array<{ value: ImperialBandFinish; label: string }> = [
  { value: 'cincelado', label: 'Cincelado (hundido con más contraste)' },
  { value: 'relieve', label: 'Relieve limpio (hundido sutil)' },
];

function depthLabel(depth: number): string {
  return depth <= 0.015 ? 'Suave' : depth <= 0.03 ? 'Media' : 'Profunda';
}

function signed(value: number, suffix: string): string {
  return `${value > 0 ? '+' : ''}${value}${suffix}`;
}

function UploadButton({
  busy,
  onPick,
  label,
}: {
  busy: boolean;
  onPick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      disabled={busy}
      className="flex items-center gap-2 rounded-lg border border-line px-3 py-2 text-sm text-foreground/90 transition-all hover:border-accent/50 hover:text-foreground disabled:opacity-40 focus:outline-none"
    >
      <ImagePlus className="h-4 w-4" aria-hidden />
      {busy ? 'Procesando…' : label}
    </button>
  );
}

function FileChip({
  name,
  kind,
  onRemove,
}: {
  name: string;
  kind: string;
  onRemove: () => void;
}) {
  return (
    <span className="flex min-w-0 items-center gap-1.5 rounded-lg border border-line bg-surface-soft px-2.5 py-1.5 text-[11px] text-muted-strong">
      <span className="max-w-[9.5rem] truncate text-foreground" title={name}>
        {name}
      </span>
      <span className="uppercase tracking-wider text-muted-soft">{kind}</span>
      <button
        type="button"
        title="Quitar diseño"
        onClick={onRemove}
        className="text-muted-soft transition hover:text-danger focus:outline-none"
      >
        <X className="h-3 w-3" />
      </button>
    </span>
  );
}

function RangeRow({
  label,
  value,
  display,
  min,
  max,
  step = 1,
  disabled = false,
  onChange,
}: {
  label: string;
  value: number;
  display: string;
  min: number;
  max: number;
  step?: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <div className={disabled ? 'opacity-45' : undefined}>
      <div className="mb-0.5 flex justify-between text-[10px] text-muted">
        <span>{label}</span>
        <span className="font-mono text-muted-strong">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-accent disabled:cursor-not-allowed"
      />
    </div>
  );
}

function ResetButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-1 text-[10px] text-muted-soft transition hover:text-muted-strong focus:outline-none"
    >
      <RotateCcw className="h-3 w-3" />
      Restablecer
    </button>
  );
}

export default function ImperialDesignCard() {
  const body = useEditorStore((s) => s.imperialBody);
  const band = useEditorStore((s) => s.imperialBand);
  const bodyAsset = useEditorStore((s) => s.imperialBodyAsset);
  const bandAsset = useEditorStore((s) => s.imperialBandAsset);
  const setBody = useEditorStore((s) => s.setImperialBodyDesign);
  const setBand = useEditorStore((s) => s.setImperialBandDesign);
  const loadBodyAsset = useEditorStore((s) => s.loadImperialBodyAsset);
  const loadBandAsset = useEditorStore((s) => s.loadImperialBandAsset);

  /* Diagnóstico de la banda: mismo análisis normalizado del compositor. */
  const bandStats = useMemo(
    () => (bandAsset ? bandReliefStats(bandAsset.canvas) : null),
    [bandAsset],
  );

  const [bodyBusy, setBodyBusy] = useState(false);
  const [bandBusy, setBandBusy] = useState(false);
  const [bodyError, setBodyError] = useState<string | null>(null);
  const [bandError, setBandError] = useState<string | null>(null);
  const bodyFileRef = useRef<HTMLInputElement>(null);
  const bandFileRef = useRef<HTMLInputElement>(null);

  async function handleBodyFile(file: File | null): Promise<void> {
    if (!file) return;
    setBodyBusy(true);
    try {
      const canvas = await rasterizeImperialDesignFile(file);
      loadBodyAsset(imperialDesignAssetFromCanvas(canvas, file));
      /* Prototipo: una imagen apaisada (≥ 1.5:1) entra como envolvente; el
       * resto, como logo central. El tallerista puede cambiarlo después. */
      setBody({ mode: canvas.width >= canvas.height * 1.5 ? 'wrap360' : 'logo' });
      setBodyError(null);
    } catch {
      setBodyError(`No se pudo interpretar "${file.name}". Reintentá el archivo.`);
    } finally {
      setBodyBusy(false);
      if (bodyFileRef.current) bodyFileRef.current.value = '';
    }
  }

  async function handleBandFile(file: File | null): Promise<void> {
    if (!file) return;
    setBandBusy(true);
    try {
      /* Banda: se conserva el alfa. El compositor rellena de negro detrás, así
       * que la transparencia queda como metal liso. */
      const canvas = await rasterizeImperialDesignFile(file, 'transparent');
      loadBandAsset(imperialDesignAssetFromCanvas(canvas, file));
      setBandError(null);
    } catch {
      setBandError(`No se pudo interpretar "${file.name}". Reintentá el archivo.`);
    } finally {
      setBandBusy(false);
      if (bandFileRef.current) bandFileRef.current.value = '';
    }
  }

  function resetBody(): void {
    loadBodyAsset(null);
    setBody({ ...DEFAULT_IMPERIAL_BODY_DESIGN });
    setBodyError(null);
  }

  function resetBand(): void {
    loadBandAsset(null);
    setBand({ ...DEFAULT_IMPERIAL_BAND_DESIGN });
    setBandError(null);
  }

  return (
    <div className="rounded-xl border border-line bg-panel p-4 space-y-4">
      <div className="flex items-center gap-2">
        <FileImage className="h-4 w-4 text-accent" aria-hidden />
        <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-accent/80">
          Diseño Imperial
        </p>
      </div>
      <div>
        <h2 className="text-base font-semibold text-foreground">Cuero y banda metálica</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Además del grabado de la corona, el Imperial puede llevar un diseño en el cuerpo de
          cuero y otro en la banda metálica. Los colores salen de Materiales; los ajustes quedan
          guardados con el proyecto.
        </p>
      </div>

      {/* ───────────────────────── CUERPO DE CUERO ───────────────────────── */}
      <section className="space-y-3 rounded-xl border border-line bg-surface-soft p-3">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-muted">
            Cuerpo de cuero
          </p>
          <ResetButton onClick={resetBody} />
        </div>

        <input
          ref={bodyFileRef}
          type="file"
          accept={FILE_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => void handleBodyFile(e.target.files?.[0] ?? null)}
        />
        <div className="flex flex-wrap items-center gap-2">
          <UploadButton
            busy={bodyBusy}
            onPick={() => bodyFileRef.current?.click()}
            label="Cargar diseño cuerpo"
          />
          {bodyAsset && (
            <FileChip
              name={bodyAsset.name}
              kind={bodyAsset.kind}
              onRemove={() => loadBodyAsset(null)}
            />
          )}
        </div>

        {bodyError && (
          <p className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-[11px] leading-relaxed text-warning">
            {bodyError} El último diseño válido sigue aplicado.
          </p>
        )}

        {!bodyAsset && !bodyError && (
          <p className="text-[11px] leading-relaxed text-muted-soft">
            Sin diseño: el cuero sale liso con el color de Materiales. SVG o PNG con trazado; al
            cargar se elige envolvente o logo según el aspecto.
          </p>
        )}

        {bodyAsset && (
          <>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="imperial-body-mode" className="text-[11px] text-muted-strong">
                Modo
              </label>
              <select
                id="imperial-body-mode"
                value={body.mode}
                onChange={(e) => setBody({ mode: e.target.value as ImperialBodyMode })}
                className="max-w-[15rem] rounded-lg border border-line bg-surface px-2 py-1 text-[11px] text-foreground focus:border-accent/50 focus:outline-none"
              >
                {BODY_MODES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <RangeRow
              label="Profundidad grabado (Hundimiento)"
              value={body.depth}
              display={`${bodyEngravingDepthLabel(body.depth)} · ${body.depth.toFixed(3)}`}
              min={0.008}
              max={0.045}
              step={0.002}
              onChange={(depth) => setBody({ depth })}
            />
            <RangeRow
              label="Suavizado unión trasera"
              value={body.blendPct}
              display={`${body.blendPct}%`}
              min={0}
              max={35}
              disabled={body.mode !== 'wrap360'}
              onChange={(blendPct) => setBody({ blendPct })}
            />
            <RangeRow
              label="Posición horizontal"
              value={body.offsetXDeg}
              display={signed(body.offsetXDeg, '°')}
              min={-180}
              max={180}
              onChange={(offsetXDeg) => setBody({ offsetXDeg })}
            />
            <RangeRow
              label="Posición vertical"
              value={body.offsetYPct}
              display={signed(body.offsetYPct, '%')}
              min={-60}
              max={60}
              onChange={(offsetYPct) => setBody({ offsetYPct })}
            />
            <RangeRow
              label="Escala del diseño"
              value={body.scalePct}
              display={`${body.scalePct}%`}
              min={30}
              max={180}
              step={5}
              onChange={(scalePct) => setBody({ scalePct })}
            />
            <RangeRow
              label="Rotación del diseño"
              value={body.rotationDeg}
              display={signed(body.rotationDeg, '°')}
              min={-180}
              max={180}
              onChange={(rotationDeg) => setBody({ rotationDeg })}
            />

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-pressed={body.mirror}
                onClick={() => setBody({ mirror: !body.mirror })}
                className={[
                  'flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10px] font-medium transition-all focus:outline-none',
                  body.mirror
                    ? 'border-accent/50 bg-accent/20 text-accent'
                    : 'border-line bg-surface text-muted-strong hover:border-accent/40',
                ].join(' ')}
              >
                <FlipHorizontal2 className="h-3 w-3" />
                {body.mirror ? 'Espejo: Sí' : 'Espejo: No'}
              </button>
              <button
                type="button"
                onClick={() => setBody({ offsetXDeg: 0, offsetYPct: 0, rotationDeg: 0 })}
                className="rounded-lg border border-line bg-surface px-2.5 py-1 text-[10px] font-medium text-muted-strong transition-all hover:border-accent/40 focus:outline-none"
              >
                Centrar posición
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <label htmlFor="imperial-body-finish" className="text-[11px] text-muted-strong">
                Grabado
              </label>
              <select
                id="imperial-body-finish"
                value={body.finish}
                onChange={(e) => setBody({ finish: e.target.value as ImperialBodyFinish })}
                className="max-w-[15rem] rounded-lg border border-line bg-surface px-2 py-1 text-[11px] text-foreground focus:border-accent/50 focus:outline-none"
              >
                {BODY_FINISHES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </>
        )}
      </section>

      {/* ──────────────────────── BANDA METÁLICA ──────────────────────── */}
      <section className="space-y-3 rounded-xl border border-line bg-surface-soft p-3">
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-muted">
            Banda metálica
          </p>
          <ResetButton onClick={resetBand} />
        </div>

        <input
          ref={bandFileRef}
          type="file"
          accept={FILE_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => void handleBandFile(e.target.files?.[0] ?? null)}
        />
        <div className="flex flex-wrap items-center gap-2">
          <UploadButton
            busy={bandBusy}
            onPick={() => bandFileRef.current?.click()}
            label="Cargar imagen banda"
          />
          {bandAsset && (
            <FileChip
              name={bandAsset.name}
              kind={bandAsset.kind}
              onRemove={() => loadBandAsset(null)}
            />
          )}
        </div>

        {bandError && (
          <p className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-[11px] leading-relaxed text-warning">
            {bandError} El último diseño válido sigue aplicado.
          </p>
        )}

        {bandAsset && bandStats?.lowContrast && (
          <p className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-[11px] leading-relaxed text-warning">
            La imagen quedó casi plana al normalizarla: el relieve no se va a notar. Probá con un
            trazo más definido (claro sobre fondo oscuro, o al revés).
          </p>
        )}

        {!bandAsset && !bandError && (
          <p className="text-[11px] leading-relaxed text-muted-soft">
            Sin diseño: la banda sale lisa con el metal de Materiales. SVG o PNG con trazado; el
            archivo describe solo el hundido (trazo claro) sobre el metal (fondo oscuro o
            transparente), con espejo y repetición opcionales.
          </p>
        )}

        {bandAsset && (
          <>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-pressed={band.mirror}
                onClick={() => setBand({ mirror: !band.mirror })}
                className={[
                  'flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[10px] font-medium transition-all focus:outline-none',
                  band.mirror
                    ? 'border-accent/50 bg-accent/20 text-accent'
                    : 'border-line bg-surface text-muted-strong hover:border-accent/40',
                ].join(' ')}
              >
                <FlipHorizontal2 className="h-3 w-3" />
                {band.mirror ? 'Espejo: Activado' : 'Espejo: Desactivado'}
              </button>
            </div>

            {/* Polaridad del relieve: bajo (hundido) ↔ alto (saliente). */}
            <label className="flex cursor-pointer select-none items-center gap-2 text-[11px] text-muted-strong">
              <input
                type="checkbox"
                checked={band.invert}
                onChange={() => setBand({ invert: !band.invert })}
                className="accent-accent"
              />
              Invertir relieve (bajo ↔ alto)
              <span className="ml-auto text-[11px] text-muted-soft">
                {band.invert ? 'alto relieve' : 'bajo relieve'}
              </span>
            </label>

            <div className="flex items-center justify-between gap-2">
              <label htmlFor="imperial-band-finish" className="text-[11px] text-muted-strong">
                Acabado
              </label>
              <select
                id="imperial-band-finish"
                value={band.finish}
                onChange={(e) => setBand({ finish: e.target.value as ImperialBandFinish })}
                className="max-w-[15rem] rounded-lg border border-line bg-surface px-2 py-1 text-[11px] text-foreground focus:border-accent/50 focus:outline-none"
              >
                {BAND_FINISHES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <RangeRow
              label="Repetición horizontal"
              value={band.repeat}
              display={`${band.repeat}x`}
              min={1}
              max={8}
              onChange={(repeat) => setBand({ repeat })}
            />
            <RangeRow
              label="Profundidad de relieve"
              value={band.depth}
              display={`${depthLabel(band.depth)} · ${band.depth.toFixed(3)}`}
              min={0.005}
              max={0.045}
              step={0.005}
              onChange={(depth) => setBand({ depth })}
            />
          </>
        )}
      </section>
    </div>
  );
}
