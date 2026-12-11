/* ============================================================================
 * GRABADO HUNDIDO EN CUERO — compositor compartido Imperial / Torpedo
 * ----------------------------------------------------------------------------
 * Réplica de la nueva función del prototipo `Mate_torpedo-v3.html`:
 *   1. Bisel suave de la máscara (blur 2 px) ⇒ intensidad del surco.
 *   2. Oclusión ambiental con un blur más amplio (5 px).
 *   3. Sombreado direccional por pendiente (gradiente a ±2 px).
 *   4. Mapa de altura con grano de cuero marcado y surco hundido.
 *   5. Rugosidad diferenciada: cuero satinado (~0.65) vs. surco mate (~0.95).
 *   6. Color con AO + luz rasante y leve calidez en el quemado.
 *
 * Los tres mapas resultantes se consumen así:
 *   · `color`     ⇒ `map` del material (el color base ya está horneado).
 *   · `height`    ⇒ `bumpMap` + `displacementMap` (hundido físico real).
 *   · `roughness` ⇒ `roughnessMap` (con `roughness = 1` en el material).
 *
 * El diseño de entrada llega YA dibujado y enmascarado por cada modelo
 * (fondo blanco, tinta oscura); acá solo se interpreta su luminancia.
 *
 * Imperial y Torpedo comparten ESTE compositor, el grano y la densidad de
 * malla: la única diferencia es el perfil y la máscara de cada cuerpo.
 * ============================================================================ */

import { normalizeHex } from '@/lib/color';

export type LeatherBodyFinish = 'bajorrelieve' | 'claro';

/* -------------------------------------------------------------------------- */
/* Contrato compartido del cuerpo de cuero                                    */
/* -------------------------------------------------------------------------- */

/** Malla del cuerpo: 160 pasos verticales × 320 segmentos radiales. */
export const LEATHER_BODY_LATHE_STEPS = 160;
export const LEATHER_BODY_LATHE_SEGMENTS = 320;

/** Rugosidad del cuero intacto (satinado) y del fondo del surco (mate). */
export const LEATHER_BODY_ROUGHNESS_SURFACE = 166; // ≈ 0.65
export const LEATHER_BODY_ROUGHNESS_CARVED = 242; // ≈ 0.95

/**
 * Amplitud del grano en el mapa de altura (escala 0–255). Mismo valor del
 * prototipo: el relieve del cuero tiene que leerse sin tapar el bisel del
 * grabado. Un grano más alto convierte la superficie en ruido y la vuelve
 * borrosa bajo la luz.
 */
export const LEATHER_BODY_GRAIN_AMPLITUDE = 0.45;

/**
 * Factores del material. `LEATHER_BODY_BUMP_SCALE_FACTOR` es ADIMENSIONAL
 * (multiplica la altura normalizada del mapa), igual que en el prototipo;
 * no se convierte a mm como el `displacementScale`.
 */
export const LEATHER_BODY_BUMP_SCALE_FACTOR = 1.65;
export const LEATHER_BODY_DISPLACEMENT_BIAS_FACTOR = 0.92;

const LEATHER_GRAIN_SIZE = 512;
const LEATHER_GRAIN_DOTS = 24000;
let grainCanvasCache: HTMLCanvasElement | null = null;

/**
 * Grano procedural de cuero COMPARTIDO por Imperial y Torpedo. Se genera una
 * sola vez por sesión. La tesela 512² se repite 4×2 sobre el mapa 2048×1024 y
 * se dibuja con wrap en los bordes para que la costura trasera no muestre
 * cortes de patrón.
 */
export function leatherGrainCanvas(): HTMLCanvasElement {
  if (grainCanvasCache) return grainCanvasCache;

  const canvas = document.createElement('canvas');
  canvas.width = LEATHER_GRAIN_SIZE;
  canvas.height = LEATHER_GRAIN_SIZE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('canvas no disponible');

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, LEATHER_GRAIN_SIZE, LEATHER_GRAIN_SIZE);

  const size = LEATHER_GRAIN_SIZE;
  for (let i = 0; i < LEATHER_GRAIN_DOTS; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const radius = 0.6 + Math.random() * 1.4;
    /* Mismo contraste del prototipo: un grano más duro se ve como ruido. */
    const shade = Math.random() > 0.5 ? 145 : 110;
    ctx.fillStyle = `rgb(${shade}, ${shade}, ${shade})`;

    for (const dx of x < radius ? [0, size] : x > size - radius ? [0, -size] : [0]) {
      for (const dy of y < radius ? [0, size] : y > size - radius ? [0, -size] : [0]) {
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  grainCanvasCache = canvas;
  return canvas;
}

/** Categoría del slider de profundidad, con los mismos cortes del prototipo. */
export function bodyEngravingDepthLabel(depth: number): string {
  if (depth <= 0.015) return 'Suave';
  if (depth <= 0.024) return 'Media';
  if (depth <= 0.034) return 'Media-Alta';
  return 'Profunda';
}

/** Los tres canvases que produce el compositor para el material del cuerpo. */
export interface LeatherBodyEngravingTargets {
  color: HTMLCanvasElement;
  height: HTMLCanvasElement;
  roughness: HTMLCanvasElement;
}

export interface LeatherBodyEngravingInput {
  /** Diseño ya dibujado y enmascarado (fondo blanco + tinta oscura). */
  design: HTMLCanvasElement;
  /** Grano de cuero 512×512 compartido (`leatherGrainCanvas`). */
  grain: HTMLCanvasElement;
  /** HEX del cuero resuelto por Materiales. */
  baseColorHex: string;
  /** Acabado del grabado sobre cuero. */
  finish: LeatherBodyFinish;
}

function baseRgb(hex: string): { r: number; g: number; b: number } {
  const norm = normalizeHex(hex) ?? '#FFFFFF';
  const n = parseInt(norm.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

/** Campo de luminancia normalizado (0–1) de un canvas del tamaño del mapa. */
function luminanceField(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): Float32Array {
  const field = new Float32Array(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    field[p] =
      (0.299 * (data[i] ?? 0) +
        0.587 * (data[i + 1] ?? 0) +
        0.114 * (data[i + 2] ?? 0)) /
      255;
  }
  return field;
}

/**
 * Copia la máscara aplicando el blur del prototipo y devuelve su luminancia.
 * La fuente se dibuja con repetición horizontal para que el desenfoque cruce
 * la costura trasera (u=0/1) sin dejar una franja blanca sin grabar.
 */
function blurredLuminance(
  source: HTMLCanvasElement,
  width: number,
  height: number,
  blurPx: number,
): Float32Array {
  const pad = Math.ceil(blurPx * 3);

  /* 1. Copia la máscara tres veces (izquierda/centro/derecha) sin filtro. */
  const padded = document.createElement('canvas');
  padded.width = width + pad * 2;
  padded.height = height;
  const paddedCtx = padded.getContext('2d', { willReadFrequently: true });
  if (!paddedCtx) throw new Error('canvas no disponible');
  paddedCtx.fillStyle = '#ffffff';
  paddedCtx.fillRect(0, 0, padded.width, padded.height);
  for (const dx of [-width, 0, width]) paddedCtx.drawImage(source, pad + dx, 0);

  /* 2. Un único blur sobre la copia ya repetida: la costura queda continua. */
  const canvas = document.createElement('canvas');
  canvas.width = padded.width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('canvas no disponible');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.filter = `blur(${blurPx}px)`;
  ctx.drawImage(padded, 0, 0);
  return luminanceField(
    ctx.getImageData(pad, 0, width, height).data,
    width,
    height,
  );
}

/**
 * Compone los mapas de color, altura y rugosidad del cuero grabado.
 * Las dimensiones de salida son las del diseño (2048×1024).
 */
export function composeLeatherBodyEngraving(
  targets: LeatherBodyEngravingTargets,
  input: LeatherBodyEngravingInput,
): void {
  const w = input.design.width;
  const h = input.design.height;
  targets.color.width = w;
  targets.color.height = h;
  targets.height.width = w;
  targets.height.height = h;
  targets.roughness.width = w;
  targets.roughness.height = h;

  const colorCtx = targets.color.getContext('2d', { willReadFrequently: true });
  const heightCtx = targets.height.getContext('2d', { willReadFrequently: true });
  const roughCtx = targets.roughness.getContext('2d', { willReadFrequently: true });
  if (!colorCtx || !heightCtx || !roughCtx) throw new Error('canvas no disponible');

  /* Bisel (2 px) y campo amplio para la oclusión (5 px): los mismos radios del
   * prototipo. La luminancia alta es cuero intacto; la baja, tinta/surco. */
  const bevelLum = blurredLuminance(input.design, w, h, 2);
  const aoLum = blurredLuminance(input.design, w, h, 5);

  const grainCtx = input.grain.getContext('2d', { willReadFrequently: true });
  if (!grainCtx) throw new Error('canvas no disponible');
  const grain = grainCtx.getImageData(0, 0, input.grain.width, input.grain.height).data;
  const grainW = input.grain.width;
  const grainH = input.grain.height;

  const colorImg = colorCtx.createImageData(w, h);
  const heightImg = heightCtx.createImageData(w, h);
  const roughImg = roughCtx.createImageData(w, h);

  const base = baseRgb(input.baseColorHex);
  const carved = input.finish === 'bajorrelieve';

  /* Tinta clara / dorada tenue del acabado `claro` (misma mezcla del prototipo). */
  const targetR = Math.min(255, Math.max(195, base.r + 145));
  const targetG = Math.min(255, Math.max(168, base.g + 125));
  const targetB = Math.min(255, Math.max(120, base.b + 85));

  for (let py = 0; py < h; py++) {
    const pyUp = Math.max(0, py - 2);
    const pyDown = Math.min(h - 1, py + 2);
    const grainRow = ((py % grainH) * grainW) * 4;

    for (let px = 0; px < w; px++) {
      const p = py * w + px;
      const idx = p * 4;
      const pxLeft = (px - 2 + w) % w;
      const pxRight = (px + 2) % w;

      /* Intensidad del grabado: 0 = superficie intacta, 1 = fondo del surco. */
      const ink = 1 - (bevelLum[p] ?? 0);
      const aoInk = 1 - (aoLum[p] ?? 0);

      const hUp = bevelLum[pyUp * w + px] ?? 0;
      const hDown = bevelLum[pyDown * w + px] ?? 0;
      const hLeft = bevelLum[py * w + pxLeft] ?? 0;
      const hRight = bevelLum[py * w + pxRight] ?? 0;

      /* Pared en sombra arriba / labio iluminado abajo, como el prototipo. */
      const slopeY = hDown - hUp;
      const slopeX = hRight - hLeft;
      const rimLight = slopeY * 0.42 + slopeX * 0.18;

      /* Grano del cuero, aplanado dentro del surco por la presión del cuño. */
      const grainRaw = (grain[grainRow + (px % grainW) * 4] ?? 128) - 128;
      const grainOffset = grainRaw * (1 - ink * 0.72);

      /* Rugosidad compartida: superficie satinada (~0.65) que atrapa brillos,
       * fondo del surco bien mate (~0.95) que absorbe la luz. Sin ruido de
       * grano: así el brillo especular queda limpio y define el relieve. */
      const roughValue = Math.max(
        120,
        Math.min(
          252,
          Math.round(
            LEATHER_BODY_ROUGHNESS_SURFACE +
              (LEATHER_BODY_ROUGHNESS_CARVED - LEATHER_BODY_ROUGHNESS_SURFACE) * ink,
          ),
        ),
      );

      if (carved) {
        /* 1. Altura: 235 = superficie, 15 = fondo hundido. */
        const baseSurfaceH = 235 + grainOffset * LEATHER_BODY_GRAIN_AMPLITUDE;
        const heightValue = Math.max(
          0,
          Math.min(255, Math.round(baseSurfaceH - ink * 215)),
        );
        heightImg.data[idx] = heightValue;
        heightImg.data[idx + 1] = heightValue;
        heightImg.data[idx + 2] = heightValue;
        heightImg.data[idx + 3] = 255;

        roughImg.data[idx] = roughValue;
        roughImg.data[idx + 1] = roughValue;
        roughImg.data[idx + 2] = roughValue;
        roughImg.data[idx + 3] = 255;

        /* 3. Color: oclusión en el hueco + brillo en el labio inferior. */
        const aoShadow = 1 - (ink * 0.62 + aoInk * 0.22);
        const directionalShade = 1 + rimLight * 0.65;
        const totalShade = Math.max(0.14, Math.min(1.22, aoShadow * directionalShade));
        const warmBoost = ink * 4.5;

        colorImg.data[idx] = Math.min(255, Math.round(base.r * totalShade + warmBoost));
        colorImg.data[idx + 1] = Math.min(
          255,
          Math.round(base.g * totalShade + warmBoost * 0.45),
        );
        colorImg.data[idx + 2] = Math.min(255, Math.round(base.b * totalShade));
        colorImg.data[idx + 3] = 255;
      } else {
        /* Grabado claro / dorado tenue hundido. */
        const baseSurfaceH = 230 + grainOffset * LEATHER_BODY_GRAIN_AMPLITUDE;
        const heightValue = Math.max(
          0,
          Math.min(255, Math.round(baseSurfaceH - ink * 175)),
        );
        heightImg.data[idx] = heightValue;
        heightImg.data[idx + 1] = heightValue;
        heightImg.data[idx + 2] = heightValue;
        heightImg.data[idx + 3] = 255;

        roughImg.data[idx] = roughValue;
        roughImg.data[idx + 1] = roughValue;
        roughImg.data[idx + 2] = roughValue;
        roughImg.data[idx + 3] = 255;

        const edgeAO = 1 - Math.max(0, aoInk - ink) * 0.55;
        const directionalShade = 1 + rimLight * 0.55;
        const mod = edgeAO * directionalShade;

        const mixR = base.r + (targetR - base.r) * ink * 0.88;
        const mixG = base.g + (targetG - base.g) * ink * 0.88;
        const mixB = base.b + (targetB - base.b) * ink * 0.88;

        colorImg.data[idx] = Math.max(0, Math.min(255, Math.round(mixR * mod)));
        colorImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(mixG * mod)));
        colorImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(mixB * mod)));
        colorImg.data[idx + 3] = 255;
      }
    }
  }

  colorCtx.putImageData(colorImg, 0, 0);
  heightCtx.putImageData(heightImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);
}
