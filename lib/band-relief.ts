/* ============================================================================
 * RELIEVE DE BANDAS METÁLICAS — matemática compartida Torpedo / Imperial
 * ----------------------------------------------------------------------------
 * Los dos mates graban la banda con una imagen de altura: el trazo CLARO se
 * hunde y el fondo OSCURO queda como superficie del metal. Este módulo reúne
 * las operaciones puras que antes vivían solo en el compositor del Torpedo:
 *   · luminancia invertida ⇒ altura (blanco = 0, negro = 255);
 *   · Normal Map tangente con pendiente en mm reales;
 *   · empaquetado R = altura (AO) y G = rugosidad;
 *   · suavizado del mapa de altura y helpers de canvas.
 * El color, el brillo y el metalness NUNCA salen de acá: los aporta el PBR de
 * Materiales. Cada producto decide después cómo mapear su tira (Torpedo:
 * panorama completo; Imperial: franja exterior de la banda).
 * ============================================================================ */

/** Suavizado canónico del mapa de altura a 2048 px de ancho. */
export const BAND_RELIEF_HEIGHT_BLUR_PX = 1.5;

/**
 * Luminancia INVERTIDA como mapa de altura RGBA (0–255). El blanco del archivo
 * es el trazo hundido (0) y el negro es la superficie del metal (255): así las
 * letras quedan grabadas hacia adentro y no como relieve saliente. El canal
 * alfa queda opaco.
 */
export function bandHeightFromLuminance(
  src: Uint8ClampedArray | Uint8Array,
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(src.length);
  for (let i = 0; i < src.length; i += 4) {
    const v =
      255 -
      Math.round(0.299 * src[i] + 0.587 * src[i + 1] + 0.114 * src[i + 2]);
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
