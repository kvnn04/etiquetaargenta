'use client';

/* ============================================================================
 * MODO CLIENTE — UI del visor /v/[linkId] (posición 10A + 14)
 * ----------------------------------------------------------------------------
 * CEROS de la spec (§6: "jamás expone numeraciones, margen, escala ni
 * herramientas de edición — ni en UI ni en DOM"): sin sliders, sin cargadores
 * de archivos, sin guías, SIN el riesgo congelado (R7: el panel del editor
 * puede verlo; el cliente JAMÁS). Solo: marca del taller, vigencia, escena 3D
 * y las acciones de cierre. Sin ficha técnica ni estados de envío: la
 * confirmación es un rótulo corto (aprobado/rechazado/observación enviada).
 *
 * Posición 14 (spec_decision_y_observaciones_del_cliente.md):
 *   · UNA decisión inmutable por link: aprobar o rechazar (R14.1/R14.8);
 *   · UNA observación 1..280 code points, sola o como motivo del rechazo
 *     (R14.3/R14.4);
 *   · dos canales: email al taller o WhatsApp pre-armado (R14.5);
 *   · persistir ANTES de abrir WhatsApp (R14.6);
 *   · links legacy con `link_approvals`: se muestran aprobados y no admiten
 *     una decisión nueva; la observación sigue disponible una vez (R14.13).
 * ============================================================================ */

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
  Check,
  ChevronDown,
  Info,
  Loader2,
  MessageCircle,
  MessageSquare,
  Repeat,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { PublicLinkView, PublicVariantView } from '@/lib/links/view-shape';
import { isLinkVariantId, type LinkVariantId } from '@/lib/links/payload';
import { LINK_WARN_HOURS } from '@/lib/links/states';
import {
  EMPTY_LINK_RESPONSE,
  OBSERVATION_MAX,
  isLinkDecision,
  normalizeObservation,
  observationLength,
  type LinkChannel,
  type PublicLinkResponse,
} from '@/lib/links/responses';

/* La escena R3F NO puede SSR: lazy + client-only (mismo patrón de la shell). */
const ViewerScene = dynamic(() => import('@/components/links/viewer-scene'), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 flex items-center justify-center">
      <Loader2 className="size-5 animate-spin text-white/60" />
    </div>
  ),
});

/** Fade de la spec §4: "crossfade de textura ≤300 ms". */
const FADE_MS = 300;
/** Backoff de reintentos de las acciones del link (§6: "con backoff"). */
const RETRY_DELAYS = [0, 800, 2400] as const;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Baja la textura y la rasteriza contain-fit 1024² (R8 de pos 6) — el asset
 * es el ráster con la MISMA semántica que composeEngravingCanvas espera. */
async function rasterizeAsset(url: string): Promise<HTMLCanvasElement | null> {
  try {
    const img = new Image();
    img.decoding = 'async';
    img.crossOrigin = 'anonymous'; // storage público: evita taint si debajo hay CDN
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('asset caído'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    // Contain-fit centrado (R8: el 100% ES la envolvente tocando el anillo)
    const side = Math.max(img.naturalWidth, img.naturalHeight) || 1024;
    const s = Math.min(1, 1024 / side);
    const w = img.naturalWidth * s;
    const h = img.naturalHeight * s;
    ctx.drawImage(img, (1024 - w) / 2, (1024 - h) / 2, w, h);
    return canvas;
  } catch {
    return null; // variante "no disponible" (§6): las demás siguen operando
  }
}

/**
 * Imagen FUENTE del diseño Imperial: a diferencia del grabado de la corona
 * (contain-fit cuadrado), conserva el aspecto real porque los modos Logo y
 * Mosaico lo usan. El cuerpo usa fondo blanco (asset de sesión del editor); la
 * banda conserva el alfa para que el compositor de relieve lo trate como metal
 * liso. Fallo ⇒ null y la pieza sale lisa (degradación honesta).
 */
async function rasterizeDesignSource(
  url: string,
  background: 'white' | 'transparent' = 'white',
): Promise<HTMLCanvasElement | null> {
  try {
    const img = new Image();
    img.decoding = 'async';
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('asset caído'));
      img.src = url;
    });
    const srcW = img.naturalWidth || 1024;
    const srcH = img.naturalHeight || 1024;
    const s = Math.min(1, 1024 / Math.max(srcW, srcH));
    const w = Math.max(1, Math.round(srcW * s));
    const h = Math.max(1, Math.round(srcH * s));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    if (background === 'white') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);
    return canvas;
  } catch {
    return null;
  }
}

function initialsOf(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'MO'
  );
}

/* -------------------------------------------------------------------------- */
/* Contratos locales de la respuesta (camelCase del API §6)                    */
/* -------------------------------------------------------------------------- */

interface LinkActionBody {
  ok?: boolean;
  error?: string;
  reason?: string;
  already?: boolean;
  legacy?: boolean;
  decision?: unknown;
  decisionVariantId?: unknown;
  decidedAt?: unknown;
  observation?: unknown;
  observedAt?: unknown;
  whatsappHref?: string;
}

/** Fusiona el body del API con el estado actual (solo lo que muestra el visor). */
function mergeResponse(
  prev: PublicLinkResponse | null,
  body: LinkActionBody,
): PublicLinkResponse {
  const next: PublicLinkResponse = { ...(prev ?? EMPTY_LINK_RESPONSE) };
  if (isLinkDecision(body.decision)) next.decision = body.decision;
  if (isLinkVariantId(body.decisionVariantId)) next.decisionVariantId = body.decisionVariantId;
  if (typeof body.decidedAt === 'string') next.decidedAt = body.decidedAt;
  if (typeof body.observation === 'string' && body.observation.trim().length > 0) {
    next.observation = body.observation;
  }
  if (typeof body.observedAt === 'string') next.observedAt = body.observedAt;
  return next;
}

/** POST con backoff SOLO para red/5xx; los 4xx son decisiones del server. */
async function postJson(
  path: string,
  body: unknown,
): Promise<{ status: number; data: LinkActionBody | null } | null> {
  let last: { status: number; data: LinkActionBody | null } | null = null;
  for (const delay of RETRY_DELAYS) {
    await sleep(delay);
    try {
      const res = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => null)) as LinkActionBody | null;
      last = { status: res.status, data };
      if (res.status < 500) return last;
    } catch {
      // red caída: el backoff reintenta
    }
  }
  return last;
}

/** Foco al primer error (spec §4.1 Accesibilidad); no-op fuera del navegador. */
function focusById(id: string): void {
  if (typeof document === 'undefined') return;
  requestAnimationFrame(() => document.getElementById(id)?.focus());
}

function observationErrorText(reason: 'not_string' | 'empty' | 'too_long'): string {
  return reason === 'too_long'
    ? `La observación supera los ${OBSERVATION_MAX} caracteres.`
    : 'Escribí una observación (1 a 280 caracteres).';
}

function InlineError({ children }: { children: ReactNode }) {
  return (
    <p
      aria-live="polite"
      className="rounded-lg border border-warning/30 bg-warning/10 px-2.5 py-2 text-[11px] leading-relaxed text-warning"
    >
      <Repeat className="mr-1 inline size-3" />
      {children}
    </p>
  );
}

/* -------------------------------------------------------------------------- */
/* Componente                                                                 */
/* -------------------------------------------------------------------------- */

export default function ClientViewer({
  view,
  expiresAt,
  initialResponse,
  legacyApproval,
}: {
  view: PublicLinkView;
  /** Vigencia pública (48 h desde el publish); ISO tomado de `links`. */
  expiresAt: string;
  initialResponse: PublicLinkResponse | null;
  legacyApproval: { variantId: string; approvedAt: string } | null;
}) {
  /* Assets: URL ⇒ canvas rasterizado (null = la carga FALLÓ, no disponible). */
  const uniqueUrls = useMemo(
    () => Array.from(new Set(view.variants.map((v) => v.assetUrl).filter(Boolean))),
    [view.variants],
  );
  const [assets, setAssets] = useState<Map<string, HTMLCanvasElement | null>>(new Map());
  const [loading, setLoading] = useState(uniqueUrls.length > 0);
  /* Aviso de vigencia: la etiqueta fija (fecha/hora) es determinista para SSR;
   * las horas restantes se actualizan recién en el cliente (sin hydration drift). */
  const [hoursLeft, setHoursLeft] = useState<number | null>(null);
  const expiresLabel = useMemo(() => {
    const ms = Date.parse(expiresAt);
    if (!Number.isFinite(ms)) return null;
    try {
      return new Intl.DateTimeFormat('es-AR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'America/Argentina/Buenos_Aires',
      }).format(new Date(ms));
    } catch {
      return new Date(ms).toLocaleString('es-AR');
    }
  }, [expiresAt]);

  useEffect(() => {
    const expiresMs = Date.parse(expiresAt);
    if (!Number.isFinite(expiresMs)) return;
    const update = () =>
      setHoursLeft(Math.max(0, Math.ceil((expiresMs - Date.now()) / 3_600_000)));
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, [expiresAt]);

  useEffect(() => {
    let alive = true;
    if (uniqueUrls.length === 0) {
      setLoading(false);
      return;
    }
    setLoading(true);
    void (async () => {
      // Por ENTRADA (y no Promise.all final): la primera opción activa aparece
      // apenas carga SU imagen (QA1 <2 s), las demás precargan detrás.
      await Promise.all(
        uniqueUrls.map(async (url) => {
          const canvas = await rasterizeAsset(url);
          if (alive) setAssets((prev) => new Map(prev).set(url, canvas));
        }),
      );
    })().finally(() => {
      if (alive) setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [uniqueUrls]);

  const canvasOf = useCallback(
    (variant: PublicVariantView | null): HTMLCanvasElement | null =>
      variant && variant.assetUrl ? (assets.get(variant.assetUrl) ?? null) : null,
    [assets],
  );

  /* Imperial: las fuentes del cuerpo/banda se cargan aparte del grabado de la
   * corona (aspecto propio). Si una falla, el visor muestra esa pieza lisa. */
  const imperialBodyUrl = view.mate.imperialBody?.assetUrl ?? null;
  const imperialBandUrl = view.mate.imperialBand?.assetUrl ?? null;
  const [imperialAssets, setImperialAssets] = useState<{
    body: HTMLCanvasElement | null;
    band: HTMLCanvasElement | null;
  }>({ body: null, band: null });

  useEffect(() => {
    let alive = true;
    setImperialAssets({ body: null, band: null });
    if (!imperialBodyUrl && !imperialBandUrl) return;
    void (async () => {
      const [body, band] = await Promise.all([
        imperialBodyUrl ? rasterizeDesignSource(imperialBodyUrl) : Promise.resolve(null),
        imperialBandUrl
          ? rasterizeDesignSource(imperialBandUrl, 'transparent')
          : Promise.resolve(null),
      ]);
      if (alive) setImperialAssets({ body, band });
    })();
    return () => {
      alive = false;
    };
  }, [imperialBodyUrl, imperialBandUrl]);

  /* Torpedo: fuente de sesión del cuerpo de cuero, con carga aparte para no
   * bloquear el grabado de la banda metálica. */
  const torpedoBodyUrl = view.mate.torpedoBody?.assetUrl ?? null;
  const [torpedoBodyCanvas, setTorpedoBodyCanvas] = useState<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let alive = true;
    setTorpedoBodyCanvas(null);
    if (!torpedoBodyUrl) return;
    void (async () => {
      const body = await rasterizeDesignSource(torpedoBodyUrl);
      if (alive) setTorpedoBodyCanvas(body);
    })();
    return () => {
      alive = false;
    };
  }, [torpedoBodyUrl]);

  const [activeId, setActiveId] = useState<LinkVariantId | null>(null);
  const [fade, setFade] = useState<{ id: LinkVariantId; alpha: number } | null>(null);
  const rafRef = useRef<number | null>(null);

  /* ── Posición 14: decisión + observación ───────────────────────────────── */
  const [response, setResponse] = useState<PublicLinkResponse | null>(initialResponse);
  const [legacy, setLegacy] = useState<{ variantId: string; approvedAt: string } | null>(
    legacyApproval,
  );
  const [decisionStatus, setDecisionStatus] = useState<'idle' | 'sending' | 'novigente'>('idle');
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectText, setRejectText] = useState('');
  const [observationOpen, setObservationOpen] = useState(false);
  const [observationText, setObservationText] = useState('');
  const [observationStatus, setObservationStatus] = useState<'idle' | 'sending'>('idle');
  const [observationError, setObservationError] = useState<string | null>(null);

  useEffect(
    () => () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    },
    [],
  );

  /* Primera variante del payload ANTES de conocer el canvas: en cuanto esté
   * disponible el asset la escena compone; si el asset falla, la variante se
   * deshabilita y el efecto de abajo manda al usuario a otra sana. */
  useEffect(() => {
    if (!activeId && view.variants.length > 0) {
      const first = view.variants.find((v) => v.healthy) ?? null;
      if (first) setActiveId(first.id);
    }
  }, [activeId, view.variants]);

  /* ── Swap con crossfade ≤300 ms (la malla, la cámara y el giro ni se enteran) */
  const switchTo = useCallback(
    (next: PublicVariantView) => {
      if (next.id === activeId || !canvasOf(next)) return;
      const fromVariant = view.variants.find((v) => v.id === activeId) ?? null;
      setActiveId(next.id);
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      const fromCanvas = canvasOf(fromVariant);
      if (fromVariant && fromCanvas) {
        const start = performance.now();
        setFade({ id: fromVariant.id, alpha: 1 });
        const tick = (now: number) => {
          const t = Math.min(1, (now - start) / FADE_MS);
          setFade({ id: fromVariant.id, alpha: 1 - t });
          if (t < 1) {
            rafRef.current = requestAnimationFrame(tick);
          } else {
            setFade(null);
            rafRef.current = null;
          }
        };
        rafRef.current = requestAnimationFrame(tick);
      } else {
        setFade(null); // sin capa previa (arranque/carga fallida): swap directo
      }
    },
    [activeId, canvasOf, view.variants],
  );

  /* Si la variante ACTIVA quedó rota (asset caído) ⇒ autoswitch a una sana (§6). */
  useEffect(() => {
    if (!activeId || loading) return;
    const active = view.variants.find((v) => v.id === activeId);
    if (active && active.assetUrl && assets.get(active.assetUrl) === null) {
      const fallback = view.variants.find(
        (v) => v.id !== activeId && v.healthy && (assets.get(v.assetUrl) ?? null) !== null,
      );
      if (fallback) switchTo(fallback);
    }
  }, [assets, activeId, loading, view.variants, switchTo]);

  const activeVariant = useMemo(
    () => view.variants.find((v) => v.id === activeId) ?? null,
    [view.variants, activeId],
  );
  const fadeVariant = fade ? (view.variants.find((v) => v.id === fade.id) ?? null) : null;
  const anyAvailable = view.variants.some((v) => v.healthy && assets.get(v.assetUrl));

  /* ── Derivados de la respuesta (R14) ───────────────────────────────────── */
  const decision = response?.decision ?? (legacy ? 'approved' : null);
  const decisionVariantId = response?.decisionVariantId ?? legacy?.variantId ?? null;
  const observation = response?.observation ?? null;
  const isRejected = decision === 'rejected';
  const decided = Boolean(decision);
  const hasWhatsapp = Boolean(view.workshop.whatsapp && view.workshop.whatsapp.length >= 6);
  const targetVariantId =
    activeVariant?.id ?? view.variants[0]?.id ?? decisionVariantId ?? null;
  const rejectLength = observationLength(rejectText);
  const observationLengthNow = observationLength(observationText);
  const rejectTooLong = rejectLength > OBSERVATION_MAX;
  const observationTooLong = observationLengthNow > OBSERVATION_MAX;

  /* ── Aprobación R6/R14: registra ANTES de abrir WhatsApp ───────────────── */
  const submitDecision = useCallback(
    async (
      nextDecision: 'approved' | 'rejected',
      channel: LinkChannel | null,
      observationToSend: string | null,
      variantId: LinkVariantId,
    ): Promise<void> => {
      if (decisionStatus === 'sending') return;
      setDecisionStatus('sending');
      setDecisionError(null);
      setObservationError(null);

      const res = await postJson(`/api/links/${view.linkId}/decision`, {
        decision: nextDecision,
        variantId,
        ...(observationToSend ? { observation: observationToSend } : {}),
        ...(channel ? { channel } : {}),
      });

      if (!res) {
        setDecisionStatus('idle');
        setDecisionError('No pudimos conectar con el taller. Reintentá en un momento.');
        return;
      }

      if (res.status === 200) {
        setDecisionStatus('idle');
        setResponse((prev) => mergeResponse(prev, res.data ?? {}));
        setRejectOpen(false);
        setRejectText('');
        /* WhatsApp solo si el cliente eligió ese canal para rechazar. La
         * aprobación se confirma en la página y el taller recibe el aviso. */
        if (channel === 'whatsapp' && res.data?.whatsappHref) {
          window.location.href = res.data.whatsappHref;
        }
        return;
      }

      setDecisionStatus('idle');

      if (res.status === 410) {
        setDecisionStatus('novigente');
        return;
      }
      if (res.status === 404) {
        setDecisionError('Esta propuesta ya no existe — pedile al taller un enlace nuevo.');
        return;
      }
      if (res.status === 409 && res.data?.error === 'DECISION_TAKEN') {
        setDecisionError('Ya registramos tu decisión en este enlace.');
        if (res.data.legacy && typeof res.data.decisionVariantId === 'string') {
          setLegacy({
            variantId: res.data.decisionVariantId,
            approvedAt:
              typeof res.data.decidedAt === 'string'
                ? res.data.decidedAt
                : new Date().toISOString(),
          });
        } else if (isLinkDecision(res.data.decision)) {
          setResponse((prev) => mergeResponse(prev, res.data ?? {}));
        }
        return;
      }
      if (res.status === 409 && res.data?.error === 'OBSERVATION_TAKEN') {
        setDecisionError('Ya registramos una observación en este enlace.');
        setResponse((prev) => mergeResponse(prev, res.data ?? {}));
        return;
      }
      if (res.status === 400 && res.data?.error === 'WHATSAPP_UNAVAILABLE') {
        setDecisionError('El taller no tiene WhatsApp configurado. Probá por email.');
        return;
      }
      if (res.status === 400) {
        setDecisionError('Revisá el texto de la observación (1 a 280 caracteres).');
        return;
      }
      setDecisionError('No pudimos registrar la acción. Reintentá.');
    },
    [decisionStatus, view.linkId],
  );

  const approve = useCallback(async (): Promise<void> => {
    if (!targetVariantId) {
      setDecisionError('El diseño todavía no está listo para aprobar.');
      return;
    }
    await submitDecision('approved', null, null, targetVariantId);
  }, [submitDecision, targetVariantId]);

  const reject = useCallback(
    async (channel: LinkChannel): Promise<void> => {
      if (!targetVariantId) return;
      let motive: string | null = null;
      if (!observation) {
        const normalized = normalizeObservation(rejectText);
        if (!normalized.ok) {
          setDecisionError(observationErrorText(normalized.reason));
          focusById('reject-observation');
          return;
        }
        motive = normalized.text;
      }
      await submitDecision('rejected', channel, motive, targetVariantId);
    },
    [observation, rejectText, submitDecision, targetVariantId],
  );

  const sendObservation = useCallback(
    async (channel: LinkChannel): Promise<void> => {
      if (observationStatus === 'sending') return;
      const normalized = normalizeObservation(observationText);
      if (!normalized.ok) {
        setObservationOpen(true);
        setObservationError(observationErrorText(normalized.reason));
        focusById('link-observation');
        return;
      }

      setObservationStatus('sending');
      setObservationError(null);
      const res = await postJson(`/api/links/${view.linkId}/observations`, {
        message: normalized.text,
        channel,
      });

      if (!res) {
        setObservationStatus('idle');
        setObservationError('No pudimos conectar con el taller. Reintentá en un momento.');
        return;
      }

      if (res.status === 200) {
        setObservationStatus('idle');
        setResponse((prev) => mergeResponse(prev, res.data ?? {}));
        setObservationText('');
        setObservationOpen(false);
        if (channel === 'whatsapp' && res.data?.whatsappHref) {
          window.location.href = res.data.whatsappHref;
        }
        return;
      }

      setObservationStatus('idle');

      if (res.status === 410) {
        setDecisionStatus('novigente');
        setObservationError('Esta propuesta ya no está vigente.');
        return;
      }
      if (res.status === 404) {
        setObservationError('Esta propuesta ya no existe — pedile al taller un enlace nuevo.');
        return;
      }
      if (res.status === 409 && res.data?.error === 'OBSERVATION_TAKEN') {
        setObservationOpen(false);
        setObservationError('Ya registramos una observación en este enlace.');
        setResponse((prev) => mergeResponse(prev, res.data ?? {}));
        return;
      }
      if (res.status === 400 && res.data?.error === 'WHATSAPP_UNAVAILABLE') {
        setObservationError('El taller no tiene WhatsApp configurado. Probá por email.');
        return;
      }
      if (res.status === 400) {
        setObservationError('Revisá el texto de la observación (1 a 280 caracteres).');
        return;
      }
      setObservationError('No pudimos enviar la observación. Reintentá.');
    },
    [observationStatus, observationText, view.linkId],
  );

  /* Payload dañado O (assets cargados y NINGUNO sano) ⇒ página amable (§6). */
  if (view.variants.length === 0 || (!loading && !anyAvailable)) {
    return (
      <main className="flex min-h-screen flex-col bg-background">
        <div className="flex flex-1 items-center justify-center px-6 py-12 text-center">
          <div className="max-w-sm space-y-3">
            <Info className="mx-auto size-8 text-accent" />
            <h1 className="text-sm font-bold text-foreground">Esta propuesta no está disponible</h1>
            <p className="text-xs leading-relaxed text-muted">
              El taller puede enviarte un enlace nuevo con las opciones vigentes.
            </p>
            {view.workshop.whatsapp && view.workshop.whatsapp.length >= 6 && (
              <a
                href={`https://wa.me/${view.workshop.whatsapp}`}
                target="_blank"
                rel="noreferrer"
                className="inline-block"
              >
                <Button variant="primary" size="md">
                  <MessageCircle className="size-4" />
                  Contactar al taller
                </Button>
              </a>
            )}
          </div>
        </div>
      </main>
    );
  }

  const sendingDecision = decisionStatus === 'sending';
  const sendingObservation = observationStatus === 'sending';

  return (
    <main className="flex h-screen flex-col overflow-hidden bg-background">
      {/* ── Top bar glassmorphism (§4): logo + nombre + "Vista Previa Oficial" ── */}
      <header className="flex items-center gap-2.5 border-b border-line bg-[#232120]/85 px-4 py-2.5 backdrop-blur">
        {view.workshop.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={view.workshop.logoUrl} alt="" className="size-9 rounded-lg object-cover" />
        ) : (
          <span className="flex size-9 items-center justify-center rounded-lg bg-accent/20 text-[11px] font-bold text-accent">
            {initialsOf(view.workshop.name)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-bold text-foreground">{view.workshop.name}</p>
          <p className="text-[11px] font-bold uppercase tracking-widest text-accent/80">
            Vista previa oficial
          </p>
        </div>
      </header>

      {expiresLabel && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 border-b border-accent/20 bg-accent/[0.06] px-4 py-1.5 text-[11px] leading-relaxed text-muted-strong">
          <span>Vigencia de la propuesta: hasta el {expiresLabel}.</span>
          {hoursLeft !== null && hoursLeft <= LINK_WARN_HOURS && (
            <span className="font-bold text-warning">
              {hoursLeft <= 0 ? 'Vence en menos de 1 h' : `Vence en ${hoursLeft} h`}
            </span>
          )}
        </div>
      )}

      {/* ── Escena 3D (sin guías/medidas/marca; giro tenue pausable) ────────── */}
      <section className="relative min-h-0 flex-1 bg-[#1C1A19]">
        <ViewerScene
          view={view}
          layer={{ variant: activeVariant, asset: canvasOf(activeVariant), alpha: 1 }}
          fadeLayer={
            fade && fadeVariant
              ? { variant: fadeVariant, asset: canvasOf(fadeVariant), alpha: fade.alpha }
              : null
          }
          imperialBodyCanvas={imperialAssets.body}
          imperialBandCanvas={imperialAssets.band}
          torpedoBodyCanvas={torpedoBodyCanvas}
        />
        {!canvasOf(activeVariant) && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full border border-line bg-surface/90 p-2 backdrop-blur">
            <Loader2 className="size-4 animate-spin text-muted-strong" />
          </div>
        )}
      </section>

      {/* ── Barra inferior: selector legacy + decisión/observación ─────────── */}
      <section className="max-h-[38vh] space-y-2.5 overflow-y-auto border-t border-line bg-surface px-4 pb-4 pt-3 backdrop-blur">
        {/* Selector plano de opciones: los links nuevos publican UNA sola. */}
        {view.variants.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {view.variants.map((v) => {
              const unloaded = Boolean(v.assetUrl && !assets.has(v.assetUrl));
              const failed = Boolean(v.assetUrl && assets.get(v.assetUrl) === null);
              const disabled = !v.healthy || failed || (loading && unloaded);
              const selected = v.id === activeId;
              return (
                <button
                  key={v.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => switchTo(v)}
                  aria-pressed={selected}
                  className={`flex min-w-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-bold transition-colors ${
                    selected
                      ? 'border-accent bg-accent/15 text-accent'
                      : disabled
                        ? 'cursor-not-allowed border-line text-muted-soft/75'
                        : 'border-line-strong text-muted-strong hover:border-accent/40'
                  }`}
                >
                  <span className="rounded-full border border-current px-1 text-[11px]">{v.id}</span>
                  <span className="max-w-[9.5rem] truncate">
                    {failed ? `${v.label} (no disponible)` : v.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {/* ── Decisión (R14.1/R14.8) ─────────────────────────────────────── */}
        {decisionStatus === 'novigente' ? (
          <p className="rounded-lg border border-warning/30 bg-warning/10 px-2.5 py-2 text-[11px] leading-relaxed text-warning">
            Esta propuesta ya no está vigente — pedile al taller un enlace nuevo.
          </p>
        ) : decided ? (
          <p
            className={`rounded-lg border px-3 py-2 text-[11px] font-bold ${
              isRejected
                ? 'border-danger/30 bg-danger/10 text-danger'
                : 'border-success/30 bg-success/10 text-success'
            }`}
          >
            {isRejected ? 'Rechazado' : 'Aprobado'}
          </p>
        ) : (
          <div className="space-y-1.5">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                variant="primary"
                size="md"
                className="min-h-11 w-full justify-center"
                disabled={sendingDecision || !targetVariantId || !canvasOf(activeVariant)}
                onClick={() => void approve()}
              >
                {sendingDecision ? (
                  <>
                    <Loader2 className="size-4 animate-spin" /> Registrando…
                  </>
                ) : (
                  <>
                    <Check className="size-4" />
                    {view.variants.length === 1
                      ? 'Aprobar este diseño'
                      : 'Aprobar la opción elegida'}
                  </>
                )}
              </Button>
              <Button
                variant="outline"
                size="md"
                className="min-h-11 w-full justify-center border-danger/30 text-danger hover:border-danger/50 hover:text-danger"
                disabled={sendingDecision || !targetVariantId}
                onClick={() => {
                  setRejectOpen((open) => !open);
                  setDecisionError(null);
                }}
                aria-expanded={rejectOpen}
              >
                Rechazar diseño
              </Button>
            </div>

            {/* Formulario de rechazo: motivo obligatorio si no hay observación. */}
            {rejectOpen && (
              <div className="space-y-1.5 rounded-lg border border-danger/30 bg-danger/10 px-3 py-2">
                <p className="text-[11px] font-bold text-danger">Rechazar el diseño</p>
                {observation ? (
                  <p className="text-[11px] leading-relaxed text-muted">
                    Se enviará la observación que ya dejaste.
                  </p>
                ) : (
                  <>
                    <label htmlFor="reject-observation" className="sr-only">
                      Motivo del rechazo
                    </label>
                    <textarea
                      id="reject-observation"
                      value={rejectText}
                      onChange={(e) => setRejectText(e.target.value)}
                      rows={3}
                      placeholder="Contale al taller por qué rechazás el diseño…"
                      className="w-full resize-none rounded-md border border-line bg-surface px-2.5 py-2 text-[11px] text-foreground placeholder:text-muted-soft focus:border-accent/50 focus:outline-none"
                    />
                    <p
                      aria-live="polite"
                      className={`text-right text-[11px] ${rejectTooLong ? 'text-danger' : 'text-muted-soft'}`}
                    >
                      {rejectLength}/{OBSERVATION_MAX}
                    </p>
                  </>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-11"
                    disabled={sendingDecision || (!observation && rejectTooLong)}
                    onClick={() => void reject('email')}
                  >
                    {sendingDecision ? (
                      <>
                        <Loader2 className="size-3.5 animate-spin" /> Enviando…
                      </>
                    ) : observation ? (
                      'Rechazar y avisar por email'
                    ) : (
                      'Rechazar y enviar por email'
                    )}
                  </Button>
                  {hasWhatsapp && (
                    <Button
                      variant="primary"
                      size="sm"
                      className="min-h-11"
                      disabled={sendingDecision || (!observation && rejectTooLong)}
                      onClick={() => void reject('whatsapp')}
                    >
                      {sendingDecision ? (
                        <>
                          <Loader2 className="size-3.5 animate-spin" /> Enviando…
                        </>
                      ) : (
                        <>
                          <MessageCircle className="size-3.5" />
                          {observation
                            ? 'Rechazar y avisar por WhatsApp'
                            : 'Rechazar y enviar por WhatsApp'}
                        </>
                      )}
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="min-h-11"
                    disabled={sendingDecision}
                    onClick={() => {
                      setRejectOpen(false);
                      setDecisionError(null);
                    }}
                  >
                    Cancelar
                  </Button>
                </div>
              </div>
            )}

            {decisionError && <InlineError>{decisionError}</InlineError>}
          </div>
        )}

        {/* ── Observación sola (R14.4): antes o después de aprobar ────────── */}
        {!isRejected && observation && (
          <p className="rounded-lg border border-info/30 bg-info/10 px-3 py-2 text-[11px] font-bold text-info">
            Observación enviada
          </p>
        )}

        {!isRejected && !observation && (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => {
                setObservationOpen((open) => !open);
                setObservationError(null);
              }}
              aria-expanded={observationOpen}
              className="flex w-full items-center justify-between rounded-lg border border-line bg-foreground/[.03] px-3 py-2 text-[11px] font-bold text-foreground/90"
            >
              <span className="flex items-center gap-1.5">
                <MessageSquare className="size-3.5" /> ¿Querés dejar una observación?
              </span>
              <ChevronDown
                className={`size-3.5 text-muted-soft transition-transform ${observationOpen ? 'rotate-180' : ''}`}
              />
            </button>

            {observationOpen && (
              <div className="space-y-1.5 rounded-lg border border-line bg-foreground/[.03] px-3 py-2">
                <label htmlFor="link-observation" className="sr-only">
                  Observación para el taller
                </label>
                <textarea
                  id="link-observation"
                  value={observationText}
                  onChange={(e) => setObservationText(e.target.value)}
                  rows={3}
                  placeholder="Contale al taller qué te gustaría cambiar…"
                  className="w-full resize-none rounded-md border border-line bg-surface px-2.5 py-2 text-[11px] text-foreground placeholder:text-muted-soft focus:border-accent/50 focus:outline-none"
                />
                <p
                  aria-live="polite"
                  className={`text-right text-[11px] ${observationTooLong ? 'text-danger' : 'text-muted-soft'}`}
                >
                  {observationLengthNow}/{OBSERVATION_MAX}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-11"
                    disabled={sendingObservation || observationTooLong}
                    onClick={() => void sendObservation('email')}
                  >
                    {sendingObservation ? (
                      <>
                        <Loader2 className="size-3.5 animate-spin" /> Enviando…
                      </>
                    ) : (
                      'Enviar por email'
                    )}
                  </Button>
                  {hasWhatsapp && (
                    <Button
                      variant="primary"
                      size="sm"
                      className="min-h-11"
                      disabled={sendingObservation || observationTooLong}
                      onClick={() => void sendObservation('whatsapp')}
                    >
                      {sendingObservation ? (
                        <>
                          <Loader2 className="size-3.5 animate-spin" /> Enviando…
                        </>
                      ) : (
                        <>
                          <MessageCircle className="size-3.5" /> Enviar por WhatsApp
                        </>
                      )}
                    </Button>
                  )}
                </div>
              </div>
            )}

            {observationError && <InlineError>{observationError}</InlineError>}
          </div>
        )}

        {isRejected && observationError && <InlineError>{observationError}</InlineError>}
      </section>
    </main>
  );
}
