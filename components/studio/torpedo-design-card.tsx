'use client';

/* ============================================================================
 * TARJETA "DISEÑO TORPEDO" — cuerpo de cuero
 * ÚNICA FUENTE: prototipo `Mate_torpedo.html`.
 * ----------------------------------------------------------------------------
 * Misma personalización que el Imperial, con los valores por defecto del
 * Torpedo y su propio mapa 2048×1024. El diseño cubre el cuero (panza y
 * hombro); arriba, la banda metálica cónica recibe el grabado principal. El
 * COLOR sale de Materiales (`bodyColor`), igual que en el prototipo. Las
 * imágenes son de SESIÓN; los ajustes persisten.
 * ============================================================================ */

import { useRef, useState } from 'react';
import { FileImage, FlipHorizontal2, ImagePlus, RotateCcw, X } from 'lucide-react';
import { useEditorStore } from '@/lib/store/editor';
import {
  DEFAULT_TORPEDO_BODY_DESIGN,
  rasterizeTorpedoDesignFile,
  torpedoDesignAssetFromCanvas,
  type TorpedoBodyDesignConfig,
  type TorpedoBodyFinish,
  type TorpedoBodyMode,
} from '@/lib/torpedo-design';
import { bodyEngravingDepthLabel } from '@/lib/leather-engraving';

const FILE_ACCEPT = 'image/svg+xml,image/png,.svg,.png';

const BODY_MODES: Array<{ value: TorpedoBodyMode; label: string }> = [
  { value: 'wrap360', label: 'Envolvente 360° (cuerpo completo)' },
  { value: 'logo', label: 'Logo / diseño central' },
  { value: 'mosaico', label: 'Mosaico (repetir patrón)' },
];

const BODY_FINISHES: Array<{ value: TorpedoBodyFinish; label: string }> = [
  { value: 'bajorrelieve', label: 'Bajorrelieve oscuro (Cuero)' },
  { value: 'claro', label: 'Grabado claro / Dorado tenue' },
];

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

export default function TorpedoDesignCard() {
  const body = useEditorStore((s) => s.torpedoBody);
  const bodyAsset = useEditorStore((s) => s.torpedoBodyAsset);
  const setBody = useEditorStore((s) => s.setTorpedoBodyDesign);
  const loadBodyAsset = useEditorStore((s) => s.loadTorpedoBodyAsset);

  const [bodyBusy, setBodyBusy] = useState(false);
  const [bodyError, setBodyError] = useState<string | null>(null);
  const bodyFileRef = useRef<HTMLInputElement>(null);

  async function handleBodyFile(file: File | null): Promise<void> {
    if (!file) return;
    setBodyBusy(true);
    try {
      const canvas = await rasterizeTorpedoDesignFile(file);
      loadBodyAsset(torpedoDesignAssetFromCanvas(canvas, file));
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

  function resetBody(): void {
    loadBodyAsset(null);
    setBody({ ...DEFAULT_TORPEDO_BODY_DESIGN });
    setBodyError(null);
  }

  function patchBody(patch: Partial<TorpedoBodyDesignConfig>): void {
    setBody(patch);
  }

  return (
    <div className="rounded-xl border border-line bg-panel p-4 space-y-4">
      <div className="flex items-center gap-2">
        <FileImage className="h-4 w-4 text-accent" aria-hidden />
        <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-accent/80">
          Diseño Torpedo
        </p>
      </div>
      <div>
        <h2 className="text-base font-semibold text-foreground">Cuerpo de cuero</h2>
        <p className="mt-1 text-xs leading-relaxed text-muted">
          Además del grabado sobre la banda metálica, el Torpedo puede llevar un diseño
          envolvente en el cuerpo de cuero. El color sale de Materiales; los ajustes quedan
          guardados con el proyecto.
        </p>
      </div>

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
              <label htmlFor="torpedo-body-mode" className="text-[11px] text-muted-strong">
                Modo
              </label>
              <select
                id="torpedo-body-mode"
                value={body.mode}
                onChange={(e) => patchBody({ mode: e.target.value as TorpedoBodyMode })}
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
              onChange={(depth) => patchBody({ depth })}
            />
            <RangeRow
              label="Suavizado unión trasera"
              value={body.blendPct}
              display={`${body.blendPct}%`}
              min={0}
              max={35}
              disabled={body.mode !== 'wrap360'}
              onChange={(blendPct) => patchBody({ blendPct })}
            />
            <RangeRow
              label="Posición horizontal"
              value={body.offsetXDeg}
              display={signed(body.offsetXDeg, '°')}
              min={-180}
              max={180}
              onChange={(offsetXDeg) => patchBody({ offsetXDeg })}
            />
            <RangeRow
              label="Posición vertical"
              value={body.offsetYPct}
              display={signed(body.offsetYPct, '%')}
              min={-60}
              max={60}
              onChange={(offsetYPct) => patchBody({ offsetYPct })}
            />
            <RangeRow
              label="Escala del diseño"
              value={body.scalePct}
              display={`${body.scalePct}%`}
              min={30}
              max={180}
              step={5}
              onChange={(scalePct) => patchBody({ scalePct })}
            />
            <RangeRow
              label="Rotación del diseño"
              value={body.rotationDeg}
              display={signed(body.rotationDeg, '°')}
              min={-180}
              max={180}
              onChange={(rotationDeg) => patchBody({ rotationDeg })}
            />

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-pressed={body.mirror}
                onClick={() => patchBody({ mirror: !body.mirror })}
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
                onClick={() => patchBody({ offsetXDeg: 0, offsetYPct: 0, rotationDeg: 0 })}
                className="rounded-lg border border-line bg-surface px-2.5 py-1 text-[10px] font-medium text-muted-strong transition-all hover:border-accent/40 focus:outline-none"
              >
                Centrar posición
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <label htmlFor="torpedo-body-finish" className="text-[11px] text-muted-strong">
                Grabado
              </label>
              <select
                id="torpedo-body-finish"
                value={body.finish}
                onChange={(e) => patchBody({ finish: e.target.value as TorpedoBodyFinish })}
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
    </div>
  );
}
