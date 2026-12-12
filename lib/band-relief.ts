/* ============================================================================
 * RELIEVE DE BANDAS METÁLICAS — matemática compartida Torpedo / Imperial
 * ----------------------------------------------------------------------------
 * Los dos mates graban la banda con una imagen de altura: el trazo CLARO se
 * hunde y el fondo OSCURO queda como superficie del metal. Este módulo reúne
 * las operaciones puras que antes vivían solo en el compositor del Torpedo:
 *   · normalización automática de la fuente (alfa / fondo claro ⇒ trazo claro
 *     sobre negro opaco) + diagnóstico de bajo contraste para la UI;
 *   · luminancia invertida ⇒ altura (blanco = 0, negro = 255), con polaridad
 *     configurable (bajo relieve / alto relieve);
 *   · Normal Map tangente con pendiente en mm reales;
 *   · empaquetado R = altura (AO) y G = rugosidad;
 *   · suavizado del mapa de altura y helpers de canvas.
 * El color, el brillo y el metalness NUNCA salen de acá: los aporta el PBR de
 * Materiales. Cada producto decide después cómo mapear su tira (Torpedo:
 * panorama completo; Imperial: franja exterior de la banda).
 * ============================================================================ */

/** Suavizado canónico del mapa de altura a 2048 px de ancho. */
export const BAND_RELIEF_HEIGHT_BLUR_PX = 1.5;

/** Alpha por encima del cual un píxel cuenta como opaco (0–255). */
export const BAND_SOURCE_OPAQUE_ALPHA = 10;

/**
 * Diferencia de luminancia (0–255) que cuenta como trazo respecto del fondo
 * dominante. Por debajo de `BAND_LOW_CONTRAST_MIN_RATIO` de píxeles con esa
 * diferencia, el relieve se considera casi plano.
 */
export const BAND_LOW_CONTRAST_DELTA = 16;

/** Fracción mínima de píxeles con trazo para que el relieve se note. */
export const BAND_LOW_CONTRAST_MIN_RATIO = 0.01;

/** Rectángulo de origen dentro de un canvas (p. ej. el contain-fit Torpedo). */
export interface BandSourceCrop {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Diagnóstico de la imagen de relieve ya normalizada. */
export interface BandSourceStats {
  /** true si el archivo tiene algún píxel transparente (alpha ≤ umbral). */
  hasAlpha: boolean;
  /** Proporción de píxeles opacos (0–1). */
  opaqueRatio: number;
  /** Luminancia media de los píxeles opacos del archivo (0–255). */
  averageLuminance: number;
  /** Luminancia media del borde del archivo (0–255). */
  backgroundLuminance: number;
  /** true si la imagen se invirtió para dejar el trazo claro sobre negro. */
  inverted: boolean;
  /** Fracción de píxeles que se separan del fondo ≥ `BAND_LOW_CONTRAST_DELTA`. */
  contrastRatio: number;
  /** true ⇒ la imagen quedó casi plana: el relieve no se va a notar. */
  lowContrast: boolean;
}

export interface NormalizedBandSource {
  canvas: HTMLCanvasElement;
  stats: BandSourceStats;
}

function pixelLuminance(r: number, g: number, b: number): number {
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

/**
 * Normaliza píxeles RGBA de una imagen de relieve al contrato del pipeline:
 * **trazo claro sobre fondo negro opaco**.
 *   · CON alfa: la luminancia media de los píxeles opacos decide. Trazo oscuro
 *     ⇒ se compone sobre blanco y se invierte (así el trazo queda claro y la
 *     transparencia negra). Trazo claro ⇒ se compone directo sobre negro.
 *   · SIN alfa: si el fondo (marco/esquinas) es claro (>128) se invierte; si
 *     es oscuro se deja tal cual.
 * La salida es gris (R=G=B) y opaca: el mapa de altura solo necesita
 * luminancia. `stats.lowContrast` avisa si, aun normalizada, la imagen quedó
 * casi plana (<1 % de píxeles separados del fondo dominante).
 */
export function normalizeBandSourcePixels(
  src: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
): { data: Uint8ClampedArray; stats: BandSourceStats } {
  const total = Math.max(0, Math.floor(width * height));
  const out = new Uint8ClampedArray(Math.max(0, src.length));
  if (total === 0) {
    return {
      data: out,
      stats: {
        hasAlpha: false,
        opaqueRatio: 0,
        averageLuminance: 0,
        backgroundLuminance: 0,
        inverted: false,
        contrastRatio: 0,
        lowContrast: true,
      },
    };
  }

  let opaque = 0;
  let transparent = 0;
  let sumOpaqueLum = 0;
  for (let p = 0; p < total; p++) {
    const i = p * 4;
    const alpha = src[i + 3] ?? 0;
    if (alpha > BAND_SOURCE_OPAQUE_ALPHA) {
      opaque++;
      sumOpaqueLum += pixelLuminance(src[i] ?? 0, src[i + 1] ?? 0, src[i + 2] ?? 0);
    } else {
      transparent++;
    }
  }
  const hasAlpha = transparent > 0;
  const averageLuminance = opaque > 0 ? sumOpaqueLum / opaque : 255;

  /* Fondo: promedio del marco exterior (solo píxeles opacos). En archivos con
   * alfa el fondo semántico es la transparencia (negro), así que el marco no
   * decide la polaridad. */
  let borderSum = 0;
  let borderCount = 0;
  const sampleBorder = (x: number, y: number): void => {
    const i = (y * width + x) * 4;
    if ((src[i + 3] ?? 0) <= BAND_SOURCE_OPAQUE_ALPHA) return;
    borderSum += pixelLuminance(src[i] ?? 0, src[i + 1] ?? 0, src[i + 2] ?? 0);
    borderCount++;
  };
  for (let x = 0; x < width; x++) {
    sampleBorder(x, 0);
    if (height > 1) sampleBorder(x, height - 1);
  }
  for (let y = 1; y < height - 1; y++) {
    sampleBorder(0, y);
    if (width > 1) sampleBorder(width - 1, y);
  }
  const backgroundLuminance = borderCount > 0 ? borderSum / borderCount : averageLuminance;

  /* CON alfa manda la tinta; SIN alfa manda el fondo. El objetivo siempre es
   * el mismo: el trazo claro y el fondo negro. */
  const inverted = hasAlpha ? averageLuminance < 128 : backgroundLuminance > 128;

  const histogram = new Uint32Array(256);
  for (let p = 0; p < total; p++) {
    const i = p * 4;
    const alpha = (src[i + 3] ?? 0) / 255;
    const lum = pixelLuminance(src[i] ?? 0, src[i + 1] ?? 0, src[i + 2] ?? 0);
    /* Componer sobre blanco y luego invertir equivale a (255−lum)·α; componer
     * sobre negro equivale a lum·α. Ambas ramas dejan la transparencia en 0. */
    const value = hasAlpha
      ? inverted
        ? (255 - lum) * alpha
        : lum * alpha
      : inverted
        ? 255 - lum
        : lum;
    const byte = Math.max(0, Math.min(255, Math.round(value)));
    out[i] = byte;
    out[i + 1] = byte;
    out[i + 2] = byte;
    out[i + 3] = 255;
    histogram[byte]++;
  }

  let mode = 0;
  for (let v = 1; v < 256; v++) {
    if (histogram[v] > histogram[mode]) mode = v;
  }
  let contrastCount = 0;
  for (let v = 0; v < 256; v++) {
    if (Math.abs(v - mode) >= BAND_LOW_CONTRAST_DELTA) contrastCount += histogram[v];
  }
  const contrastRatio = contrastCount / total;

  return {
    data: out,
    stats: {
      hasAlpha,
      opaqueRatio: opaque / total,
      averageLuminance,
      backgroundLuminance,
      inverted,
      contrastRatio,
      lowContrast: contrastRatio < BAND_LOW_CONTRAST_MIN_RATIO,
    },
  };
}

/**
 * Cache de la imagen normalizada por canvas y recorte. El asset de sesión no
 * se muta después de cargarse, así que el resultado es estable entre renders,
 * cambios de rotación/escala y la UI de diagnóstico.
 */
const normalizedSourceCache = new WeakMap<
  HTMLCanvasElement,
  Map<string, NormalizedBandSource | null>
>();

function cropCacheKey(crop: BandSourceCrop | null): string {
  if (!crop) return 'full';
  return `${Math.round(crop.x)}:${Math.round(crop.y)}:${Math.round(crop.w)}:${Math.round(crop.h)}`;
}

function sanitizeCrop(source: HTMLCanvasElement, crop: BandSourceCrop | null): BandSourceCrop {
  const sourceW = source.width;
  const sourceH = source.height;
  if (!crop) return { x: 0, y: 0, w: sourceW, h: sourceH };
  const x = Math.max(0, Math.min(sourceW - 1, Math.floor(crop.x)));
  const y = Math.max(0, Math.min(sourceH - 1, Math.floor(crop.y)));
  const right = Math.max(x + 1, Math.min(sourceW, Math.ceil(crop.x + crop.w)));
  const bottom = Math.max(y + 1, Math.min(sourceH, Math.ceil(crop.y + crop.h)));
  return { x, y, w: right - x, h: bottom - y };
}

/**
 * Rasteriza el recorte (o el canvas completo) y devuelve una copia normalizada
 * a "trazo claro sobre negro opaco" + su diagnóstico. Client-only: sin DOM
 * devuelve null (los compositores simplemente no dibujan relieve).
 */
export function normalizeBandReliefCanvas(
  source: HTMLCanvasElement,
  crop: BandSourceCrop | null = null,
): NormalizedBandSource | null {
  if (typeof document === 'undefined') return null;
  if (source.width <= 0 || source.height <= 0) return null;

  const key = cropCacheKey(crop);
  let cache = normalizedSourceCache.get(source);
  if (!cache) {
    cache = new Map();
    normalizedSourceCache.set(source, cache);
  }
  const cached = cache.get(key);
  if (cached !== undefined) return cached;

  const area = sanitizeCrop(source, crop);
  if (area.w <= 0 || area.h <= 0) {
    cache.set(key, null);
    return null;
  }

  const canvas = document.createElement('canvas');
  canvas.width = area.w;
  canvas.height = area.h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    cache.set(key, null);
    return null;
  }
  ctx.clearRect(0, 0, area.w, area.h);
  ctx.drawImage(source, area.x, area.y, area.w, area.h, 0, 0, area.w, area.h);

  const image = ctx.getImageData(0, 0, area.w, area.h);
  const normalized = normalizeBandSourcePixels(image.data, area.w, area.h);
  image.data.set(normalized.data);
  ctx.putImageData(image, 0, 0);

  const result: NormalizedBandSource = { canvas, stats: normalized.stats };
  cache.set(key, result);
  return result;
}

/** Diagnóstico de la imagen ya normalizada (lo consume la UI). */
export function bandReliefStats(
  source: HTMLCanvasElement,
  crop: BandSourceCrop | null = null,
): BandSourceStats | null {
  return normalizeBandReliefCanvas(source, crop)?.stats ?? null;
}

/**
 * Luminancia INVERTIDA como mapa de altura RGBA (0–255). El blanco del archivo
 * normalizado es el trazo hundido (0) y el negro es la superficie del metal
 * (255): así las letras quedan grabadas hacia adentro y no como relieve
 * saliente. `invert = true` invierte la polaridad (alto relieve: el trazo
 * sube). El canal alfa queda opaco.
 */
export function bandHeightFromLuminance(
  src: Uint8ClampedArray | Uint8Array,
  invert = false,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < src.length; i += 4) {
    const lum = Math.round(
      0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2],
    );
    const v = invert ? lum : 255 - lum;
    out[i] = v;
    out[i + 1] = v;
    out[i + 2] = v;
    out[i + 3] = 255;
  }
  return out;
}

/**
 * Normal Map (espacio tangente, convención OpenGL: +Y hacia arriba) derivado
 * del mapa de altura. `+u` recorre la circunferencia y `+v` sube por la
 * generatriz. La pendiente se calcula con los mm REALES de la tira: así el
 * bisel se ve igual en el editor, la Ficha HD y el visor. El gradiente se
 * envuelve en X (la textura es Repeat) y se limita en Y (los bordes son lisos).
 */
export function bandNormalFromHeight(
  height: Uint8ClampedArray | Uint8Array,
  width: number,
  heightPx: number,
  circumferenceMm: number,
  slantMm: number,
  depthMm: number,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * heightPx * 4);
  if (width <= 0 || heightPx <= 0) return out;

  const circumference = Math.max(1e-3, circumferenceMm);
  const slant = Math.max(1e-3, slantMm);
  const depth = Math.max(0, depthMm);
  const scaleX = (depth * width) / circumference;
  const scaleY = (depth * heightPx) / slant;
  const at = (x: number, y: number): number => {
    const cx = ((x % width) + width) % width;
    const cy = y < 0 ? 0 : y >= heightPx ? heightPx - 1 : y;
    return height[(cy * width + cx) * 4] / 255;
  };

  for (let y = 0; y < heightPx; y++) {
    for (let x = 0; x < width; x++) {
      /* Gradiente en coordenadas de CANVAS (y hacia abajo). El CanvasTexture
       * sube la imagen con flipY, así que +v sube: ny invierte el signo. */
      const gx = (at(x + 1, y) - at(x - 1, y)) * 0.5;
      const gy = (at(x, y + 1) - at(x, y - 1)) * 0.5;
      const nx = -gx * scaleX;
      const ny = gy * scaleY;
      const inv = 1 / Math.hypot(nx, ny, 1);
      const idx = (y * width + x) * 4;
      out[idx] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }
  return out;
}

/**
 * Empaqueta el mapa de altura en los canales que consume el material:
 *   · R = altura (aoMap: 1 = metal liso, 0 = fondo hundido);
 *   · G = rugosidad (`surfaceRoughness` en la superficie, 1 en lo hundido);
 *   · B = altura (para que el mapa siga siendo legible como altura).
 * El alfa queda opaco. Se usa el MISMO mapa suavizado para AO y rugosidad.
 */
export function bandReliefFromHeight(
  src: Uint8ClampedArray | Uint8Array,
  surfaceRoughness: number,
): Uint8ClampedArray {
  const surface = Math.min(1, Math.max(0, surfaceRoughness));
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < src.length; i += 4) {
    const h = src[i] / 255;
    const rough = surface + (1 - surface) * (1 - h);
    out[i] = src[i];
    out[i + 1] = Math.round(rough * 255);
    out[i + 2] = src[i];
    out[i + 3] = 255;
  }
  return out;
}

/**
 * Suaviza un mapa de altura RGBA con el filtro de canvas. El bisel no es un
 * borde duro de 1 píxel: la transición permite que la luz la lea como una
 * pendiente continua. Devuelve null si no hay DOM/canvas disponible.
 */
export function blurHeightPixels(
  height: Uint8ClampedArray,
  width: number,
  heightPx: number,
  blurPx: number,
): Uint8ClampedArray | null {
  if (typeof document === 'undefined' || width <= 0 || heightPx <= 0) return null;

  const raw = document.createElement('canvas');
  raw.width = width;
  raw.height = heightPx;
  const rawCtx = raw.getContext('2d', { willReadFrequently: true });
  if (!rawCtx) return null;
  const rawImg = rawCtx.createImageData(width, heightPx);
  rawImg.data.set(height);
  rawCtx.putImageData(rawImg, 0, 0);

  const smooth = document.createElement('canvas');
  smooth.width = width;
  smooth.height = heightPx;
  const smoothCtx = smooth.getContext('2d', { willReadFrequently: true });
  if (!smoothCtx) return null;
  smoothCtx.filter = `blur(${Math.max(0, blurPx).toFixed(2)}px)`;
  smoothCtx.drawImage(raw, 0, 0);
  smoothCtx.filter = 'none';
  return smoothCtx.getImageData(0, 0, width, heightPx).data;
}

/** Canvas RGBA listo para usarse como CanvasTexture (datos, no color). */
export function rgbaCanvas(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): HTMLCanvasElement | null {
  if (typeof document === 'undefined' || width <= 0 || height <= 0) return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  const img = ctx.createImageData(width, height);
  img.data.set(data);
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/**
 * Copia un canvas de trabajo al tamaño final de la vista previa o la Ficha.
 * La composición SIEMPRE se hace a resolución de relieve; si el destino es más
 * chico, se remuestrea con suavizado alto.
 */
export function writeScaledCanvas(
  target: HTMLCanvasElement,
  source: HTMLCanvasElement,
  width: number,
  height: number,
): void {
  if (target.width !== width) target.width = width;
  if (target.height !== height) target.height = height;
  const ctx = target.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, width, height);
}
