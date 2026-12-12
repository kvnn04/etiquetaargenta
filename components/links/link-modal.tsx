'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  MessageCircle,
  RefreshCw,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Plan } from '@/lib/permissions';
import { canonicalSiteOrigin } from '@/lib/http/origin';
import {
  canonicalLinkUrl,
  editionBadgeText,
  linkEditionState,
  linkTimeLeftLabel,
  type LinkEditionState,
} from '@/lib/links/states';
import { publicLinkPath } from '@/lib/links/path';
import {
  ACTIVE_LINKS_LIMIT,
  FREE_ACTIVE_LINKS_LIMIT,
  FREE_MONTHLY_LINKS_LIMIT,
  monthKeyArgentina,
  type FreeLinkUsage,
} from '@/lib/links/retention';
import {
  encodeLinkTexture,
  encodeLinkDesignTexture,
  encodeOriginalFromCanvas,
  LINK_DESIGN_TEXTURE_MAX_BYTES,
  LINK_TEXTURE_MAX_BYTES,
} from '@/lib/links/asset-encode';
import { buildPublishVariant } from '@/lib/links/payload';
import { normalizeBandReliefCanvas } from '@/lib/band-relief';
import {
  LINK_TITLE_MAX,
  defaultLinkTitle,
  normalizeLinkTitle,
} from '@/lib/links/title';
import {
  channelLabel,
  emailStatusLabel,
  formatLinkDate,
  type LinkChannel,
  type LinkDecision,
} from '@/lib/links/responses';
import { useEditorStore } from '@/lib/store/editor';
import { isBoardProduct, isBoxProduct, isImperialProduct, isMateBoxProduct, isThermoProduct, isTorpedoProduct, resolveProduct } from '@/lib/catalog';
import { torpedoDimensions } from '@/lib/torpedo-geometry';
import { thermoAssetAspect } from '@/lib/compose-thermo-engraving';
import { boxAssetAspect } from '@/lib/compose-box-print';
import { boardAssetAspect } from '@/lib/compose-board-print';
import { mateBoxAssetAspect } from '@/lib/compose-matebox-print';
import { currentOverflowCheck } from '@/lib/quote/snapshot';
import { useDialogFocus } from '@/lib/ui/use-dialog-focus';
import type { OverflowCheck } from '@/lib/overflow';
import type { DesignAsset } from '@/lib/design';

/** Modal `#linkModal` — posición 10A (spec shareable-link §3/§4). */

export interface LinkVersionRow {
  linkId: string;
  version: number;
  /** Nombre propio de esta versión (independiente del proyecto). */
  title: string;
  createdAt: string;
  expiresAt: string;
  approvalsCount: number;
  lastApprovedVariant: string | null;
  /** Posición 14: decisión + observación del cliente (null si no hay fila). */
  decision: LinkDecision | null;
  decisionVariantId: string | null;
  decidedAt: string | null;
  decisionChannel: LinkChannel | null;
  decisionEmailSentAt: string | null;
  decisionEmailError: string | null;
  observation: string | null;
  observedAt: string | null;
  observationChannel: LinkChannel | null;
  observationEmailSentAt: string | null;
  observationEmailError: string | null;
}

export interface PublishResult {
  linkId: string;
  version: number;
  title: string;
  expiresAt: string;
  url: string;
  message: string;
  /** `wa.me/?text=…` sin destinatario: WhatsApp abre el selector de contactos. */
  whatsappHref: string;
  /** Tope de links activos después de este publish (FREE 2 / PRO 15). */
  activeCount?: number;
  activeLimit?: number;
  /** Uso mensual FREE devuelto por el server (null en PRO). */
  freeUsage?: FreeLinkUsage | null;
}

/** CTA EXACTOS del confirm de desborde al PUBLICAR (adaptación de la voz
 * R5 spec_escala al contexto del link — la medición es la de pos 7). */
export const PUBLISH_CONFIRM_CTAS = ['Publicar de todas formas', 'Volver a ajustar'] as const;

function formatEsDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Próxima versión del proyecto (1 si todavía no hay links). */
function nextLinkVersion(rows: LinkVersionRow[] | null): number {
  return (rows ?? []).reduce((max, row) => Math.max(max, row.version), 0) + 1;
}

export default function LinkModal({
  open,
  onClose,
  projectId,
  projectTitle,
  designAsset,
  workshopSlug,
  plan,
  onPaywallRequest,
  onPublishConfirm,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string | null;
  /** Nombre del proyecto: prefill del nombre propio de la versión. */
  projectTitle: string;
  designAsset: DesignAsset | null;
  /** Slug vigente del taller para las URLs de versiones y el portapapeles. */
  workshopSlug: string;
  /** Plan VIGENTE (Realtime): al cambiar, se refrescan topes/cupo del modal. */
  plan: Plan;
  onPaywallRequest: () => void;
  /** Confirmación de desborde con los CTA de la shell (Promise-based). */
  onPublishConfirm: (check: OverflowCheck, ctas: readonly string[]) => Promise<boolean>;
}) {
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [result, setResult] = useState<PublishResult | null>(null);
  const [versions, setVersions] = useState<LinkVersionRow[] | null>(null);
  const [versionsLoading, setVersionsLoading] = useState(false);
  const [blocker, setBlocker] = useState<string | null>(null);
  /* Nombre propio de ESTA versión: se define acá y se puede editar después
   * desde «Mis enlaces». El ref evita pisar lo que el taller ya escribió. */
  const [linkTitle, setLinkTitle] = useState('');
  const linkTitleTouchedRef = useRef(false);
  /* Tope de activos: FREE 2 · PRO 15 (vigentes que esperan respuesta). */
  const [activeCount, setActiveCount] = useState<number | null>(null);
  const [activeLimit, setActiveLimit] = useState<number>(
    plan === 'free' ? FREE_ACTIVE_LINKS_LIMIT : ACTIVE_LINKS_LIMIT,
  );
  /* Cupo mensual FREE (10 por mes calendario): null ⇒ PRO/sin dato. */
  const [freeUsage, setFreeUsage] = useState<FreeLinkUsage | null>(null);
  /* Último plan visto: distingue cambio de plan (Realtime) de la apertura. */
  const planRef = useRef<Plan | null>(plan);
  const activeFamily = resolveProduct(useEditorStore((s) => s.mateModel)).family;
  /** Errores de publish/copiar/eliminar DENTRO del modal (la shell queda detrás). */
  const [error, setError] = useState<string | null>(null);
  /** Confirmación inline antes de borrar una versión (sin window.confirm). */
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const dialogRef = useDialogFocus<HTMLDivElement>(open, onClose);
  const activeLimitReached = activeCount !== null && activeCount >= activeLimit;
  const monthlyLimitReached =
    freeUsage !== null && freeUsage.monthlyUsed >= freeUsage.monthlyLimit;

  /* Al abrir: reset + listado de versiones (R1 panel del editor). */
  useEffect(() => {
    if (!open) return;
    setResult(null);
    setCopied(false);
    setBlocker(null);
    setError(null);
    setConfirmDeleteId(null);
    setDeletingId(null);
    setActiveCount(null);
    setActiveLimit(
      planRef.current === 'free' ? FREE_ACTIVE_LINKS_LIMIT : ACTIVE_LINKS_LIMIT,
    );
    setFreeUsage(null);
    linkTitleTouchedRef.current = false;
    setLinkTitle(defaultLinkTitle(projectTitle, 1));
    if (!projectId) {
      setBlocker('Guardá el proyecto (un cambio en la escena alcanza) para poder publicar.');
    } else {
      setVersionsLoading(true);
      fetch(`/api/links?projectId=${projectId}`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then(
          (data: {
            versions: LinkVersionRow[];
            activeCount?: number | null;
            activeLimit?: number;
            freeUsage?: FreeLinkUsage | null;
          }) => {
            setVersions(data.versions);
            if (!linkTitleTouchedRef.current) {
              setLinkTitle(defaultLinkTitle(projectTitle, nextLinkVersion(data.versions)));
            }
            setActiveCount(
              typeof data.activeCount === 'number' ? data.activeCount : null,
            );
            if (typeof data.activeLimit === 'number') setActiveLimit(data.activeLimit);
            setFreeUsage(data.freeUsage ?? null);
          },
        )
        .catch(() => setVersions(null))
        .finally(() => setVersionsLoading(false));
    }
  }, [open, projectId, projectTitle]);

  /* Cambio de plan con el modal abierto (PlanWatcher refresca el árbol): se
   * vuelven a leer topes y cupo SIN resetear el formulario ni el resultado. */
  useEffect(() => {
    const previous = planRef.current;
    planRef.current = plan;
    if (!open || !projectId || previous === null || previous === plan) return;
    fetch(`/api/links?projectId=${projectId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(
        (data: {
          activeCount?: number | null;
          activeLimit?: number;
          freeUsage?: FreeLinkUsage | null;
        }) => {
          setActiveCount(typeof data.activeCount === 'number' ? data.activeCount : null);
          if (typeof data.activeLimit === 'number') setActiveLimit(data.activeLimit);
          setFreeUsage(data.freeUsage ?? null);
        },
      )
      .catch(() => {
        /* Fail-soft: la próxima apertura vuelve a leer la verdad del server. */
      });
  }, [plan, open, projectId]);

  async function handlePublish(): Promise<void> {
    if (busy) return;
    setBlocker(null);
    setError(null);
    const s = useEditorStore.getState();
    /* §6: publicar exige el diseño cargado y el mate configurado. */
    if (!projectId) {
      setBlocker('Guardá el proyecto para poder publicar.');
      return;
    }
    if (activeLimitReached) {
      setBlocker(
        `Alcanzaste el máximo de ${activeLimit} enlaces activos (${activeCount}/${activeLimit}). Esperá la respuesta del cliente, eliminá un enlace o dejá que venza para liberar un cupo.`,
      );
      return;
    }
    if (!designAsset) {
      setBlocker('Cargá el diseño del grabado para congelar la versión (vive en la pestaña Diseño).');
      return;
    }

    /* Variantes desactivadas: se publica el diseño VIGENTE como única opción. */
    const activeProduct = resolveProduct(s.mateModel);
    const fixedRing = isTorpedoProduct(activeProduct) ? activeProduct.fixed : null;
    const activeTorpedo = isTorpedoProduct(activeProduct) ? activeProduct : null;
    const torpedoBandHeightMm = activeTorpedo
      ? (() => {
          const dims = torpedoDimensions(activeTorpedo);
          return dims.bandEngravingTopY - dims.bandEngravingBaseY;
        })()
      : 0;
    const variant = buildPublishVariant({
      scale: s.design.scale,
      rotation: s.design.rotation,
      mirror: s.design.mirror,
      family: activeProduct.family,
      spec: isThermoProduct(activeProduct) ? activeProduct.thermo : null,
      boxSpec: isBoxProduct(activeProduct) ? activeProduct.box : null,
      boardSpec: isBoardProduct(activeProduct) ? activeProduct.board : null,
      mateboxSpec: isMateBoxProduct(activeProduct) ? activeProduct.matebox : null,
      tintApplies: isBoxProduct(activeProduct),
    });

    setBusy(true);
    try {
      /* R7: confirmación ANTES de publicar si el diseño actual desborda. */
      const check = currentOverflowCheck({
        hasDesignAsset: true,
        inkEnvelope: s.inkEnvelope,
        inkScanDegraded: s.inkScanDegraded,
        baseSideMm:
          designAsset.baseSideMm ||
          fixedRing?.engravingOuterDiameterMm ||
          s.extDiameter,
        extDiameterMm: fixedRing?.engravingOuterDiameterMm ?? s.extDiameter,
        intDiameterMm: fixedRing?.engravingInnerDiameterMm ?? s.intDiameter,
        scalePct: variant.scalePct,
        thermo: (() => {
          const p = resolveProduct(s.mateModel);
          return p.family === 'thermo'
            ? {
                spec: p.thermo,
                offsetYPct: s.thermo.offsetYPct,
                // Aspecto REAL del trazado (sin márgenes transparentes), el
                // mismo que usa el editor para clamar el arco libre.
                aspect: thermoAssetAspect(designAsset.canvas),
              }
            : null;
        })(),
        box: (() => {
          const p = resolveProduct(s.mateModel);
          return p.family === 'box'
            ? {
                spec: p.box,
                rotationDeg: s.design.rotation,
                aspect: boxAssetAspect(designAsset.canvas),
              }
            : null;
        })(),
        board: (() => {
          const p = resolveProduct(s.mateModel);
          return p.family === 'board'
            ? {
                spec: p.board,
                rotationDeg: s.design.rotation,
                aspect: boardAssetAspect(designAsset.canvas),
              }
            : null;
        })(),
        matebox: (() => {
          const p = resolveProduct(s.mateModel);
          return p.family === 'matebox'
            ? {
                spec: p.matebox,
                aspect: mateBoxAssetAspect(designAsset.canvas),
              }
            : null;
        })(),
        torpedo: activeTorpedo ? { bandHeightMm: torpedoBandHeightMm } : null,
      });
      if (check?.status === 'overflow') {
        const ok = await onPublishConfirm(check, PUBLISH_CONFIRM_CTAS);
        if (!ok) return;
      }

      /* R3: re-encodación en el cliente (textura ≤300 KB con alpha intacto). */
      const texture = await encodeLinkTexture(designAsset.canvas);
      if (!texture) {
        setError(`El diseño es demasiado denso (${LINK_TEXTURE_MAX_BYTES / 1024} KB max): simplificá el vector.`);
        return;
      }
      const original = await encodeOriginalFromCanvas(designAsset.canvas);
      if (!original) {
        setError('No se pudo congelar el archivo original (cota 10 MB): simplificá el diseño.');
        return;
      }

      /* Imperial: el enlace congela también las imágenes del CUERPO y de la
       * BANDA (son de sesión). El visor las recompone con los mismos ajustes
       * que el editor; sin imagen, el bloque queda afuera y la pieza sale lisa. */
      let imperialDesigns:
        | {
            body?: { base64: string; mime: string; config: typeof s.imperialBody };
            band?: { base64: string; mime: string; config: typeof s.imperialBand };
          }
        | undefined;
      if (isImperialProduct(activeProduct)) {
        const bodyCanvas = s.imperialBodyAsset?.canvas ?? null;
        const bandCanvas = s.imperialBandAsset?.canvas ?? null;
        if (bodyCanvas || bandCanvas) {
          imperialDesigns = {};
          if (bodyCanvas) {
            const encoded = await encodeLinkDesignTexture(bodyCanvas);
            if (!encoded) {
              setError(
                `El diseño del cuerpo es demasiado denso (${LINK_DESIGN_TEXTURE_MAX_BYTES / 1024} KB max): simplificá la imagen.`,
              );
              return;
            }
            imperialDesigns.body = {
              base64: encoded.base64,
              mime: encoded.mime,
              config: s.imperialBody,
            };
          }
          if (bandCanvas) {
            /* Banda: se publica ya normalizada (trazo claro sobre negro
             * opaco). Así el visor reproduce el relieve aunque el PNG original
             * tuviera alfa con trazo oscuro o un fondo claro. */
            const normalizedBand = normalizeBandReliefCanvas(bandCanvas)?.canvas ?? bandCanvas;
            const encoded = await encodeLinkDesignTexture(normalizedBand, undefined, 'black');
            if (!encoded) {
              setError(
                `El diseño de la banda es demasiado denso (${LINK_DESIGN_TEXTURE_MAX_BYTES / 1024} KB max): simplificá la imagen.`,
              );
              return;
            }
            imperialDesigns.band = {
              base64: encoded.base64,
              mime: encoded.mime,
              config: s.imperialBand,
            };
          }
        }
      }

      let torpedoDesigns:
        | {
            body?: { base64: string; mime: string; config: typeof s.torpedoBody };
            band?: { config: typeof s.torpedoBand };
          }
        | undefined;
      if (isTorpedoProduct(activeProduct)) {
        /* La polaridad de la banda viaja SIEMPRE (aunque el cuerpo no tenga
         * imagen): el visor recompone la textura de la variante con ella. */
        torpedoDesigns = { band: { config: s.torpedoBand } };
        const bodyCanvas = s.torpedoBodyAsset?.canvas ?? null;
        if (bodyCanvas) {
          const encoded = await encodeLinkDesignTexture(bodyCanvas);
          if (!encoded) {
            setError(
              `El diseño del cuerpo es demasiado denso (${LINK_DESIGN_TEXTURE_MAX_BYTES / 1024} KB max): simplificá la imagen.`,
            );
            return;
          }
          torpedoDesigns.body = {
            base64: encoded.base64,
            mime: encoded.mime,
            config: s.torpedoBody,
          };
        }
      }

      /* Si el taller borra el nombre, el server decide el default con la
       * versión REAL (evita mandar un «· vN» calculado con datos viejos). */
      const titleForPublish = normalizeLinkTitle(linkTitle);

      const response = await fetch('/api/links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          projectId,
          ...(titleForPublish ? { title: titleForPublish } : {}),
          variants: [variant],
          ...(imperialDesigns ? { imperialDesigns } : {}),
          ...(torpedoDesigns ? { torpedoDesigns } : {}),
          design: {
            textureBase64: texture.base64,
            textureMime: texture.mime,
            originalBase64: original.base64,
            originalMime: original.mime,
          },
        }),
      });
      if (response.status === 402) {
        /* Cupo mensual agotado: reflejar 10/10 antes de abrir el Paywall. */
        const paywall = (await response.json().catch(() => null)) as
          | { code?: string; monthKey?: string; monthlyUsed?: number; monthlyLimit?: number }
          | null;
        if (paywall?.code === 'FREE_MONTHLY_LINKS_LIMIT') {
          setFreeUsage({
            monthKey: paywall.monthKey ?? monthKeyArgentina(),
            monthlyUsed: Math.max(
              0,
              typeof paywall.monthlyUsed === 'number'
                ? paywall.monthlyUsed
                : FREE_MONTHLY_LINKS_LIMIT,
            ),
            monthlyLimit:
              typeof paywall.monthlyLimit === 'number'
                ? paywall.monthlyLimit
                : FREE_MONTHLY_LINKS_LIMIT,
          });
        }
        onPaywallRequest(); // FREE ⇒ Paywall (decisión server-side, R8)
        return;
      }
      if (response.status === 401 && s.dirty) {
        setError('La sesión venció: iniciá sesión de nuevo.');
        return;
      }
      const data = (await response.json().catch(() => null)) as
        | PublishResult
        | { error?: string; reason?: string; activeCount?: number; limit?: number }
        | null;
      if (data && 'error' in data && data.error === 'PROJECT_ARCHIVED') {
        setBlocker(
          'El respaldo editable de este proyecto ya se limpió: no se pueden publicar versiones nuevas. El historial sigue disponible en «Mis enlaces».',
        );
        return;
      }
      if (data && 'error' in data && data.error === 'ACTIVE_LINKS_LIMIT') {
        const count = typeof data.activeCount === 'number' ? data.activeCount : activeLimit;
        const limit = typeof data.limit === 'number' ? data.limit : activeLimit;
        setActiveCount(count);
        setActiveLimit(limit);
        setBlocker(
          `Alcanzaste el máximo de ${limit} enlaces activos (${count}/${limit}). Esperá la respuesta del cliente, eliminá un enlace o dejá que venza para liberar un cupo.`,
        );
        return;
      }
      if (!response.ok || !data || !('linkId' in data)) {
        setError('No se pudo publicar el enlace (intenta de nuevo).');
        return;
      }
      setResult(data);
      setLinkTitle(data.title);
      setActiveCount((current) => data.activeCount ?? (current ?? 0) + 1);
      if (typeof data.activeLimit === 'number') setActiveLimit(data.activeLimit);
      setFreeUsage(data.freeUsage ?? null);
      setCopied(false);
      setError(null);
      /* Refresca el listado con la versión nueva encima (R1). */
      setVersions((prev) => [
        {
          linkId: data.linkId,
          version: data.version,
          title: data.title,
          createdAt: new Date().toISOString(),
          expiresAt: data.expiresAt,
          approvalsCount: 0,
          lastApprovedVariant: null,
          decision: null,
          decisionVariantId: null,
          decidedAt: null,
          decisionChannel: null,
          decisionEmailSentAt: null,
          decisionEmailError: null,
          observation: null,
          observedAt: null,
          observationChannel: null,
          observationEmailSentAt: null,
          observationEmailError: null,
        },
        ...(prev ?? []),
      ]);
    } catch (err) {
      // Un TypeError "Failed to fetch" acá es red/servidor, no validación:
      // sin este catch la promesa rechazada escapaba del modal sin mensaje.
      console.error('[link publish]', err);
      setError('No pudimos conectar. Revisá tu conexión y reintentá.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCopy(url: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      setError('El navegador bloqueó el portapapeles: copiá a mano.');
    }
  }

  async function handleDelete(linkId: string): Promise<void> {
    if (deletingId) return;
    setDeletingId(linkId);
    setError(null);
    /* Si el link borrado esperaba respuesta, libera un cupo del tope vigente. */
    const removed = (versions ?? []).find((v) => v.linkId === linkId);
    const removedWasActive =
      removed !== undefined &&
      removed.decision === null &&
      removed.approvalsCount === 0 &&
      Date.parse(removed.expiresAt) > Date.now();
    try {
      const response = await fetch(`/api/links/${linkId}`, { method: 'DELETE' });
      if (response.status === 401) {
        setError('La sesión venció: iniciá sesión de nuevo.');
        return;
      }
      if (!response.ok) {
        setError('No se pudo eliminar el enlace (intenta de nuevo).');
        return;
      }
      setVersions((prev) => (prev ?? []).filter((v) => v.linkId !== linkId));
      if (removedWasActive) {
        setActiveCount((current) =>
          current === null ? current : Math.max(0, current - 1),
        );
      }
      setConfirmDeleteId(null);
      if (result?.linkId === linkId) setResult(null);
    } catch {
      setError('No se pudo eliminar el enlace (revisá la conexión).');
    } finally {
      setDeletingId(null);
    }
  }

  if (!open) return null;

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm outline-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Compartir con tu cliente"
    >
      <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-line bg-panel p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold tracking-tight text-foreground">
              Compartir con tu cliente
            </h2>
            <p className="mt-2 text-base leading-relaxed text-foreground/90">
              Cada publicación crea una versión nueva vigente 48 horas. Las versiones anteriores
              quedan intactas y una observación no renueva la vigencia.
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-muted-soft hover:text-foreground/90"
            aria-label="Cerrar"
          >
            <X className="size-4" />
          </button>
        </div>

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-lg border border-danger/40 bg-danger/10 px-3 py-3 text-base leading-relaxed text-danger"
          >
            {error}
          </p>
        )}

        {result ? (
          /* ── §4: resultado — link corto + copiar + WhatsApp pre-armado ───── */
          <div className="mt-4 space-y-3">
            <div className="flex items-center gap-2 text-base font-medium text-success">
              <Check className="size-4" />
              <span className="min-w-0 truncate">
                Enlace listo · versión {result.version} · {result.title}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <code className="flex-1 truncate rounded-lg border border-line bg-surface px-2.5 py-2 text-sm text-accent">
                {result.url}
              </code>
              <Button variant="outline" size="sm" onClick={() => void handleCopy(result.url)}>
                {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
                {copied ? '¡Copiado!' : 'Copiar enlace'}
              </Button>
            </div>
            <a href={result.whatsappHref} target="_blank" rel="noreferrer" className="block">
              <Button variant="primary" size="md" className="w-full">
                <MessageCircle className="size-4" />
                Enviar por WhatsApp
              </Button>
            </a>
            <p className="text-sm leading-relaxed text-muted-strong">
              WhatsApp abre el selector de contactos: elegí a tu cliente. El número de tu Perfil
              queda como destino de la aprobación, no como destinatario de este envío.
            </p>
            <div className="rounded-lg border border-line bg-surface px-3 py-2.5 text-sm leading-relaxed whitespace-pre-line text-foreground/90">
              {result.message}
            </div>
            <p className="text-sm leading-relaxed text-muted-strong">
              Vigente 48 h · vence {formatEsDate(result.expiresAt)} (
              {linkTimeLeftLabel(Date.parse(result.expiresAt), Date.now())}).
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="md"
                onClick={() => {
                  setResult(null);
                  linkTitleTouchedRef.current = false;
                  setLinkTitle(defaultLinkTitle(projectTitle, nextLinkVersion(versions)));
                }}
              >
                <RefreshCw className="size-3.5" />
                Publicar otra versión
              </Button>
              <a href={result.url} target="_blank" rel="noreferrer" className="flex-1">
                <Button variant="ghost" size="md" className="w-full">
                  <ExternalLink className="size-3.5" />
                  Abrir vista del cliente
                </Button>
              </a>
            </div>
          </div>
        ) : (
          /* ── draft + versiones ──────────────────────────────────────────── */
          <div className="mt-4 space-y-3">
            <p className="rounded-lg border border-line bg-surface px-3 py-2.5 text-base leading-relaxed text-muted-strong">
              {activeFamily === 'matebox'
                ? 'Se publica el diseño actual con su escala, posición, modo y acabado.'
                : activeFamily === 'board' || activeFamily === 'box'
                  ? 'Se publica el diseño actual con su rotación y escala.'
                  : 'Se publica el diseño actual con su rotación, escala y espejo.'}
            </p>
            <div
              className={`flex items-center justify-between rounded-lg border px-3 py-2.5 text-base ${
                activeLimitReached
                  ? 'border-warning/40 bg-warning/10 text-warning'
                  : 'border-line bg-surface text-muted'
              }`}
            >
              <span>Propuestas esperando respuesta</span>
              <span className="font-bold tabular-nums">
                {activeCount === null ? '—' : activeCount}/{activeLimit}
              </span>
            </div>
            {freeUsage && (
              <p className="text-sm leading-relaxed text-muted-strong">
                <span className="font-semibold tabular-nums text-foreground/90">
                  {activeCount === null ? '—' : activeCount}/{activeLimit} activos
                </span>{' '}
                ·{' '}
                <span
                  className={
                    monthlyLimitReached
                      ? 'font-semibold tabular-nums text-warning'
                      : 'font-semibold tabular-nums text-foreground/90'
                  }
                >
                  {freeUsage.monthlyUsed}/{FREE_MONTHLY_LINKS_LIMIT} usados este mes
                </span>
              </p>
            )}
            {activeLimitReached && (
              <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-3 text-base leading-relaxed text-warning">
                Alcanzaste el máximo de {activeLimit} enlaces activos. Para publicar otro, esperá la
                respuesta del cliente, eliminá un enlace o dejá que venza alguno.
              </p>
            )}
            {monthlyLimitReached && !activeLimitReached && (
              <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-3 text-base leading-relaxed text-warning">
                Alcanzaste los {FREE_MONTHLY_LINKS_LIMIT} enlaces del plan FREE de este mes. El
                cupo se renueva el 1° del mes siguiente; con PRO publicás sin este tope.
              </p>
            )}
            {blocker && (
              <p className="rounded-lg border border-warning/30 bg-warning/10 px-3 py-3 text-base leading-relaxed text-warning">
                {blocker}
              </p>
            )}
            <div>
              <label
                htmlFor="link-title"
                className="text-sm font-semibold uppercase tracking-[.14em] text-muted-strong"
              >
                Nombre de esta propuesta
              </label>
              <input
                id="link-title"
                type="text"
                value={linkTitle}
                maxLength={LINK_TITLE_MAX}
                disabled={busy}
                onChange={(event) => {
                  linkTitleTouchedRef.current = true;
                  setLinkTitle(event.target.value);
                }}
                placeholder={defaultLinkTitle(projectTitle, 1)}
                className="mt-1.5 h-10 w-full rounded-lg border border-line bg-surface px-3 text-base text-foreground outline-none transition placeholder:text-muted-soft hover:border-line-strong focus:border-accent/60 focus:ring-2 focus:ring-accent/15 disabled:opacity-60"
              />
              <p className="mt-1.5 text-sm leading-relaxed text-muted">
                La vas a ver en «Mis enlaces» y en el mensaje de WhatsApp. Podés cambiarla
                después, sin afectar a las otras versiones.
              </p>
            </div>
            <Button
              variant="primary"
              size="md"
              className="w-full justify-center"
              disabled={busy || activeLimitReached}
              onClick={() => void handlePublish()}
            >
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
              {busy ? 'Publicando…' : 'Publicar versión nueva'}
            </Button>

            <div>
              <h3 className="text-sm font-semibold uppercase tracking-[.14em] text-muted-strong">
                Versiones de este proyecto{versions ? ` (${versions.length})` : ''} · nueva primero
              </h3>
              {versionsLoading && <p className="mt-2 text-base text-muted-strong">Cargando versiones…</p>}
              {versions && versions.length === 0 && (
                <p className="mt-2 text-base text-muted-strong">Todavía no publicaste enlaces.</p>
              )}
              {versions && versions.length > 0 && (
                <ul className="mt-2 space-y-1.5">
                  {versions.map((v) => {
                    const approved =
                      v.decision === 'approved' || (!v.decision && v.approvalsCount > 0);
                    const state: LinkEditionState = linkEditionState(
                      {
                        expiresAtMs: Date.parse(v.expiresAt),
                        approved,
                        rejected: v.decision === 'rejected',
                      },
                      Date.now(),
                    );
                    const observationEmailStatus = emailStatusLabel(
                      v.observationChannel,
                      v.observationEmailSentAt,
                      v.observationEmailError,
                    );
                    const decisionEmailStatus =
                      v.decisionEmailSentAt || v.decisionEmailError
                        ? emailStatusLabel(
                            v.decisionChannel,
                            v.decisionEmailSentAt,
                            v.decisionEmailError,
                          )
                        : '';
                    const url = canonicalLinkUrl(
                      v.linkId,
                      canonicalSiteOrigin(window.location.origin),
                      workshopSlug,
                    );
                    const linkPath = publicLinkPath(v.linkId, workshopSlug);
                    return (
                      <li
                        key={v.linkId}
                        className="rounded-lg border border-line bg-surface px-3 py-2.5 text-sm"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-muted">#{v.version}</span>
                          <span
                            className="max-w-[12rem] truncate font-semibold text-foreground/90"
                            title={v.title}
                          >
                            {v.title}
                          </span>
                          <code className="text-accent">{linkPath}</code>
                          <span
                            className={`ml-auto rounded-full border px-2 py-0.5 text-sm font-bold uppercase ${
                              state === 'rechazado'
                                ? 'border-danger/40 text-danger'
                                : state === 'aprobado'
                                  ? 'border-accent/50 text-accent'
                                  : state === 'vigente'
                                    ? 'border-success/40 text-success'
                                    : state === 'por_vencer'
                                      ? 'border-warning/40 text-warning'
                                      : 'border-line text-muted-soft'
                            }`}
                          >
                            {editionBadgeText(state)}
                          </span>
                          {v.observation && (
                            <span className="rounded-full border border-info/40 px-2 py-0.5 text-sm font-bold uppercase text-info">
                              CON OBSERVACIÓN
                            </span>
                          )}
                          <span className="text-sm text-muted-strong">
                            vence {formatEsDate(v.expiresAt)} (
                            {linkTimeLeftLabel(Date.parse(v.expiresAt), Date.now())})
                            {v.approvalsCount > 0 ? ` · ${v.approvalsCount} ✓` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => navigator.clipboard?.writeText(url).catch(() => {})}
                            className="text-muted-soft hover:text-foreground/90"
                            aria-label={`Copiar enlace ${v.linkId}`}
                          >
                            <Copy className="size-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteId((id) => (id === v.linkId ? null : v.linkId))
                            }
                            disabled={deletingId !== null}
                            className={
                              confirmDeleteId === v.linkId
                                ? 'text-danger'
                                : 'text-muted-soft hover:text-danger'
                            }
                            aria-label={`Eliminar enlace ${v.linkId}`}
                            title="Eliminar enlace"
                          >
                            <Trash2 className="size-3" />
                          </button>
                        </div>
                        {v.observation && (
                          <details className="mt-1.5 rounded-md border border-line bg-surface-soft px-2 py-1.5">
                            <summary className="cursor-pointer text-sm font-bold text-info">
                              {v.decision === 'rejected'
                                ? 'Motivo del rechazo'
                                : 'Observación del cliente'}
                            </summary>
                            <p className="mt-1 whitespace-pre-wrap break-words text-base leading-relaxed text-foreground/90">
                              {v.observation}
                            </p>
                            <p className="mt-1 text-sm text-muted-strong">
                              {formatLinkDate(v.observedAt)} ·{' '}
                              {channelLabel(v.observationChannel)}
                              {observationEmailStatus ? ` · ${observationEmailStatus}` : ''}
                            </p>
                            {v.decision === 'rejected' && v.decisionChannel && (
                              <p className="mt-0.5 text-sm text-muted-strong">
                                Canal del rechazo: {channelLabel(v.decisionChannel)}
                                {decisionEmailStatus ? ` · ${decisionEmailStatus}` : ''}
                              </p>
                            )}
                          </details>
                        )}
                        {v.decision && (
                          <p className="mt-1 text-sm text-muted-strong">
                            Decisión: {v.decision === 'approved' ? 'aprobada' : 'rechazada'} ·{' '}
                            {formatLinkDate(v.decidedAt)}
                          </p>
                        )}
                        {confirmDeleteId === v.linkId && (
                          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md border border-danger/30 bg-danger/10 px-2.5 py-2">
                            <span className="text-base text-danger">
                              ¿Eliminar {linkPath} y sus respuestas?
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleDelete(v.linkId)}
                              disabled={deletingId === v.linkId}
                              className="rounded-md border border-danger/40 px-2.5 py-1 text-sm font-bold text-danger hover:bg-danger/20 disabled:opacity-60"
                            >
                              {deletingId === v.linkId ? 'Eliminando…' : 'Sí, eliminar'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              disabled={deletingId === v.linkId}
                              className="px-2 py-1 text-sm text-muted-strong hover:text-foreground disabled:opacity-60"
                            >
                              Cancelar
                            </button>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        )}

        <div className="mt-4 border-t border-line pt-3">
          <Link
            href="/enlaces"
            className="inline-flex items-center gap-1.5 text-base font-semibold text-accent hover:underline"
          >
            <Link2 className="size-3.5" />
            Ver todas mis propuestas
          </Link>
        </div>
      </div>
    </div>
  );
}
