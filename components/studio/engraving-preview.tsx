'use client';

/* ============================================================================
 * VISTA PREVIA DEL GRABADO — carril real de la virola/banda (posiciones 6–7)
 * ----------------------------------------------------------------------------
 * El editor muestra el mate en 3/4: la zona de grabado queda casi de canto y
 * el diseño se lee mal. Esta mini vista dibuja EXACTAMENTE el carril que
 * recibe el láser:
 *   · Virola: anillo R_int → R_ext con el compositor canónico (ESCALA →
 *     ESPEJO → ROTACIÓN, máscara anular y tinte de quemado).
 *   · Torpedo: tira DESARROLLADA de la banda cónica, con el compositor de
 *     tira envolvente (trazo claro = zona hundida, negro = metal alto).
 *   · Fondo de metal con el acabado vigente para juzgar contraste y lectura.
 *   · El relieve se sombrea con el Normal Map y el AO/rugosidad sobre el color
 *     REAL del metal: el negro del archivo nunca se pinta como tinta.
 * Es una vista de CONTROL, no un render 3D: no reemplaza la escena, la explica.
 * ============================================================================ */

import { useEffect, useMemo, useRef } from 'react';
import { useEditorStore } from '@/lib/store/editor';
import { resolveMateModel } from '@/lib/catalog';
import {
  adaptiveLaserBurn,
  hexToRgb01,
  resolveVirolaPbr,
} from '@/lib/color';
import { composeEngravingCanvas } from '@/lib/compose-engraving';
import {
  composeTorpedoBandReliefMaps,
  TORPEDO_BAND_AO_INTENSITY,
  TORPEDO_BAND_CANVAS_H,
  TORPEDO_BAND_CANVAS_W,
  TORPEDO_BAND_ROUGHNESS_SURFACE,
} from '@/lib/torpedo-band-engraving';
import { torpedoDimensions } from '@/lib/torpedo-geometry';
import { formatRotationLabel } from '@/lib/design';
import { formatScaleLabel } from '@/lib/overflow';

/** Tamaño CSS de la vista previa (el canvas se dibuja a 2× para pantallas HD). */
const PREVIEW_CSS_PX = 116;
/** El Torpedo se lee mejor en una tira ancha (proporción del canvas de banda). */
const PREVIEW_TORPEDO_CSS_W = 174;
const PREVIEW_DPR = 2;
const PREVIEW_PX = PREVIEW_CSS_PX * PREVIEW_DPR;
const PREVIEW_TORPEDO_W_PX = PREVIEW_TORPEDO_CSS_W * PREVIEW_DPR;

/** Mezcla un HEX con blanco/negro para el degradé del metal (sin CSS color-mix). */
function mixHex(hex: string, target: 'white' | 'black', amount: number): string {
  const { r, g, b } = hexToRgb01(hex);
  const t = target === 'white' ? 1 : 0;
  const mix = (v: number) => Math.round((v + (t - v) * amount) * 255);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

/**
 * Sombreado 2D del relieve para la tira de control: el Normal Map aporta las
 * pendientes, el mapa de relieve aporta AO (R) y rugosidad (G), y el degradé
 * del metal real aporta el color. No pinta el negro del archivo; solo ilumina
 * o sombrea el bisel, como la escena 3D.
 */
function shadeBandReliefPreview(
  out: Uint8ClampedArray,
  normal: Uint8ClampedArray,
  relief: Uint8ClampedArray,
  width: number,
  height: number,
  metalHex: string,
): void {
  const { r, g, b } = hexToRgb01(metalHex);
  const baseR = r * 255;
  const baseG = g * 255;
  const baseB = b * 255;

  /* Luz principal de la escena (arriba-derecha) en espacio de la tira:
   * +x = +u (circunferencia), +y = +v (generatriz hacia la boca). */
  const Lx = 0.42;
  const Ly = 0.62;
  const Lz = 0.66;
  const lLen = Math.hypot(Lx, Ly, Lz);
  const lx = Lx / lLen;
  const ly = Ly / lLen;
  const lz = Lz / lLen;
  const hLen = Math.hypot(lx, ly, lz + 1);
  const hx = lx / hLen;
  const hy = ly / hLen;
  const hz = (lz + 1) / hLen;

  for (let y = 0; y < height; y++) {
    /* Mismo degradé vertical que el fondo metálico de la vista previa. */
    const t = height <= 1 ? 0 : y / (height - 1);
    let wr: number;
    let wg: number;
    let wb: number;
    if (t <= 0.3) {
      const a = 0.38 + (0.08 - 0.38) * (t / 0.3);
      wr = baseR + (255 - baseR) * a;
      wg = baseG + (255 - baseG) * a;
      wb = baseB + (255 - baseB) * a;
    } else if (t <= 0.6) {
      const a = 0.08 * (1 - (t - 0.3) / 0.3);
      wr = baseR + (255 - baseR) * a;
      wg = baseG + (255 - baseG) * a;
      wb = baseB + (255 - baseB) * a;
    } else {
      const a = 0.42 * ((t - 0.6) / 0.4);
      wr = baseR * (1 - a);
      wg = baseG * (1 - a);
      wb = baseB * (1 - a);
    }

    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      const nx = normal[idx] / 127.5 - 1;
      const ny = normal[idx + 1] / 127.5 - 1;
      const nz = normal[idx + 2] / 127.5 - 1;
      const h = relief[idx] / 255; // 1 = metal liso, 0 = fondo del trazo
      const rough = relief[idx + 1] / 255;
      const ao = 1 - TORPEDO_BAND_AO_INTENSITY * (1 - h);
      /* G va de 0.6 (superficie) a 1 (hundido): el brillo especular baja en
       * el fondo sin tocar el color del metal. */
      const gloss =
        1 -
        0.75 *
          Math.max(
            0,
            Math.min(
              1,
              (rough - TORPEDO_BAND_ROUGHNESS_SURFACE) /
                (1 - TORPEDO_BAND_ROUGHNESS_SURFACE),
            ),
          );
      const diff = Math.max(0, nx * lx + ny * ly + nz * lz);
      const spec =
        Math.pow(Math.max(0, nx * hx + ny * hy + nz * hz), 48) * 0.6 * gloss;
      const shade = (0.64 + 0.55 * diff) * ao;
      out[idx] = Math.min(255, wr * shade + 255 * spec * ao);
      out[idx + 1] = Math.min(255, wg * shade + 255 * spec * ao);
      out[idx + 2] = Math.min(255, wb * shade + 255 * spec * ao);
      out[idx + 3] = 255;
    }
  }
}

export default function EngravingPreview() {
  const int = useEditorStore((s) => s.intDiameter);
  const ext = useEditorStore((s) => s.extDiameter);
  const mateModel = useEditorStore((s) => s.mateModel);
  const metalPreset = useEditorStore((s) => s.metalPreset);
  const virolaColor = useEditorStore((s) => s.virolaColor);
  const rotation = useEditorStore((s) => s.design.rotation);
  const mirror = useEditorStore((s) => s.design.mirror);
  const scale = useEditorStore((s) => s.design.scale);
  const asset = useEditorStore((s) => s.designAsset);
  const torpedoBandInvert = useEditorStore((s) => s.torpedoBand.invert);

  /* Torpedo: banda cónica FIJA (cono Ø≈71.8 → brida Ø≈89.9); su tira se
   * muestra desarrollada, no como un anillo de virola. */
  const product = useMemo(() => resolveMateModel(mateModel), [mateModel]);
  const fixed = product.fixed;
  const ringInt = fixed ? fixed.engravingInnerDiameterMm : int;
  const ringExt = fixed ? fixed.engravingOuterDiameterMm : ext;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);

  /* Virola y banda comparten metal: fondo y quemado salen del acabado. */
  const ringColor = useMemo(
    () => resolveVirolaPbr(metalPreset, virolaColor).color,
    [metalPreset, virolaColor],
  );
  const burn = useMemo(() => adaptiveLaserBurn(virolaColor), [virolaColor]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sizeW = canvas.width;
    const sizeH = canvas.height;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, sizeW, sizeH);

    if (fixed) {
      /* Tira DESARROLLADA 360°: misma proporción que el canvas canónico de la
       * banda (2048×256). El anillo de la virola no aplica: el arte envuelve
       * el cono como panorama horizontal. */
      const bandW = sizeW - 16;
      const bandH = Math.max(
        12,
        bandW * (TORPEDO_BAND_CANVAS_H / TORPEDO_BAND_CANVAS_W),
      );
      const x = (sizeW - bandW) / 2;
      const y = (sizeH - bandH) / 2;

      // Sombra suave: separa la tira del panel sin dibujar un fondo cuadrado.
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
      ctx.shadowBlur = 9;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = 'rgba(0, 0, 0, 0.02)';
      ctx.fillRect(x, y, bandW, bandH);
      ctx.restore();

      // Metal: degradé vertical (luz arriba, sombra abajo) con el color REAL.
      const grad = ctx.createLinearGradient(0, y, 0, y + bandH);
      grad.addColorStop(0, mixHex(ringColor, 'white', 0.38));
      grad.addColorStop(0.3, mixHex(ringColor, 'white', 0.08));
      grad.addColorStop(0.6, ringColor);
      grad.addColorStop(1, mixHex(ringColor, 'black', 0.42));
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, bandW, bandH);

      // Grabado: MISMO compositor de tira que la escena (altura/normal + AO/
      // rugosidad, nunca color), con rotación/escala/espejo idénticos. El
      // sombreado usa esos mapas sobre el color REAL del metal.
      if (asset) {
        const bandPxW = Math.max(1, Math.round(bandW));
        const bandPxH = Math.max(1, Math.round(bandH));
        const heightCanvas = document.createElement('canvas');
        heightCanvas.width = bandPxW;
        heightCanvas.height = bandPxH;
        const normalCanvas = document.createElement('canvas');
        normalCanvas.width = bandPxW;
        normalCanvas.height = bandPxH;
        const dims = torpedoDimensions(product);
        composeTorpedoBandReliefMaps(
          { height: heightCanvas, normal: normalCanvas },
          asset.canvas,
          rotation,
          mirror,
          scale,
          dims.bandEngravingCircumferenceMm,
          dims.bandEngravingSlantMm,
          torpedoBandInvert,
        );

        const offscreen = offscreenRef.current ?? document.createElement('canvas');
        offscreenRef.current = offscreen;
        offscreen.width = bandPxW;
        offscreen.height = bandPxH;
        const offCtx = offscreen.getContext('2d');
        const normalCtx = normalCanvas.getContext('2d', {
          willReadFrequently: true,
        });
        const reliefCtx = heightCanvas.getContext('2d', {
          willReadFrequently: true,
        });
        if (offCtx && normalCtx && reliefCtx) {
          const normal = normalCtx.getImageData(0, 0, bandPxW, bandPxH).data;
          const relief = reliefCtx.getImageData(0, 0, bandPxW, bandPxH).data;
          const shaded = offCtx.createImageData(bandPxW, bandPxH);
          shadeBandReliefPreview(
            shaded.data,
            normal,
            relief,
            bandPxW,
            bandPxH,
            ringColor,
          );
          offCtx.putImageData(shaded, 0, 0);
          ctx.drawImage(offscreen, x, y, bandW, bandH);
        }
      } else {
        // Sin diseño: eje central punteado (frente de la banda, u = 0.5).
        ctx.save();
        ctx.setLineDash([3, 4]);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y + bandH / 2);
        ctx.lineTo(x + bandW, y + bandH / 2);
        ctx.stroke();
        ctx.restore();
      }

      // Bordes de la banda: boca (arriba) y brida (abajo).
      ctx.lineWidth = 1.25;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.beginPath();
      ctx.moveTo(x, y + 0.65);
      ctx.lineTo(x + bandW, y + 0.65);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.beginPath();
      ctx.moveTo(x, y + bandH - 0.65);
      ctx.lineTo(x + bandW, y + bandH - 0.65);
      ctx.stroke();
      return;
    }

    const size = sizeW;
    const C = size / 2;
    // 1.5 px de margen para que el borde no se corte contra el canvas.
    const rOut = C - 1.5;
    const rIn = rOut * (ringInt / ringExt);

    // Sombra suave: separa el anillo del panel sin dibujar un fondo cuadrado.
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 9;
    ctx.shadowOffsetY = 3;
    ctx.beginPath();
    ctx.arc(C, C, rOut, 0, Math.PI * 2);
    ctx.arc(C, C, rIn, 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.02)';
    ctx.fill();
    ctx.restore();

    // Anillo: degradé diagonal con el color REAL del metal vigente.
    const grad = ctx.createLinearGradient(C - rOut, C - rOut, C + rOut, C + rOut);
    grad.addColorStop(0, mixHex(ringColor, 'white', 0.38));
    grad.addColorStop(0.32, mixHex(ringColor, 'white', 0.08));
    grad.addColorStop(0.55, ringColor);
    grad.addColorStop(1, mixHex(ringColor, 'black', 0.42));
    ctx.beginPath();
    ctx.arc(C, C, rOut, 0, Math.PI * 2);
    ctx.arc(C, C, rIn, 0, Math.PI * 2, true);
    ctx.fillStyle = grad;
    ctx.fill();

    // Grabado: MISMO compositor que la escena (rotación, espejo, escala,
    // quemado adaptativo y máscara anular). Se recorta al anillo dibujado.
    if (asset) {
      const offscreen = offscreenRef.current ?? document.createElement('canvas');
      offscreenRef.current = offscreen;
      offscreen.width = size;
      offscreen.height = size;
      composeEngravingCanvas(
        offscreen,
        asset.canvas,
        rotation,
        mirror,
        scale,
        burn,
        ringInt / 2,
        ringExt / 2,
      );
      ctx.save();
      ctx.beginPath();
      ctx.arc(C, C, rOut, 0, Math.PI * 2);
      ctx.arc(C, C, rIn, 0, Math.PI * 2, true);
      ctx.clip();
      // El compositor entrega la textura del anillo (con su flip vertical de
      // lectura); la vista previa lo deshace para mostrar el archivo tal cual.
      ctx.translate(0, size);
      ctx.scale(1, -1);
      ctx.drawImage(offscreen, 0, 0);
      ctx.restore();
    } else {
      // Sin diseño: centro del carril punteado (la zona que ocupará el láser).
      ctx.save();
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(C, C, (rIn + rOut) / 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Bordes de chapa: lectura inmediata de R_int y R_ext.
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.beginPath();
    ctx.arc(C, C, rOut - 0.65, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.beginPath();
    ctx.arc(C, C, rIn + 0.65, 0, Math.PI * 2);
    ctx.stroke();
  }, [asset, burn, fixed, product, ringExt, ringInt, ringColor, mirror, rotation, scale, torpedoBandInvert]);

  return (
    <div className="flex items-center gap-3 rounded-lg border border-line bg-surface-soft p-2.5">
      <canvas
        ref={canvasRef}
        width={fixed ? PREVIEW_TORPEDO_W_PX : PREVIEW_PX}
        height={PREVIEW_PX}
        style={{
          width: fixed ? PREVIEW_TORPEDO_CSS_W : PREVIEW_CSS_PX,
          height: PREVIEW_CSS_PX,
        }}
        className="shrink-0"
        role="img"
        aria-label={
          fixed
            ? 'Vista previa de la tira desarrollada de la banda metálica'
            : 'Vista previa del carril de grabado sobre el anillo de la corona'
        }
      />
      <div className="min-w-0 space-y-1">
        <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-accent">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent" aria-hidden />
          Grabado láser
        </p>
        <p className="text-[11px] leading-relaxed text-muted-soft">
          {fixed ? 'Banda metálica · tira 360°' : 'Anillo de la corona'} · Ø
          {Math.round(ringInt)}–{Math.round(ringExt)} mm
        </p>
        {asset ? (
          <>
            <p className="truncate text-[11px] text-muted" title={asset.name}>
              {asset.name}
            </p>
            <p className="text-[11px] text-muted-soft">
              {formatRotationLabel(rotation)} · {formatScaleLabel(scale)}
              {mirror ? ' · espejo' : ''}
            </p>
          </>
        ) : (
          <p className="text-[11px] leading-relaxed text-muted-soft">
            Cargá un SVG o PNG para verlo acá y en el 3D.
          </p>
        )}
      </div>
    </div>
  );
}
