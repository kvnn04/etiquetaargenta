import { NextResponse, type NextRequest } from 'next/server';
import { createSupabaseServiceClient } from '@/lib/supabase/service';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { planOf, type ExportsPlan } from '@/lib/exports/ticket-server';
import { normalizeScale } from '@/lib/overflow';
import { normalizeThermoConfig, normalizeThermoScale, normalizeThermoScaleFor } from '@/lib/thermo';
import { isBoardProduct, isBoxProduct, isImperialProduct, isMateBoxProduct, isThermoProduct, isTorpedoProduct, resolveProduct } from '@/lib/catalog';
import {
  normalizeBoardConfig,
  normalizeBoardScale,
  normalizeBoardScaleFor,
} from '@/lib/board';
import {
  normalizeBoxConfig,
  normalizeBoxScale,
  normalizeBoxScaleFor,
} from '@/lib/box';
import {
  normalizeMateBoxConfig,
  normalizeMateBoxScale,
  normalizeMateBoxScaleFor,
} from '@/lib/matebox';
import {
  PUBLISH_VARIANTS_MAX,
  isLinkVariantId,
  isPublishableDraft,
  normalizeVariantLabel,
  rotationDegPayload,
  buildLinkPayload,
  type LinkImperialBandDesignBlock,
  type LinkImperialBodyDesignBlock,
  type LinkMateConfigBlock,
  type LinkTorpedoBandDesignBlock,
  type LinkTorpedoBodyDesignBlock,
  type LinkVariantDraft,
  type LinkVariantId,
} from '@/lib/links/payload';
import { normalizeImperialBandDesign, normalizeImperialBodyDesign } from '@/lib/imperial-design';
import { normalizeTorpedoBandDesign, normalizeTorpedoBodyDesign } from '@/lib/torpedo-design';
import { generateUniqueLinkId } from '@/lib/links/identity';
import { workshopSlugOrFallback } from '@/lib/links/path';
import { defaultLinkTitle, normalizeLinkTitle } from '@/lib/links/title';
import { normalizeProjectTitle } from '@/lib/projects/title';
import { canonicalLinkUrl, LINK_TTL_MS, whatsappShareHref, whatsappShareText } from '@/lib/links/states';
import { countActiveLinks } from '@/lib/links/active-server';
import {
  consumeFreeLinkQuota,
  readFreeLinkUsage,
  releaseFreeLinkQuota,
} from '@/lib/links/free-quota';
import { canonicalSiteOrigin } from '@/lib/http/origin';
import { toPublicLinkResponse, type LinkResponseRow } from '@/lib/links/responses';

/* ============================================================================
 * /api/links — PUBLICADOR DE ENLACES COMERCIALES (posición 10A)
 * ÚNICA FUENTE: spec_ficha_comercial_interactiva_shareable_link.md
 *   §3-R8 (paywall server-side: FREE ⇒ 402, plan autoritativo), §3-R3
 *   (assets re-encodados a Storage, payload liviano), §3-R1/R2 (linkId nuevo
 *   por versión + versionado inmutable), §6 (validaciones de publicación).
 * ----------------------------------------------------------------------------
 * Flujo del POST (publicar):
 *   1. Sesión por cookies (getUser) ⇒ 401.
 *   2. Plan desde `users` con SERVICE-ROLE (el claim del JWT es cache NO
 *      autoritativa). FREE PUBLICA con topes server-side: 2 activos (409) y
 *      10 por mes calendario (402 ⇒ Paywall). PRO/pro_grace: 15 activos.
 *   3. Valida el draft (1 sola variante: A/B/C desactivadas por decisión del
 *      titular; label ≤40) y el ownership del proyecto (fail-closed: la fila
 *      tiene que ser SUYA). Los links legacy con A/B/C siguen vigentes.
 *   4. El mateConfig del payload (R4) SE CONSTRUYE DESDE projects.state
 *      server-side — el cliente no manda config: lo congelado es la DB.
 *   5. Genera linkId R2 con reintentos de colisión (consulta live).
 *   6. Sube los assets con service-role:
 *        · textura re-encodada ≤300 KB (R3): link-assets/{linkId}/design.ext
 *          (bucket PÚBLICO de lectura — el cliente la baja sin sesión);
 *        · logo del taller congelo por VERSIÓN: link-assets/{linkId}/logo.png
 *          (cada versión congelá SU branding, R1);
 *        · ORIGINAL del grabado: designs/{userId}/{projectId}.ext (bucket
 *          PRIVADO — decisión 10A: regenerar en sesiones futuras).
 *   7. Reserva atómica del cupo FREE (RPC 0019; refund si el INSERT falla) e
 *      INSERT con service-role (R1: versiones INMUTABLES — jamás UPDATE de
 *      payload; `created_by_pro` refleja el plan real de la publicación).
 *   8. QA registro en consola + 200 {linkId, url, expiresAt, version, uso…}.
 * GET ?projectId=… — versiones del proyecto (solo dueño) con agregados de
 *   aprobaciones (R6) para los badges del panel del editor + uso del plan.
 * ============================================================================ */

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic'; // sesión por cookies: nada de cache

/* Cotas de la spec §3-R3/§6 (bytes EXACTOS tras decodificar el base64). */
const TEXTURE_MAX_BYTES = 300 * 1024; // ≤300 KB (R3)
const IMPERIAL_DESIGN_MAX_BYTES = 300 * 1024; // fuente cuerpo/banda (Imperial)
const ORIGINAL_MAX_BYTES = 10 * 1024 * 1024; // tope del bucket `designs` (0004)
const ALLOWED_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/svg+xml',
]);
const LINK_ASSETS_BUCKET = 'link-assets';
const DESIGNS_BUCKET = 'designs';

/** Extensión de archivo a partir del mime (solo los 4 permitidos). */
function extForMime(mime: string): string {
  switch (mime) {
    case 'image/png':
      return 'png';
    case 'image/jpeg':
      return 'jpg';
    case 'image/webp':
      return 'webp';
    case 'image/svg+xml':
      return 'svg';
    default:
      return 'bin';
  }
}

function decodeBase64(raw: unknown): Buffer | null {
  if (typeof raw !== 'string' || raw.length === 0) return null;
  // Tolerar wrapper data-URL por sanidad (el cliente manda base64 pelado).
  const b64 = raw.replace(/^data:[^;]+;base64,/, '');
  const buf = Buffer.from(b64, 'base64');
  if (b64.length > 0 && buf.length === 0) return null; // base64 roto
  return buf.length > 0 ? buf : null;
}

/** Columnas de `users` que alimenta el bloque workshop del payload (R4). */
interface ProfileRow {
  base_name?: string | null; // nombre derivado del email (pos 1)
  brand_name?: string | null; // nombre comercial (pos 2)
  workshop_slug?: string | null; // slug único para la URL pública (migración 0015)
  /** PATH guardado en la DB dentro del bucket branding (columna real: logo_url). */
  logo_url?: string | null;
  whatsapp_e164?: string | null; // E.164 (pos 9)
}

/** Claves exactas del jsonb projects.state que arman el mateConfig (R4). */
interface ProjectStateRow {
  mateModel?: unknown;
  extDiameter?: unknown;
  intDiameter?: unknown;
  metalPreset?: unknown;
  virolaColor?: unknown;
  bodyPreset?: unknown;
  bodyColor?: unknown;
  thermo?: unknown;
  box?: unknown;
  board?: unknown;
  matebox?: unknown;
  imperialBody?: unknown;
  imperialBand?: unknown;
  torpedoBody?: unknown;
  torpedoBand?: unknown;
}

function buildMateConfigFromState(
  state: unknown,
  imperialDesigns?: {
    body: LinkImperialBodyDesignBlock | null;
    band: LinkImperialBandDesignBlock | null;
  },
  torpedoDesigns?: {
    body: LinkTorpedoBodyDesignBlock | null;
    band: LinkTorpedoBandDesignBlock | null;
  },
): LinkMateConfigBlock {
  const s = (state ?? {}) as ProjectStateRow;
  const num = (v: unknown, fallback: number): number =>
    typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : fallback;
  const hex = (v: unknown): string | null =>
    typeof v === 'string' && v.startsWith('#') ? v.toUpperCase() : null;
  const preset = (v: unknown, fallback: string): string =>
    typeof v === 'string' && v.length > 0 ? v : fallback;
  const product = resolveProduct(preset(s.mateModel, 'camionero'));
  const thermo = isThermoProduct(product);
  const box = isBoxProduct(product);
  const board = isBoardProduct(product);
  const matebox = isMateBoxProduct(product);
  const fixed = isTorpedoProduct(product) ? product.fixed : null;
  const thermoConfig = normalizeThermoConfig(s.thermo);
  const boxConfig = normalizeBoxConfig(s.box);
  const boardConfig = normalizeBoardConfig(s.board);
  const mateboxConfig = normalizeMateBoxConfig(s.matebox);
  return {
    model: product.id, // R4/R8: desconocido ⇒ camionero en el visor
    extDiameter: fixed
      ? fixed.extDiameterMm
      : thermo
        ? Number((product.thermo.radiusMm * 2).toFixed(2))
        : box
          ? product.box.widthMm
          : board
            ? product.board.widthMm
            : matebox
              ? product.matebox.widthMm
              : num(s.extDiameter, 123),
    intDiameter: fixed
      ? fixed.intDiameterMm
      : thermo
        ? Number((product.thermo.radiusMm * 2).toFixed(2))
        : box
          ? product.box.depthMm
          : board
            ? product.board.depthMm
            : matebox
              ? product.matebox.depthMm
              : num(s.intDiameter, 95),
    metal: preset(s.metalPreset, 'alpaca'),
    virolaColor: hex(s.virolaColor), // null ⇒ el visor cae al preset (compat R6 pos 5)
    topFaceColor: null, // campo de compat con payload legacy: los nuevos SIEMPRE lo traen null
    cupMaterial: preset(s.bodyPreset, 'algarrobo'),
    cupColor: hex(s.bodyColor),
    family: product.family,
    thermo: thermo ? { ...thermoConfig } : null,
    box: box ? { ...boxConfig } : null,
    board: board ? { ...boardConfig } : null,
    matebox: matebox ? { ...mateboxConfig } : null,
    imperialBody: isImperialProduct(product) ? (imperialDesigns?.body ?? null) : null,
    imperialBand: isImperialProduct(product) ? (imperialDesigns?.band ?? null) : null,
    torpedoBody: isTorpedoProduct(product) ? (torpedoDesigns?.body ?? null) : null,
    torpedoBand: isTorpedoProduct(product) ? (torpedoDesigns?.band ?? null) : null,
  };
}

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'AUTH_REQUIRED' }, { status: 401 });
  }

  const resolved = await planOf(user.id);
  const plan: ExportsPlan = resolved ?? 'free'; // fail-closed: sin fila ⇒ free
  /* FREE publica con topes (2 activos / 10 por mes, migración 0019); PRO y
   * pro_grace conservan sus reglas de siempre (15 activos, sin cupo mensual). */

  const body = (await request.json().catch(() => null)) as PublishBody | null;
  if (!body || typeof body.projectId !== 'string' || !/^[0-9a-f-]{36}$/i.test(body.projectId)) {
    return NextResponse.json({ error: 'BAD_REQUEST', reason: 'project_id' }, { status: 400 });
  }
  if (!Array.isArray(body.variants) || body.variants.length !== PUBLISH_VARIANTS_MAX) {
    // Variantes A/B/C desactivadas: exactamente UNA opción por publish.
    return NextResponse.json(
      { error: 'BAD_REQUEST', reason: 'variants', detail: 'single_variant' },
      { status: 400 },
    );
  }

  /* ── Draft de la variante única: raw del cliente ⇒ normalizado server ──── */
  const candidate = (body.variants[0] ?? {}) as Record<string, unknown>;
  if (!isLinkVariantId(candidate.id)) {
    return NextResponse.json({ error: 'BAD_REQUEST', reason: 'variant_id' }, { status: 400 });
  }
  const drafts: LinkVariantDraft[] = [
    {
      id: candidate.id as LinkVariantId,
      label: normalizeVariantLabel(candidate.label),
      // Se normaliza recién cuando se conoce la FAMILIA desde la DB
      // (mate [70..110] · termo [10..100]); acá viaja el valor crudo.
      // Ausente ⇒ NaN: cada familia aplica SU default al normalizar
      // (mate 100 % · termo 45 %), no el 100 % del mate.
      scalePct:
        typeof candidate.scalePct === 'number' && Number.isFinite(candidate.scalePct)
          ? candidate.scalePct
          : Number.NaN,
      rotationDeg: rotationDegPayload(candidate.rotationDeg),
      mirror: Boolean(candidate.mirror),
      tintApplies: candidate.tintApplies === true,
    },
  ];
  if (!isPublishableDraft(drafts, PUBLISH_VARIANTS_MAX)) {
    return NextResponse.json({ error: 'BAD_REQUEST', reason: 'variants' }, { status: 400 });
  }

  /* ── Assets del publish (R3): textura ≤300 KB + original del proyecto ──── */
  const textureBytes = decodeBase64(body.design?.textureBase64);
  if (!textureBytes || textureBytes.length > TEXTURE_MAX_BYTES) {
    return NextResponse.json(
      { error: 'BAD_REQUEST', reason: 'texture', maxBytes: TEXTURE_MAX_BYTES },
      { status: 400 },
    );
  }
  // Sin original (e.g., asset reconstruido) ⇒ la textura hace de original.
  const originalBytes = decodeBase64(body.design?.originalBase64) ?? textureBytes;
  if (originalBytes.length > ORIGINAL_MAX_BYTES) {
    return NextResponse.json(
      { error: 'BAD_REQUEST', reason: 'original', maxBytes: ORIGINAL_MAX_BYTES },
      { status: 400 },
    );
  }
  const textureMime =
    typeof body.design?.textureMime === 'string' && ALLOWED_IMAGE_MIMES.has(body.design.textureMime)
      ? body.design.textureMime
      : 'image/png';
  const originalMime =
    typeof body.design?.originalMime === 'string' && ALLOWED_IMAGE_MIMES.has(body.design.originalMime)
      ? body.design.originalMime
      : textureMime;

  const service = createSupabaseServiceClient();

  /* ── Ownership + estado CONGELADO (fail-closed) ─────────────────────────── */
  const owned = await service
    .from('projects')
    .select('id, state, title')
    .eq('id', body.projectId)
    .eq('user_id', user.id)
    .maybeSingle<{ id: string; state: unknown; title: string }>();
  if (owned.error) {
    // Pos 10A QA: este error tragado fue el diagnóstico del 404 mudo del
    // publish (grants faltantes = "permission denied for table projects", ops/0910).
    console.error('[links ownership]:', owned.error.message);
  }
  if (owned.error || !owned.data) {
    return NextResponse.json({ error: 'PROJECT_NOT_FOUND' }, { status: 404 });
  }
  /* El respaldo editable se limpió (proyecto archivado): no hay config vigente
   * para congelar. Se conserva el historial, pero no se publican versiones
   * nuevas hasta que el taller cree un proyecto con su diseño. */
  if (owned.data.state === null || typeof owned.data.state !== 'object') {
    return NextResponse.json({ error: 'PROJECT_ARCHIVED' }, { status: 409 });
  }

  /* ── Tope de links activos según el plan VIGENTE (FREE 2 · PRO 15).
   * El conteo es server-side y fail-closed: si no se puede leer, no se
   * publica (jamás regalar cupos por un error de DB). ───────────────────── */
  const active = await countActiveLinks(service, user.id, plan);
  if (!active) {
    return NextResponse.json({ error: 'LINKS_UNAVAILABLE' }, { status: 503 });
  }
  if (active.count >= active.limit) {
    return NextResponse.json(
      {
        error: 'ACTIVE_LINKS_LIMIT',
        limit: active.limit,
        activeCount: active.count,
      },
      { status: 409 },
    );
  }

  /* ── Cupo mensual FREE (10 por mes calendario, contador persistente en
   * `users`). Se consulta ANTES de subir assets para no dejar huérfanos por
   * un límite ya alcanzado; el consumo atómico real ocurre junto al INSERT. */
  let freeUsage: { monthKey: string; monthlyUsed: number; monthlyLimit: number } | null = null;
  if (plan === 'free') {
    const usage = await readFreeLinkUsage(service, user.id);
    if (!usage) {
      return NextResponse.json({ error: 'LINKS_UNAVAILABLE' }, { status: 503 });
    }
    if (usage.monthlyUsed >= usage.monthlyLimit) {
      return NextResponse.json(
        {
          error: 'PAYWALL_REQUIRED',
          code: 'FREE_MONTHLY_LINKS_LIMIT',
          capability: 'links.generate',
          monthKey: usage.monthKey,
          monthlyUsed: usage.monthlyUsed,
          monthlyLimit: usage.monthlyLimit,
        },
        { status: 402 },
      );
    }
    freeUsage = usage;
  }

  /* ── Branding del taller → workshop (cada versión congela SU marca, R1) ── */
  const profileRes = await service
    .from('users')
    .select('base_name, brand_name, workshop_slug, logo_url, whatsapp_e164')
    .eq('id', user.id)
    .maybeSingle<ProfileRow>();
  if (profileRes.error) {
    // Un select roto acá NO debe degradar en silencio el branding del link.
    console.error('[links profile]:', profileRes.error.message);
  }
  const profile = profileRes.data;
  const workshopName = (profile?.brand_name?.trim() || profile?.base_name || '').trim();
  const workshopSlug = workshopSlugOrFallback(profile?.workshop_slug);
  const origin = request.nextUrl.origin;

  /* ── linkId R2 sin colisión (consulta live sobre links) ─────────────────── */
  let linkId: string;
  try {
    linkId = await generateUniqueLinkId(async (candidate) => {
      const hit = await service
        .from('links')
        .select('link_id')
        .eq('link_id', candidate)
        .maybeSingle<{ link_id: string }>();
      return Boolean(hit.data);
    });
  } catch {
    return NextResponse.json({ error: 'LINK_ID_EXHAUSTED' }, { status: 503 });
  }

  /* ── Versionado R1: max(version) + 1 del proyecto ───────────────────────── */
  const lastVersion = await service
    .from('links')
    .select('version')
    .eq('user_id', user.id)
    .eq('project_id', body.projectId)
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle<{ version: number }>();

  /* ── Título propio de ESTA versión ──────────────────────────────────────
   * El cliente puede mandarlo desde el modal; si no viene, se usa el título
   * del proyecto (v1) o «título · vN» (v2+) para que dos versiones no nazcan
   * con el mismo nombre. Editarlo después NO toca el proyecto. */
  const nextVersion = (lastVersion.data?.version ?? 0) + 1;
  const projectTitle = normalizeProjectTitle(owned.data.title) ?? 'Proyecto';
  const linkTitle =
    normalizeLinkTitle(body.title) ?? defaultLinkTitle(projectTitle, nextVersion);

  /* ── Storage (service-role): publicar, jamás editar (R1) ────────────────── */
  const texturePath = `${linkId}/design.${extForMime(textureMime)}`;
  const textureUpload = await service.storage
    .from(LINK_ASSETS_BUCKET)
    .upload(texturePath, new Uint8Array(textureBytes), {
      contentType: textureMime,
      upsert: true,
    });
  if (textureUpload.error) {
    console.error('[links publish texture]:', textureUpload.error.message);
    return NextResponse.json({ error: 'STORAGE_UNAVAILABLE' }, { status: 503 });
  }
  const assetUrl = service.storage.from(LINK_ASSETS_BUCKET).getPublicUrl(texturePath).data.publicUrl;

  const originalPath = `${user.id}/${body.projectId}.${extForMime(originalMime)}`;
  const originalUpload = await service.storage
    .from(DESIGNS_BUCKET)
    .upload(originalPath, new Uint8Array(originalBytes), {
      contentType: originalMime,
      upsert: true, // un original por proyecto (el último publish lo reemplaza)
    });
  if (originalUpload.error) console.error('[links publish original]:', originalUpload.error.message);

  /* ── Imperial: congelar las fuentes del CUERPO y de la BANDA ─────────────
   * El editor las tiene solo en sesión: al publicar viajan con la config
   * vigente y quedan en el bucket público de ESTA versión. El visor las
   * recompone con los mismos compositores. Fuera de Imperial se ignoran. */
  let imperialBodyBlock: LinkImperialBodyDesignBlock | null = null;
  let imperialBandBlock: LinkImperialBandDesignBlock | null = null;
  const stateRow = owned.data.state as ProjectStateRow;
  const stateModel = typeof stateRow.mateModel === 'string' ? stateRow.mateModel : null;
  if (isImperialProduct(resolveProduct(stateModel))) {
    const bodyUpload = body.imperialDesigns?.body;
    if (bodyUpload) {
      const bytes = decodeBase64(bodyUpload.base64);
      if (!bytes || bytes.length > IMPERIAL_DESIGN_MAX_BYTES) {
        return NextResponse.json(
          { error: 'BAD_REQUEST', reason: 'imperial_body', maxBytes: IMPERIAL_DESIGN_MAX_BYTES },
          { status: 400 },
        );
      }
      const mime =
        typeof bodyUpload.mime === 'string' && ALLOWED_IMAGE_MIMES.has(bodyUpload.mime)
          ? bodyUpload.mime
          : 'image/png';
      const path = `${linkId}/body-design.${extForMime(mime)}`;
      const uploaded = await service.storage
        .from(LINK_ASSETS_BUCKET)
        .upload(path, new Uint8Array(bytes), { contentType: mime, upsert: true });
      if (uploaded.error) {
        console.error('[links publish imperial body]:', uploaded.error.message);
        return NextResponse.json({ error: 'STORAGE_UNAVAILABLE' }, { status: 503 });
      }
      imperialBodyBlock = {
        assetUrl: service.storage.from(LINK_ASSETS_BUCKET).getPublicUrl(path).data.publicUrl,
        config: normalizeImperialBodyDesign(bodyUpload.config ?? stateRow.imperialBody),
      };
    }

    const bandUpload = body.imperialDesigns?.band;
    if (bandUpload) {
      const bytes = decodeBase64(bandUpload.base64);
      if (!bytes || bytes.length > IMPERIAL_DESIGN_MAX_BYTES) {
        return NextResponse.json(
          { error: 'BAD_REQUEST', reason: 'imperial_band', maxBytes: IMPERIAL_DESIGN_MAX_BYTES },
          { status: 400 },
        );
      }
      const mime =
        typeof bandUpload.mime === 'string' && ALLOWED_IMAGE_MIMES.has(bandUpload.mime)
          ? bandUpload.mime
          : 'image/png';
      const path = `${linkId}/band-design.${extForMime(mime)}`;
      const uploaded = await service.storage
        .from(LINK_ASSETS_BUCKET)
        .upload(path, new Uint8Array(bytes), { contentType: mime, upsert: true });
      if (uploaded.error) {
        console.error('[links publish imperial band]:', uploaded.error.message);
        return NextResponse.json({ error: 'STORAGE_UNAVAILABLE' }, { status: 503 });
      }
      imperialBandBlock = {
        assetUrl: service.storage.from(LINK_ASSETS_BUCKET).getPublicUrl(path).data.publicUrl,
        config: normalizeImperialBandDesign(bandUpload.config ?? stateRow.imperialBand),
      };
    }
  }

  /* ── Torpedo: congelar la fuente del CUERPO de cuero ──────────────────── */
  let torpedoBodyBlock: LinkTorpedoBodyDesignBlock | null = null;
  if (isTorpedoProduct(resolveProduct(stateModel))) {
    const bodyUpload = body.torpedoDesigns?.body;
    if (bodyUpload) {
      const bytes = decodeBase64(bodyUpload.base64);
      if (!bytes || bytes.length > IMPERIAL_DESIGN_MAX_BYTES) {
        return NextResponse.json(
          { error: 'BAD_REQUEST', reason: 'torpedo_body', maxBytes: IMPERIAL_DESIGN_MAX_BYTES },
          { status: 400 },
        );
      }
      const mime =
        typeof bodyUpload.mime === 'string' && ALLOWED_IMAGE_MIMES.has(bodyUpload.mime)
          ? bodyUpload.mime
          : 'image/png';
      const path = `${linkId}/torpedo-body-design.${extForMime(mime)}`;
      const uploaded = await service.storage
        .from(LINK_ASSETS_BUCKET)
        .upload(path, new Uint8Array(bytes), { contentType: mime, upsert: true });
      if (uploaded.error) {
        console.error('[links publish torpedo body]:', uploaded.error.message);
        return NextResponse.json({ error: 'STORAGE_UNAVAILABLE' }, { status: 503 });
      }
      torpedoBodyBlock = {
        assetUrl: service.storage.from(LINK_ASSETS_BUCKET).getPublicUrl(path).data.publicUrl,
        config: normalizeTorpedoBodyDesign(bodyUpload.config ?? stateRow.torpedoBody),
      };
    }
  }

  /* La banda Torpedo no sube otra imagen: la textura viaja como asset de la
   * variante y acá solo se congela la polaridad del relieve. El config del
   * cliente (estado vivo) manda sobre la DB para no depender del autosave. */
  let torpedoBandBlock: LinkTorpedoBandDesignBlock | null = null;
  if (isTorpedoProduct(resolveProduct(stateModel))) {
    torpedoBandBlock = {
      config: normalizeTorpedoBandDesign(body.torpedoDesigns?.band?.config ?? stateRow.torpedoBand),
    };
  }

  /* Logo congelado por versión: copia PÚBLICA del thumb privado (R1) — un
   * fallo acá DEGRADA a iniciales (fallback de la spec usuario), no bloquea. */
  let logoUrl: string | null = null;
  const logoPath = profile?.logo_url;
  if (typeof logoPath === 'string' && logoPath.startsWith('branding/')) {
    try {
      const logoBlob = await service.storage.from('branding').download(logoPath.replace(/^branding\//, ''));
      if (logoBlob.data) {
        const logoBytes = new Uint8Array(await logoBlob.data.arrayBuffer());
        const logoUpload = await service.storage
          .from(LINK_ASSETS_BUCKET)
          .upload(`${linkId}/logo.png`, logoBytes, { contentType: 'image/png', upsert: true });
        if (!logoUpload.error) {
          logoUrl = service.storage.from(LINK_ASSETS_BUCKET).getPublicUrl(`${linkId}/logo.png`).data.publicUrl;
        }
      }
    } catch (err) {
      console.error('[links publish logo]:', err instanceof Error ? err.message : err);
    }
  }

  /* ── Payload R4 + fila inmutable ──────────────────────────────────────── */
  const nowMs = Date.now();
  const mateConfig = buildMateConfigFromState(
    owned.data.state,
    {
      body: imperialBodyBlock,
      band: imperialBandBlock,
    },
    {
      body: torpedoBodyBlock,
      band: torpedoBandBlock,
    },
  ); // desde la DB, jamás del cliente
  const product = resolveProduct(mateConfig.model);
  const family = product.family;
  const thermoSpec = isThermoProduct(product) ? product.thermo : null;
  const boxSpec = isBoxProduct(product) ? product.box : null;
  const boardSpec = isBoardProduct(product) ? product.board : null;
  const mateboxSpec = isMateBoxProduct(product) ? product.matebox : null;
  const normalizedDrafts = drafts.map((draft) => ({
    ...draft,
    scalePct: mateboxSpec
      ? normalizeMateBoxScaleFor(mateboxSpec, draft.scalePct)
      : boardSpec
        ? normalizeBoardScaleFor(boardSpec, draft.scalePct)
        : boxSpec
          ? normalizeBoxScaleFor(boxSpec, draft.scalePct)
          : thermoSpec
            ? normalizeThermoScaleFor(thermoSpec, draft.scalePct)
            : family === 'thermo'
              ? normalizeThermoScale(draft.scalePct)
              : family === 'box'
                ? normalizeBoxScale(draft.scalePct)
                : family === 'board'
                  ? normalizeBoardScale(draft.scalePct)
                  : family === 'matebox'
                    ? normalizeMateBoxScale(draft.scalePct)
                    : normalizeScale(draft.scalePct),
  }));
  const payload = buildLinkPayload({
    linkId,
    nowMs,
    expiresMs: nowMs + LINK_TTL_MS,
    workshop: {
      name: workshopName || 'MI TALLER',
      logoUrl,
      whatsapp: (profile?.whatsapp_e164 ?? '').replace(/[^0-9]/g, '') || null,
    },
    mateConfig,
    variants: normalizedDrafts,
    assetUrl,
  });

  /* ── Reserva ATÓMICA del cupo FREE (migración 0019): mes nuevo ⇒ 1,
   * mismo mes <10 ⇒ incrementa, en 10 ⇒ bloquea con 402 (Paywall).
   * Si el INSERT posterior falla, se devuelve el cupo reservado. ─────────── */
  if (plan === 'free' && freeUsage) {
    const quota = await consumeFreeLinkQuota(service, user.id, freeUsage.monthKey);
    if (!quota) {
      return NextResponse.json({ error: 'LINKS_UNAVAILABLE' }, { status: 503 });
    }
    if (!quota.allowed) {
      return NextResponse.json(
        {
          error: 'PAYWALL_REQUIRED',
          code: 'FREE_MONTHLY_LINKS_LIMIT',
          capability: 'links.generate',
          monthKey: quota.monthKey,
          monthlyUsed: quota.used,
          monthlyLimit: freeUsage.monthlyLimit,
        },
        { status: 402 },
      );
    }
    freeUsage = {
      monthKey: quota.monthKey,
      monthlyUsed: quota.used,
      monthlyLimit: freeUsage.monthlyLimit,
    };
  }

  const insert = await service
    .from('links')
    .insert({
      link_id: linkId,
      project_id: body.projectId,
      user_id: user.id,
      version: nextVersion,
      title: linkTitle,
      payload,
      expires_at: payload.expiresAt,
      created_by_pro: plan !== 'free', // FREE también publica: la marca refleja el plan real
    })
    .select('link_id, version, expires_at')
    .single();
  if (insert.error || !insert.data) {
    console.error('[links publish insert]:', insert.error?.message);
    if (plan === 'free' && freeUsage) {
      await releaseFreeLinkQuota(service, user.id, freeUsage.monthKey);
    }
    return NextResponse.json({ error: 'LINK_UNAVAILABLE' }, { status: 503 });
  }

  /* QA registro (mismo espíritu del módulo exports): el publish queda rastreado */
  console.log(
    '[links QA registro]',
    JSON.stringify({ user: user.id, plan, artifact: 'link', linkId, at: new Date(nowMs).toISOString() }),
  );

  /* El link se comparte fuera del editor: si hay dominio canónico configurado
   * (NEXT_PUBLIC_SITE_URL), ese gana sobre el origin del dev server (:3000). */
  const url = canonicalLinkUrl(insert.data.link_id, canonicalSiteOrigin(origin), workshopSlug);
  return NextResponse.json({
    ok: true as const,
    linkId: insert.data.link_id,
    version: insert.data.version,
    title: linkTitle,
    expiresAt: insert.data.expires_at,
    url,
    workshopSlug,
    message: whatsappShareText(url, linkTitle),
    whatsappHref: whatsappShareHref(url, linkTitle),
    plan,
    activeCount: active.count + 1,
    activeLimit: active.limit,
    freeUsage,
  });
}

/* -------------------------------------------------------------------------- */
/* GET ?projectId=… — versiones del proyecto para el panel del editor          */
/* -------------------------------------------------------------------------- */

export async function GET(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: 'AUTH_REQUIRED' }, { status: 401 });
  }
  const projectId = request.nextUrl.searchParams.get('projectId') ?? '';
  if (!/^[0-9a-f-]{36}$/i.test(projectId)) {
    return NextResponse.json({ error: 'BAD_REQUEST', reason: 'project_id' }, { status: 400 });
  }

  const service = createSupabaseServiceClient();
  const owned = await service
    .from('projects')
    .select('id, title')
    .eq('id', projectId)
    .eq('user_id', user.id)
    .maybeSingle<{ id: string; title: string }>();
  if (owned.error) {
    // Misma visibilidad que el POST: grants faltantes jamás vuelven a 404 mudo.
    console.error('[links ownership]:', owned.error.message);
  }
  if (owned.error || !owned.data) {
    return NextResponse.json({ error: 'PROJECT_NOT_FOUND' }, { status: 404 });
  }

  /* Plan VIGENTE por request (Realtime refresca la UI al cambiar de plan):
   * topes FREE 2/10 y PRO 15; el modal muestra el contador correcto. */
  const resolvedPlan = await planOf(user.id);
  const plan: ExportsPlan = resolvedPlan ?? 'free';

  const active = await countActiveLinks(service, user.id, plan);
  const freeUsage = plan === 'free' ? await readFreeLinkUsage(service, user.id) : null;

  const rows = await service
    .from('links')
    .select('link_id, version, title, created_at, expires_at')
    .eq('user_id', user.id)
    .eq('project_id', projectId)
    .order('created_at', { ascending: false })
    .limit(100);
  if (rows.error) {
    console.error('[links list]:', rows.error.message);
    return NextResponse.json({ error: 'LINKS_UNAVAILABLE' }, { status: 503 });
  }

  /* Aggregados R6 para los badges del panel: total + última aprobación por link */
  const linkIds = (rows.data ?? []).map((r) => r.link_id);
  const approvals = linkIds.length
    ? await service
        .from('link_approvals')
        .select('link_id, variant_id, approved_at')
        .in('link_id', linkIds)
        .order('approved_at', { ascending: false })
        .limit(1000)
    : { data: [] as Array<{ link_id: string; variant_id: string; approved_at: string }>, error: null };

  const perLink = new Map<string, { count: number; lastVariant: string | null; lastAt: string | null }>();
  for (const ap of (approvals.data ?? []) as Array<{
    link_id: string;
    variant_id: string;
    approved_at: string;
  }>) {
    const acc = perLink.get(ap.link_id) ?? { count: 0, lastVariant: null, lastAt: null };
    acc.count += 1;
    if (!acc.lastVariant) {
      acc.lastVariant = ap.variant_id;
      acc.lastAt = ap.approved_at;
    }
    perLink.set(ap.link_id, acc);
  }

  /* Posición 14: decisión + observación por link. Fail-soft: si la migración
   * 0010 todavía no se aplicó, el panel sigue mostrando el badge legacy. */
  const responses = linkIds.length
    ? await service
        .from('link_responses')
        .select(
          'link_id, decision, decision_variant_id, decided_at, decision_channel, decision_email_sent_at, decision_email_error, observation, observed_at, observation_channel, observation_email_sent_at, observation_email_error',
        )
        .in('link_id', linkIds)
    : { data: [] as LinkResponseRow[], error: null };
  if (responses.error) {
    console.error('[links responses]:', responses.error.message);
  }
  const responseByLink = new Map<string, LinkResponseRow>();
  for (const row of (responses.data ?? []) as LinkResponseRow[]) {
    if (row.link_id) responseByLink.set(row.link_id, row);
  }

  const fallbackTitle = normalizeProjectTitle(owned.data.title) ?? 'Proyecto';
  return NextResponse.json({
    ok: true as const,
    plan,
    activeCount: active?.count ?? null,
    activeLimit: active?.limit ?? (plan === 'free' ? 2 : 15),
    freeUsage,
    versions: (rows.data ?? []).map((r) => {
      const response = toPublicLinkResponse(responseByLink.get(r.link_id));
      return {
        linkId: r.link_id,
        version: r.version,
        title: normalizeLinkTitle(r.title) ?? fallbackTitle,
        createdAt: r.created_at,
        expiresAt: r.expires_at,
        approvalsCount: perLink.get(r.link_id)?.count ?? 0,
        lastApprovedVariant: perLink.get(r.link_id)?.lastVariant ?? null,
        lastApprovedAt: perLink.get(r.link_id)?.lastAt ?? null,
        decision: response?.decision ?? null,
        decisionVariantId: response?.decisionVariantId ?? null,
        decidedAt: response?.decidedAt ?? null,
        decisionChannel: response?.decisionChannel ?? null,
        decisionEmailSentAt: response?.decisionEmailSentAt ?? null,
        decisionEmailError: response?.decisionEmailError ?? null,
        observation: response?.observation ?? null,
        observedAt: response?.observedAt ?? null,
        observationChannel: response?.observationChannel ?? null,
        observationEmailSentAt: response?.observationEmailSentAt ?? null,
        observationEmailError: response?.observationEmailError ?? null,
      };
    }),
  });
}

/* formas del body (local al archivo) — la validación vive DENTRO del handler */
interface PublishDesignBody {
  originalBase64?: unknown;
  originalMime?: unknown;
  textureBase64?: unknown;
  textureMime?: unknown;
}
/** Fuente Imperial (cuerpo/banda): raster ya compuesto + ajustes del editor. */
interface PublishImperialDesignBody {
  base64?: unknown;
  mime?: unknown;
  config?: unknown;
}
interface PublishBody {
  projectId?: unknown;
  /** Nombre propio de esta versión (opcional: fallback al proyecto). */
  title?: unknown;
  variants?: unknown;
  design?: PublishDesignBody;
  /** Imperial: imágenes de sesión del cuerpo y de la banda. */
  imperialDesigns?: {
    body?: PublishImperialDesignBody;
    band?: PublishImperialDesignBody;
  };
  /** Torpedo: imagen de sesión del cuerpo de cuero + polaridad de la banda. */
  torpedoDesigns?: {
    body?: PublishImperialDesignBody;
    band?: { config?: unknown };
  };
}
