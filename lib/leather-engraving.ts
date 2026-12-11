/* ============================================================================
 * GRABADO HUNDIDO EN CUERO — compositor compartido Imperial / Torpedo
 * ----------------------------------------------------------------------------
 * Réplica de la función del prototipo `Mate_torpedo-v3.html`, con el relieve
 * ampliado a la resolución de horneado 4096×2048:
 *   1. Bisel fino de la máscara (blur 0.6 px) ⇒ borde del surco nítido.
 *   2. Oclusión ambiental con un blur más amplio (2 px).
 *   3. Sombreado direccional por pendiente (gradiente a ±2 px).
 *   4. Mapa de altura con grano de cuero marcado y surco hundido.
 *   5. Rugosidad diferenciada: cuero satinado (~0.65) vs. surco mate (~0.95).
 *   6. Normal map tangente derivado del MISMO mapa de altura (diseño + grano).
 *   7. Color con AO + luz rasante y leve calidez en el quemado.
 *
 * Los cuatro mapas resultantes se consumen así:
 *   · `color`     ⇒ `map` del material (el color base ya está horneado).
 *   · `height`    ⇒ `bumpMap` + `displacementMap` (hundido físico real).
 *   · `normal`    ⇒ `normalMap` (bisel y grano nítidos a cualquier zoom).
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
 * Amplitud del grano en el mapa de altura (escala 0–255). Se duplica respecto
 * del prototipo para que la superficie negra muestre textura marcada; el bisel
 * del grabado sigue pesando mucho más que el grano.
 */
export const LEATHER_BODY_GRAIN_AMPLITUDE = 0.9;

/**
 * Factores del material. `LEATHER_BODY_BUMP_SCALE_FACTOR` es ADIMENSIONAL
 * (multiplica la altura normalizada del mapa), igual que en el prototipo;
 * no se convierte a mm como el `displacementScale`.
 */
export const LEATHER_BODY_BUMP_SCALE_FACTOR = 1.65;
export const LEATHER_BODY_DISPLACEMENT_BIAS_FACTOR = 0.92;

/**
 * Radios del bisel y de la oclusión en el mapa 4096×2048. El bisel de 0.6 px
 * elimina el aspecto de aerógrafo; la oclusión de 2 px conserva la sombra
 * amplia del surco sin volver a difuminar el trazo.
 */
export const LEATHER_BODY_BEVEL_BLUR_PX = 0.6;
export const LEATHER_BODY_AO_BLUR_PX = 2;

/**
 * Pendiente del normal map por unidad del slider de profundidad. A la
 * profundidad canónica (0.026) la pendiente del bisel ronda 2.3, suficiente
 * para que la luz direccional marque el borde sin invertir el relieve.
 */
export const LEATHER_BODY_NORMAL_STRENGTH_PER_DEPTH = 90;

/**
 * Tesela de grano a 1024² (2× la referencia de 512²). Al muestrearse 1:1
 * sobre el mapa 4096×2048 la repetición física sigue siendo 4×2 y el grano
 * conserva exactamente el mismo tamaño que en el prototipo.
 */
const LEATHER_GRAIN_SIZE = 1024;
const LEATHER_GRAIN_DOTS = 24000 * 4;
const LEATHER_GRAIN_DOT_SCALE = LEATHER_GRAIN_SIZE / 512;
let grainCanvasCache: HTMLCanvasElement | null = null;

/**
 * Grano procedural de cuero COMPARTIDO por Imperial y Torpedo. Se genera una
 * sola vez por sesión. La tesela 1024² se repite 4×2 sobre el mapa 4096×2048
 * y se dibuja con wrap en los bordes para que la costura trasera no muestre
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
    const radius = (0.6 + Math.random() * 1.4) * LEATHER_GRAIN_DOT_SCALE;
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

/** Los cuatro canvases que produce el compositor para el material del cuerpo. */
export interface LeatherBodyEngravingTargets {
  color: HTMLCanvasElement;
  height: HTMLCanvasElement;
  roughness: HTMLCanvasElement;
  normal: HTMLCanvasElement;
}

export interface LeatherBodyEngravingInput {
  /** Diseño ya dibujado y enmascarado (fondo blanco + tinta oscura). */
  design: HTMLCanvasElement;
  /** Grano de cuero compartido (`leatherGrainCanvas`). */
  grain: HTMLCanvasElement;
  /** HEX del cuero resuelto por Materiales. */
  baseColorHex: string;
  /** Acabado del grabado sobre cuero. */
  finish: LeatherBodyFinish;
  /** Profundidad del slider: escala la pendiente del normal map. */
  depth: number;
}

function baseRgb(hex: string): { r: number; g: number; b: number } {
  const norm = normalizeHex(hex) ?? '#FFFFFF';
  const n = parseInt(norm.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

/** Campo de luminancia (0–255) de un canvas del tamaño del mapa. */
function luminanceField(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): Uint8ClampedArray {
  const field = new Uint8ClampedArray(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    field[p] = Math.round(
      0.299 * (data[i] ?? 0) +
        0.587 * (data[i + 1] ?? 0) +
        0.114 * (data[i + 2] ?? 0),
    );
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
): Uint8ClampedArray {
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
 * Escribe el normal map tangente (OpenGL, +Y arriba) en `out` a partir del
 * mapa de altura RGBA. El gradiente se envuelve en X (la textura es
 * `RepeatWrapping`) y se limita en Y. `strength` sale de la profundidad del
 * slider: un surco más profundo inclina más la normal y responde igual que el
 * `bumpMap`. Escribir sobre el `ImageData` final evita duplicar 33 MB en el
 * horneado a 4096×2048.
 */
export function writeLeatherNormalFromHeight(
  out: Uint8ClampedArray,
  height: Uint8ClampedArray | Uint8Array,
  width: number,
  heightPx: number,
  strength = 1,
): void {
  if (width <= 0 || heightPx <= 0) return;

  const s = Math.max(0, strength);

  for (let y = 0; y < heightPx; y++) {
    const yUp = y > 0 ? y - 1 : 0;
    const yDown = y < heightPx - 1 ? y + 1 : heightPx - 1;
    const row = y * width * 4;
    const rowUp = yUp * width * 4;
    const rowDown = yDown * width * 4;

    for (let x = 0; x < width; x++) {
      const xLeft = x > 0 ? x - 1 : width - 1;
      const xRight = x < width - 1 ? x + 1 : 0;

      /* Gradiente en coordenadas de CANVAS (y hacia abajo). CanvasTexture
       * sube la imagen con flipY, así que +v sube y `ny` invierte el signo. */
      const gx =
        ((height[row + xRight * 4] ?? 0) - (height[row + xLeft * 4] ?? 0)) /
        255 /
        2;
      const gy =
        ((height[rowDown + x * 4] ?? 0) - (height[rowUp + x * 4] ?? 0)) /
        255 /
        2;

      const nx = -gx * s;
      const ny = gy * s;
      const inv = 1 / Math.hypot(nx, ny, 1);
      const idx = row + x * 4;
      out[idx] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
}

/** Variante que devuelve un mapa nuevo (tests y consumidores simples). */
export function leatherNormalFromHeight(
  height: Uint8ClampedArray | Uint8Array,
  width: number,
  heightPx: number,
  strength = 1,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * heightPx * 4);
  writeLeatherNormalFromHeight(out, height, width, heightPx, strength);
  return out;
}

/**
 * Compone los mapas de color, altura, rugosidad y normal del cuero grabado.
 * Las dimensiones de salida son las del diseño (4096×2048).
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
  targets.normal.width = w;
  targets.normal.height = h;

  const colorCtx = targets.color.getContext('2d', { willReadFrequently: true });
  const heightCtx = targets.height.getContext('2d', { willReadFrequently: true });
  const roughCtx = targets.roughness.getContext('2d', { willReadFrequently: true });
  const normalCtx = targets.normal.getContext('2d', { willReadFrequently: true });
  if (!colorCtx || !heightCtx || !roughCtx || !normalCtx) {
    throw new Error('canvas no disponible');
  }

  /* Bisel fino y campo amplio para la oclusión: el trazo deja de verse como
   * aerógrafo, pero el hueco conserva su sombra. La luminancia alta es cuero
   * intacto; la baja, tinta/surco. */
  const bevelLum = blurredLuminance(input.design, w, h, LEATHER_BODY_BEVEL_BLUR_PX);
  const aoLum = blurredLuminance(input.design, w, h, LEATHER_BODY_AO_BLUR_PX);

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
  const inv255 = 1 / 255;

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
      const ink = 1 - (bevelLum[p] ?? 0) * inv255;
      const aoInk = 1 - (aoLum[p] ?? 0) * inv255;

      const hUp = (bevelLum[pyUp * w + px] ?? 0) * inv255;
      const hDown = (bevelLum[pyDown * w + px] ?? 0) * inv255;
      const hLeft = (bevelLum[py * w + pxLeft] ?? 0) * inv255;
      const hRight = (bevelLum[py * w + pxRight] ?? 0) * inv255;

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

  /* Normal map del relieve COMPLETO: el bisel del grabado y el grano del
   * cuero comparten la misma pendiente. Se calcula después de escribir la
   * altura para tomar el valor final de cada texel. */
  const normalImg = normalCtx.createImageData(w, h);
  const normalStrength =
    Math.max(0, input.depth) * LEATHER_BODY_NORMAL_STRENGTH_PER_DEPTH;
  writeLeatherNormalFromHeight(
    normalImg.data,
    heightImg.data,
    w,
    h,
    normalStrength,
  );
  normalCtx.putImageData(normalImg, 0, 0);
}
