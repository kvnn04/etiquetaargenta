/* ============================================================================
 * RE-ENCODACIÓN DE ASSETS DEL ENLACE — client-only (posición 10A)
 * ÚNICA FUENTE: spec_ficha_comercial_interactiva_shareable_link.md §3-R3/§6
 * ----------------------------------------------------------------------------
 * R3: al publicar, las texturas se re-encodan (máx 1024², formato optimizado,
 * ≤300 KB por variante). El canvas del asset de sesión es 2048² contain-fit
 * (pos 6, para la vista en vivo nítida); acá se baja a la escalera del enlace:
 * PNG (preserva el alpha para la máscara anular) → si excede los 300 KB,
 * re-escalo a 768² → 512² (la escalera baja el peso SIN atajar por formatos
 * con pérdida: el alpha del resize directo PNG es el resultado más predecible
 * para el visor interactivo).
 * El ORIGINAL persistido (decisión 10A: regenerar en sesiones futuras) es un
 * PNG SIN pérdida a 1024² — el snapshot de pos 6 ya rasteriza SVG/PNG a su
 * resolución FINAL y una re-creación fiel de un SVG original (vectores)
 * excede el MVP (queda abierto para iter).
 * ============================================================================ */

/** Cota R3 EXACTA del enlace (igual al chequeo del route en POST /api/links). */
export const LINK_TEXTURE_MAX_BYTES = 300 * 1024;

/** Cota de las imágenes fuente Imperial (cuerpo/banda) congeladas en el link. */
export const LINK_DESIGN_TEXTURE_MAX_BYTES = 300 * 1024;

/** Tope del bucket `designs` (migración 0004) — la referencia del ORIGINAL. */
export const LINK_ORIGINAL_MAX_BYTES = 10 * 1024 * 1024;

export interface EncodedLinkAsset {
  base64: string; // SIN wrapper data-URL (el route lo tolera igual)
  mime: string;
  bytes: number;
  width: number;
  height: number;
}

function dataUrlToEncoded(dataUrl: string, width: number, height: number): EncodedLinkAsset | null {
  const marker = 'base64,';
  const idx = dataUrl.indexOf(marker);
  if (idx < 0) return null;
  const base64 = dataUrl.slice(idx + marker.length);
  const binaryLength = typeof atob === 'function' ? atob(base64).length : base64.length * 0.75;
  return {
    base64,
    mime: dataUrl.slice(5, idx - 1),
    bytes: binaryLength,
    width,
    height,
  };
}

/** Clona el canvas re-escalado a `side`² (contain no cambia: ya es cuadrado). */
function scaledCanvas(source: HTMLCanvasElement, side: number): HTMLCanvasElement {
  const target = document.createElement('canvas');
  target.width = side;
  target.height = side;
  const ctx = target.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, side, side);
  }
  return target;
}

/**
 * Textura del ENLACE: PNG con alpha dentro de los 300 KB (R3) escalando en
 * la escalera 1024/768/512. Null ⇒ todo excedió (el modal muestra el error
 * honesto: diseño demasiado denso — el taller simplifica el vector).
 */
export async function encodeLinkTexture(
  canvas: HTMLCanvasElement,
  maxBytes: number = LINK_TEXTURE_MAX_BYTES,
): Promise<EncodedLinkAsset | null> {
  const ladder = [Math.min(canvas.width || 1024, 1024), 768, 512];
  for (const side of ladder) {
    const target = side >= canvas.width ? canvas : scaledCanvas(canvas, side);
    const encoded = dataUrlToEncoded(target.toDataURL('image/png'), target.width, target.height);
    if (encoded && encoded.bytes <= maxBytes) return encoded;
  }
  return null;
}

/**
 * ORIGINAL persistido: PNG sin pérdida a 1024² (≤10 MB del bucket `designs`).
 * El asset de sesión es 2048² para la vista en vivo; el original del enlace
 * conserva la cota histórica de 1024² (un PNG 2048² denso podría superar los
 * 10 MB). La escalera del enlace y el original quedan así alineados.
 */
export async function encodeOriginalFromCanvas(
  canvas: HTMLCanvasElement,
  maxBytes: number = LINK_ORIGINAL_MAX_BYTES,
): Promise<EncodedLinkAsset | null> {
  const source = canvas.width > 1024 ? scaledCanvas(canvas, 1024) : canvas;
  const encoded = dataUrlToEncoded(source.toDataURL('image/png'), source.width, source.height);
  if (!encoded || encoded.bytes > maxBytes) return null;
  return encoded;
}

/**
 * Imagen FUENTE del diseño Imperial (cuerpo/banda) preservando su aspecto.
 * El editor la rasteriza a ≤2048 del lado largo; acá baja a la escalera del
 * enlace (1024/768/512) y prueba PNG (trazo vectorial nítido) y, si el peso
 * excede, JPEG (fotos). El compositor del visor recibe este raster con el
 * fondo semántico de la pieza: blanco en el cuerpo, negro en la banda (el negro
 * es metal liso; el trazo claro se hunde).
 */
export async function encodeLinkDesignTexture(
  canvas: HTMLCanvasElement,
  maxBytes: number = LINK_DESIGN_TEXTURE_MAX_BYTES,
  background: 'white' | 'black' = 'white',
): Promise<EncodedLinkAsset | null> {
  const longSide = Math.max(canvas.width || 1, canvas.height || 1);
  let lastSide = Number.POSITIVE_INFINITY;
  for (const cap of [1024, 768, 512]) {
    /* Nunca agranda: una fuente chica se prueba tal cual y, si excede el
     * peso, recién ahí baja a los escalones menores. */
    const side = Math.min(cap, longSide);
    if (side >= lastSide) continue;
    lastSide = side;
    const target = scaledDesignCanvas(canvas, side, background);
    const png = dataUrlToEncoded(target.toDataURL('image/png'), target.width, target.height);
    if (png && png.bytes <= maxBytes) return png;
    /* Fondo opaco: JPEG es seguro y baja el peso de las fotos. */
    const jpeg = dataUrlToEncoded(
      target.toDataURL('image/jpeg', 0.92),
      target.width,
      target.height,
    );
    if (jpeg && jpeg.bytes <= maxBytes) return jpeg;
  }
  return null;
}

/** Clona el canvas al lado largo indicado SIN deformar el aspecto. */
function scaledDesignCanvas(
  source: HTMLCanvasElement,
  longSide: number,
  background: 'white' | 'black',
): HTMLCanvasElement {
  const srcW = Math.max(1, source.width || longSide);
  const srcH = Math.max(1, source.height || longSide);
  const scale = Math.min(1, longSide / Math.max(srcW, srcH));
  const width = Math.max(1, Math.round(srcW * scale));
  const height = Math.max(1, Math.round(srcH * scale));
  const target = document.createElement('canvas');
  target.width = width;
  target.height = height;
  const ctx = target.getContext('2d');
  if (ctx) {
    ctx.fillStyle = background === 'black' ? '#000000' : '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, width, height);
  }
  return target;
}
