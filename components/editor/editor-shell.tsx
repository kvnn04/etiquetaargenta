'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, Box, Camera, FileDown, Link2, Lock } from 'lucide-react';
import { gate, type Capability, type Plan } from '@/lib/permissions';
import { resolveBranding } from '@/lib/branding';
import { isBoardProduct, isBoxProduct, isMateBoxProduct, isThermoProduct, isTorpedoProduct, resolveProduct } from '@/lib/catalog';
import { thermoAssetAspect } from '@/lib/compose-thermo-engraving';
import { boxAssetAspect } from '@/lib/compose-box-print';
import { boardAssetAspect } from '@/lib/compose-board-print';
import { mateBoxAssetAspect } from '@/lib/compose-matebox-print';
import { overflowBannerText, type OverflowCheck } from '@/lib/overflow';
import { torpedoOverflowBannerText } from '@/lib/torpedo-design';
import { captureFichaSnapshot, currentOverflowCheck } from '@/lib/quote/snapshot';
import { torpedoDimensions } from '@/lib/torpedo-geometry';
import { useDialogFocus } from '@/lib/ui/use-dialog-focus';
import TopBar from '@/components/editor/top-bar';
import PaywallModal, { type PriceInfo } from '@/components/paywall/paywall-modal';
import QuoteModal from '@/components/quote/quote-modal';
import { runFotoHdExport } from '@/components/quote/foto-hd';
import PlanWatcher from '@/components/session/plan-watcher';
import ProductSelector from '@/components/studio/product-selector';
import DimensionsCard from '@/components/studio/dimensions-card';
import TorpedoDimensionsCard from '@/components/studio/torpedo-dimensions-card';
import ColorPickerCard from '@/components/studio/color-picker-card';
import ThermoColorCard from '@/components/studio/thermo-color-card';
import BoxColorCard from '@/components/studio/box-color-card';
import BoardWoodCard from '@/components/studio/board-wood-card';
import MateBoxCard from '@/components/studio/matebox-card';
import DesignCard from '@/components/studio/design-card';
import ImperialDesignCard from '@/components/studio/imperial-design-card';
import TorpedoDesignCard from '@/components/studio/torpedo-design-card';
import LinkModal from '@/components/links/link-modal';
import AutoGiroBar from '@/components/studio/auto-giro-bar';
import PanelNav from '@/components/editor/panel-nav';
import LegalFooter from '@/components/legal/legal-footer';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import {
  DEV_DRAFT_KEY,
  defaultSnapshot,
  draftApplies,
  loadLatestProject,
  loadLocalDraft,
  type InitialProject,
} from '@/lib/projects/persistence';
import { restoreDesignAsset } from '@/lib/design-raster';
import {
  PROJECT_TITLE_MAX,
  defaultProjectTitle,
  normalizeProjectTitle,
} from '@/lib/projects/title';
import { useProjectPersistence } from '@/lib/projects/use-autosave';
import { useEditorStore } from '@/lib/store/editor';
import { Button } from '@/components/ui/button';

/**
 * La escena se carga lazy y sin SSR (R3F/Canvas es client-only): así la shell
 * hidrata siempre, y el motor 3D (three ~600 kB) no entra en el HTML inicial.
 */
const StudioScene = dynamic(() => import('@/components/studio/studio-scene'), {
  ssr: false,
  loading: () => (
    <div className="absolute inset-0 flex items-center justify-center">
      <div className="text-center">
        <Box className="mx-auto h-8 w-8 animate-pulse text-accent" />
        <p className="mt-3 text-xs text-white/60">Cargando escena 3D…</p>
      </div>
    </div>
  ),
});

export interface ShellProfile {
  exists: boolean;
  baseName: string;
  /** Nombre comercial definido en el Perfil (posición 2). */
  brandName: string | null;
  /** Slug único del nombre comercial para la URL pública (sin fila ⇒ `taller`). */
  workshopSlug: string;
  plan: Plan;
  graceExpiresAt: string | null;
  /** URL firmada del thumb del logo (solo para el header del propio taller). */
  logoThumbUrl?: string | null;
  /** Pos 9 (R4): pie de la Ficha con CTA de WhatsApp. */
  whatsappE164: string | null;
  /** Pos 9 (R4): pie de la Ficha con el handle de Instagram. */
  instagramHandle: string | null;
}

/* Acciones pay-gated — pos 9: Foto HD y Ficha Técnica YA EXPORTAN (ticket R7
 * + confirmación de desborde). "Ficha" abre el modal #quoteModal para AMBOS
 * planes (FREE ve la grilla con candado: al exportar, el server responde 402
 * y abre el Paywall — jamás una decisión client-side). */
type GatedActionKind = 'foto' | 'ficha' | 'link';
const GATED_ACTIONS: Array<{
  cap: Capability;
  label: string;
  icon: typeof Camera;
  action: GatedActionKind;
}> = [
  { cap: 'export.hd', label: 'Descargar foto HD', icon: Camera, action: 'foto' },
  { cap: 'export.hd', label: 'Generar ficha técnica', icon: FileDown, action: 'ficha' },
  { cap: 'links.generate', label: 'Compartir con tu cliente', icon: Link2, action: 'link' },
];

/* CTA del confirm de desborde para la Foto HD (R5 spec_escala). El publish del
 * Enlace Comercial (10A) manda los SUYOS desde su modal (PUBLISH_CONFIRM_CTAS):
 * la shell JAMÁS inventa la voz del llamador. */
const FICHA_EXPORT_CTAS = ['Exportar de todas formas', 'Volver a ajustar'] as const;

function graceDaysLeft(graceExpiresAt: string | null): number | null {
  if (!graceExpiresAt) return null;
  const diff = Date.parse(graceExpiresAt) - Date.now();
  if (Number.isNaN(diff)) return null;
  return Math.max(0, Math.ceil(diff / 86_400_000));
}

/**
 * Chip de estado del autosave (spec §5: "al abrir el simulador se restaura el
 * último mateModel guardado" — muestra que no hay trabajo perdido).
 */
function SaveChip({ dirty, lastSavedAt }: { dirty: boolean; lastSavedAt: string | null }) {
  const label = dirty
    ? 'Guardando…'
    : lastSavedAt
      ? `Guardado ${new Date(lastSavedAt).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}`
      : 'Sincronizado';
  return (
    <span
      className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
        dirty
          ? 'border-accent/40 bg-accent/[.06] text-accent'
          : 'border-success/30 bg-success/[.06] text-success'
      }`}
    >
      {label}
    </span>
  );
}

export default function EditorShell({
  userId,
  profile,
  legalVersions,
  devBypass = false,
  initialPaywallOpen = false,
  initialProject = null,
  projectUnavailable = false,
  projectArchived = false,
  archivedProjectTitle = null,
  newProject = false,
}: {
  userId: string;
  profile: ShellProfile;
  /** Posición 12 (R13.7/R13.13): versiones vigentes leídas SERVER-SIDE. */
  legalVersions: { terms: string; privacy: string };
  /** DEV ONLY: sin sesión ni backend; el autosave vive en localStorage. */
  devBypass?: boolean;
  /** Posición 13: “Reactivar PRO” abre el paywall normal en el editor. */
  initialPaywallOpen?: boolean;
  /** Proyecto ya validado server-side (ownership) + diseño persistido. */
  initialProject?: InitialProject | null;
  /** `?project=` inválido/ajeno/inexistente: aviso neutro, sin filtrar datos. */
  projectUnavailable?: boolean;
  /** El respaldo editable ya se limpió: el historial vive en «Mis enlaces». */
  projectArchived?: boolean;
  /** Título del proyecto archivado (para el aviso, sin cargar su estado). */
  archivedProjectTitle?: string | null;
  /** «Nuevo diseño»: arranca un proyecto en blanco (sin reusar el último). */
  newProject?: boolean;
}) {
  const [price, setPrice] = useState<PriceInfo | null>(null);
  const [priceError, setPriceError] = useState(false);
  const [paywallOpen, setPaywallOpen] = useState(initialPaywallOpen);
  const [actionHint, setActionHint] = useState<string | null>(null);
  const [designRestoreError, setDesignRestoreError] = useState(false);
  /* R7: estado del auto-giro — dispositivo solamente, NO se persiste. La
   * interacción sobre el lienzo (OrbitControls 'start') pausa el giro y queda
   * en pausa hasta que el tallerista lo reactive con el botón. */
  const [spinning, setSpinning] = useState(false);
  const pauseSpin = useCallback(() => setSpinning(false), []);
  /* Atajo de cámara "Ver grabado": estado de DISPOSITIVO (como el giro), no
   * viaja al proyecto. Encuadra la corona (o la banda del Torpedo) para leer
   * el trazado de canto. */
  const [engravingView, setEngravingView] = useState(false);

  /* ── Pos 9: Ficha Técnica (modal #quoteModal) + Foto HD ───────────────────
   * obsText: R5/§5 — el texto libre es de SESIÓN (memoria de la shell): si el
   * modal se cierra y re-abre, las observaciones sobreviven; JAMÁS viaja al
   * jsonb de projects. */
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [obsText, setObsText] = useState('');
  const [fotoBusy, setFotoBusy] = useState(false);
  /* Pos 10A: modal del Enlace Comercial + linkId VIGENTE del proyecto (la
   * versión más nueva sin expirar) que se estampa en la Ficha (input dejado
   * en PASSTHROUGH por pos 9). */
  const [linkOpen, setLinkOpen] = useState(false);
  const [activeLinkId, setActiveLinkId] = useState<string | null>(null);
  const [activeLinkTitle, setActiveLinkTitle] = useState<string | null>(null);
  /* R5 spec_escala + R7 10A: confirmación de desborde como mini-diálogo
   * REUTILIZABLE — los CTA los manda el llamador (foto: "Exportar de todas
   * formas"; publish del enlace: "Publicar de todas formas"). */
  const [overflowConfirm, setOverflowConfirm] = useState<{
    check: OverflowCheck;
    ctas: readonly string[];
  } | null>(null);
  const overflowResolveRef = useRef<((ok: boolean) => void) | null>(null);

  const askOverflowConfirm = useCallback(
    (check: OverflowCheck, ctas: readonly string[] = FICHA_EXPORT_CTAS): Promise<boolean> => {
      return new Promise((resolve) => {
        overflowResolveRef.current = resolve;
        setOverflowConfirm({ check, ctas });
      });
    },
    [],
  );

  const answerOverflowConfirm = useCallback((ok: boolean) => {
    setOverflowConfirm(null);
    overflowResolveRef.current?.(ok);
    overflowResolveRef.current = null;
  }, []);

  const overflowDialogRef = useDialogFocus<HTMLDivElement>(
    overflowConfirm !== null,
    () => answerOverflowConfirm(false),
  );

  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const router = useRouter();
  const mateModel = useEditorStore((s) => s.mateModel);
  const setMateModel = useEditorStore((s) => s.setMateModel);
  const product = useMemo(() => resolveProduct(mateModel), [mateModel]);
  const thermo = isThermoProduct(product);
  const box = isBoxProduct(product);
  const board = isBoardProduct(product);
  const matebox = isMateBoxProduct(product);
  const torpedo = isTorpedoProduct(product);
  const dirty = useEditorStore((s) => s.dirty);
  const lastSavedAt = useEditorStore((s) => s.lastSavedAt);
  const offlineDraft = useEditorStore((s) => s.offlineDraft);
  /* R3 (pos 8): el contador del demo se AGOTA al cargar el primer diseño — el
   * asset es de sesión (el upload real al Storage llega en pos 10), así que el
   * badge cuenta el asset EN MEMORIA: reemplazo libre dentro del mismo slot. */
  const designAsset = useEditorStore((s) => s.designAsset);
  /* Pos 10A: projectId del store — el modal publica el diseño vigente. */
  const projectId = useEditorStore((s) => s.projectId);
  const freeDemo = profile.plan === 'free';

  /* Índice del panel: solo las secciones que existen para el producto activo. */
  const panelSections = useMemo(() => {
    const sections = [{ id: 'panel-producto', label: 'Producto' }];
    if (!thermo && !box && !board && !matebox) {
      sections.push({ id: 'panel-medidas', label: 'Medidas' });
    }
    sections.push(
      { id: 'panel-materiales', label: 'Materiales' },
      { id: 'panel-diseno', label: 'Diseño' },
      { id: 'panel-exportar', label: 'Exportar' },
    );
    return sections;
  }, [thermo, box, board, matebox]);

  /* ── Título del proyecto (editable; default «Producto · DD/MM») ───────────
   * El input es la única fuente de verdad en la shell. El server asigna el
   * default al insertar el proyecto; si el taller escribió un título antes
   * del primer guardado, se manda por PATCH apenas existe el projectId. */
  const [projectTitle, setProjectTitle] = useState(initialProject?.title ?? '');
  const [titleSaving, setTitleSaving] = useState(false);
  const [titleError, setTitleError] = useState(false);
  const titleSavedRef = useRef(initialProject?.title ?? '');
  const titleTouchedRef = useRef(false);
  const titleProjectRef = useRef<string | null>(initialProject?.projectId ?? null);

  useEffect(() => {
    if (!initialProject) return;
    if (titleProjectRef.current === initialProject.projectId) return;
    titleProjectRef.current = initialProject.projectId;
    titleSavedRef.current = initialProject.title;
    titleTouchedRef.current = false;
    setProjectTitle(initialProject.title);
    setTitleError(false);
  }, [initialProject]);

  useEffect(() => {
    if (!projectId || titleProjectRef.current === projectId) return;
    titleProjectRef.current = projectId;
    if (!titleSavedRef.current) {
      /* Proyecto recién insertado: el server ya guardó el default. */
      const fallback = defaultProjectTitle(useEditorStore.getState().mateModel);
      titleSavedRef.current = fallback;
      setProjectTitle((current) => current || fallback);
    }
  }, [projectId]);

  useEffect(() => {
    if (devBypass || !projectId || !titleTouchedRef.current) return;
    const normalized = normalizeProjectTitle(projectTitle);
    if (!normalized || normalized === titleSavedRef.current) return;
    const targetProjectId = projectId;
    const timer = setTimeout(() => {
      setTitleSaving(true);
      setTitleError(false);
      void fetch(`/api/projects/${targetProjectId}/title`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: normalized }),
      })
        .then((res) => {
          if (!res.ok) throw new Error(String(res.status));
          /* El PATCH puede volver después de «Nuevo diseño»: no debe pisar
           * el estado del proyecto nuevo. */
          if (titleProjectRef.current !== targetProjectId) return;
          titleSavedRef.current = normalized;
        })
        .catch(() => {
          if (titleProjectRef.current === targetProjectId) setTitleError(true);
        })
        .finally(() => setTitleSaving(false));
    }, 700);
    return () => clearTimeout(timer);
  }, [projectTitle, projectId, devBypass]);

  function handleTitleBlur(): void {
    const normalized = normalizeProjectTitle(projectTitle);
    if (normalized) {
      setProjectTitle(normalized);
      return;
    }
    /* Vacío: default «Producto · DD/MM» (y PATCH si el proyecto ya existe). */
    if (!projectId) {
      titleTouchedRef.current = false;
      setProjectTitle('');
      return;
    }
    titleTouchedRef.current = true;
    setProjectTitle(defaultProjectTitle(mateModel));
  }

  /* Restore del proyecto (R1 Happy Path: "restaura su último proyecto
   * guardado… camionero por defecto si no existe estado"). En producción el
   * SERVER ya resolvió el proyecto y validó ownership:
   *   · `?project=` ⇒ ESE proyecto (no el último);
   *   · sin param ⇒ el más reciente.
   * El draft local SOLO pisa si pertenece al mismo proyecto y es más nuevo
   * (last-write-wins §6). El diseño original persistido se descarga aparte
   * con la URL firmada que el server entregó al dueño. */
  useEffect(() => {
    if (devBypass && !newProject) {
      // DEV ONLY: sin sesión no hay proyecto en Supabase; manda el draft local
      // aislado del bypass (el borrador real no se toca).
      const draft = loadLocalDraft(DEV_DRAFT_KEY);
      if (draft) {
        useEditorStore.getState().restoreState(draft.state, null);
        useEditorStore.getState().markDirty();
      }
      return;
    }

    /* «Nuevo diseño»: el store puede conservar el proyecto anterior (SPA).
     * Se limpia a un snapshot en blanco y el primer cambio crea un proyecto
     * nuevo — jamás se reusa ni se pisa el último proyecto. */
    if (newProject) {
      const store = useEditorStore.getState();
      store.restoreState(defaultSnapshot(), null);
      titleProjectRef.current = null;
      titleSavedRef.current = '';
      titleTouchedRef.current = false;
      setProjectTitle('');
      setTitleSaving(false);
      setTitleError(false);
      return;
    }

    if (initialProject) {
      const store = useEditorStore.getState();
      /* Idempotente ante router.refresh() (PlanWatcher, Realtime): si el store
       * YA apunta a este proyecto, no re-restauramos el snapshot server — así
       * un refresh no pisa ediciones en curso. Sí completamos el diseño si
       * todavía no está en memoria (primer render / StrictMode). */
      if (store.projectId !== initialProject.projectId) {
        const draft = loadLocalDraft();
        const useDraft = draftApplies(draft, {
          projectId: initialProject.projectId,
          updatedAt: initialProject.updatedAt,
        });
        const state = useDraft && draft ? draft.state : initialProject.state;
        store.restoreState(state, initialProject.projectId);
        if (useDraft) store.markDirty();
      }

      if (!initialProject.design) return;
      if (useEditorStore.getState().designAsset) return;

      const targetProjectId = initialProject.projectId;
      void (async () => {
        try {
          const restored = await restoreDesignAsset(initialProject.design!);
          const current = useEditorStore.getState();
          if (current.projectId !== targetProjectId) return; // cambió de proyecto
          if (current.designAsset) return; // el tallerista ya cargó otro archivo
          current.loadDesignAsset(restored.asset);
          current.setInkEnvelope(restored.inkEnvelope);
          current.setInkScanDegraded(restored.degraded);
          setDesignRestoreError(false);
        } catch (e) {
          console.error('[editor design restore]:', e instanceof Error ? e.message : e);
          if (useEditorStore.getState().projectId === targetProjectId) {
            setDesignRestoreError(true);
          }
        }
      })();
      return;
    }

    /* Proyecto archivado: no cargar OTRO proyecto detrás del aviso. El store
     * puede conservar el proyectoId de una visita anterior (SPA): se limpia
     * para que un autosave no escriba en un proyecto ajeno al pedido. */
    if (projectArchived) {
      const store = useEditorStore.getState();
      if (store.projectId !== null) {
        store.restoreState(defaultSnapshot(), null);
      }
      return;
    }

    // Fallback (sin proyecto server-side): último proyecto + draft local.
    void (async () => {
      const server = await loadLatestProject(supabase);
      const draft = loadLocalDraft();
      const store = useEditorStore.getState();
      if (store.projectId) return; // ya inicializado por otra vía
      const useDraft = draftApplies(
        draft,
        server?.projectId && server.updatedAt
          ? { projectId: server.projectId, updatedAt: server.updatedAt }
          : null,
      );
      if (useDraft && draft) {
        store.restoreState(draft.state, server?.projectId ?? null);
        store.markDirty();
      } else if (server) {
        store.restoreState(server.state, server.projectId);
      }
    })();
  }, [initialProject, supabase, devBypass, projectArchived, newProject]);

  /* «Nuevo diseño»: el primer autosave crea el proyecto. En cuanto existe,
   * la URL deja de pedir `nuevo=1` y pasa a apuntar a ESE proyecto: un
   * refresh reabre lo creado en vez de arrancar otro en blanco.
   * El guard contra el store evita navegar con el `projectId` VIEJO de una
   * visita anterior (SPA): sólo cuenta el proyecto que el autosave acaba de
   * crear, después de que el reset a blanco ya limpió el store. */
  useEffect(() => {
    if (!newProject || !projectId) return;
    if (useEditorStore.getState().projectId !== projectId) return;
    router.replace(`/editor?project=${projectId}`, { scroll: false });
  }, [newProject, projectId, router]);

  /* Autosave (debounce 2 s, last-write-wins, borrador offline con backoff).
   * DEV ONLY: en bypass guarda solo el borrador local (sin Supabase). */
  useProjectPersistence(supabase, { localOnly: devBypass });

  /* Pos 10A: link ACTIVO = la versión más nueva que NO expiró (el GET devuelve
   * versiones desc; la primera vigente gana). Se consulta al abrir la Ficha y
   * al cerrar el modal del enlace — así un publish fresco queda ligado al
   * snapshot DNA de la ficha sin estados extra. */
  const loadActiveLinkId = useCallback(async (): Promise<void> => {
    const pid = useEditorStore.getState().projectId;
    if (!pid) {
      setActiveLinkId(null);
      setActiveLinkTitle(null);
      return;
    }
    try {
      const res = await fetch(`/api/links?projectId=${pid}`);
      if (!res.ok) {
        setActiveLinkId(null);
        setActiveLinkTitle(null);
        return;
      }
      const data = (await res.json()) as {
        versions: Array<{ linkId: string; title?: string; expiresAt: string }>;
      };
      const now = Date.now();
      const active = data.versions.find((v) => Date.parse(v.expiresAt) > now) ?? null;
      setActiveLinkId(active?.linkId ?? null);
      setActiveLinkTitle(active?.title ?? null);
    } catch {
      setActiveLinkId(null); // sin red: la ficha sale sin enlace (honesto)
      setActiveLinkTitle(null);
    }
  }, []);

  useEffect(() => {
    if (quoteOpen) void loadActiveLinkId();
  }, [quoteOpen, loadActiveLinkId]);

  useEffect(() => {
    let alive = true;
    fetch('/api/config/pricing')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: { amount: number; currency: string; updatedAt: string }) => {
        if (alive) setPrice({ amount: data.amount, currency: data.currency, updatedAt: data.updatedAt });
      })
      .catch(() => alive && setPriceError(true));
    return () => {
      alive = false;
    };
  }, []);

  const priceText = price
    ? new Intl.NumberFormat('es-AR', {
        style: 'currency',
        currency: price.currency,
        maximumFractionDigits: 0,
      }).format(price.amount)
    : null;

  function handleGatedClick(entry: (typeof GATED_ACTIONS)[number]): void {
    /* Ficha Técnica (pos 9): ENTRA libre Y pro — la grilla es la vista previa
     * del snapshot y el access real lo decide el SERVER al pedir el ticket
     * (402 ⇒ Paywall, R7). */
    if (entry.action === 'ficha') {
      setActionHint(null);
      setQuoteOpen(true);
      return;
    }
    if (gate(entry.cap, profile.plan)) {
      if (entry.action === 'foto') {
        void handleFotoHd();
        return;
      }
      /* Pos 10A: el Enlace Comercial YA PUBLICA — abre el modal de versiones;
       * el 402 real (paywall) lo dicta el SERVER al publicar (R8), jamás el
       * cliente: si el claim de plan quedó desactualizado, el modal muestra
       * el Paywall del mismo modo. */
      setLinkOpen(true);
      return;
    }
    // FREE: ningún error técnico — se abre el Paywall (§4 spec_auth).
    setPaywallOpen(true);
  }

  /* ── Pos 9: FOTO HD — ticket R7 + confirmación de desborde + descarga ───── */
  async function handleFotoHd(): Promise<void> {
    if (fotoBusy) return;
    setActionHint(null);
    const s = useEditorStore.getState();
    const activeProduct = resolveProduct(s.mateModel);
    const activeThermo = isThermoProduct(activeProduct) ? activeProduct : null;
    const activeBox = isBoxProduct(activeProduct) ? activeProduct : null;
    const activeBoard = isBoardProduct(activeProduct) ? activeProduct : null;
    const activeMateBox = isMateBoxProduct(activeProduct) ? activeProduct : null;
    /* Torpedo: el chequeo de la Foto HD usa la tira de la banda metálica fija,
     * no la envolvente polar de la virola ni los sliders globales. */
    const activeFixed = isTorpedoProduct(activeProduct) ? activeProduct.fixed : null;
    const activeTorpedo = isTorpedoProduct(activeProduct) ? activeProduct : null;
    const torpedoBandHeightMm = activeTorpedo
      ? (() => {
          const dims = torpedoDimensions(activeTorpedo);
          return dims.bandEngravingTopY - dims.bandEngravingBaseY;
        })()
      : 0;
    const brand = resolveBranding(
      {
        brandName: profile.brandName,
        displayName: profile.baseName,
        logoThumbUrl: profile.logoThumbUrl ?? null,
        instagramHandle: profile.instagramHandle,
      },
      { plan: profile.plan },
    );
    const check = currentOverflowCheck({
      hasDesignAsset: s.designAsset != null,
      inkEnvelope: s.inkEnvelope,
      inkScanDegraded: s.inkScanDegraded,
      baseSideMm:
        s.designAsset?.baseSideMm ??
        activeFixed?.engravingOuterDiameterMm ??
        s.extDiameter,
      extDiameterMm: activeFixed?.engravingOuterDiameterMm ?? s.extDiameter,
      intDiameterMm: activeFixed?.engravingInnerDiameterMm ?? s.intDiameter,
      scalePct: s.design.scale,
      thermo: activeThermo
        ? {
            spec: activeThermo.thermo,
            offsetYPct: s.thermo.offsetYPct,
            aspect: thermoAssetAspect(s.designAsset?.canvas ?? null),
          }
        : null,
      box: activeBox
        ? {
            spec: activeBox.box,
            rotationDeg: s.design.rotation,
            aspect: boxAssetAspect(s.designAsset?.canvas ?? null),
          }
        : null,
      board: activeBoard
        ? {
            spec: activeBoard.board,
            rotationDeg: s.design.rotation,
            aspect: boardAssetAspect(s.designAsset?.canvas ?? null),
          }
        : null,
      matebox: activeMateBox
        ? {
            spec: activeMateBox.matebox,
            aspect: mateBoxAssetAspect(s.designAsset?.canvas ?? null),
          }
        : null,
      torpedo: activeTorpedo ? { bandHeightMm: torpedoBandHeightMm } : null,
    });
    /* Hash ligado al contenido VIGENTE (R7): el mismo contrato de captura de
     * la ficha, sin observaciones (la foto no imprime texto). */
    const snap = captureFichaSnapshot({
      state: {
        mateModel: s.mateModel,
        extDiameter: s.extDiameter,
        intDiameter: s.intDiameter,
        bodyPreset: s.bodyPreset,
        metalPreset: s.metalPreset,
        bodyColor: s.bodyColor,
        virolaColor: s.virolaColor,
        design: s.design,
        thermo: s.thermo,
        box: s.box,
        board: s.board,
        matebox: s.matebox,
      },
      designAssetPresent: s.designAsset != null,
      designAspect: activeMateBox
        ? mateBoxAssetAspect(s.designAsset?.canvas ?? null)
        : activeBoard
          ? boardAssetAspect(s.designAsset?.canvas ?? null)
          : activeBox
            ? boxAssetAspect(s.designAsset?.canvas ?? null)
            : thermoAssetAspect(s.designAsset?.canvas ?? null),
      hasProject: s.projectId != null,
      overflow: check,
      inkDegraded: s.inkScanDegraded,
      brand,
      whatsappE164: profile.whatsappE164,
    });

    setFotoBusy(true);
    try {
      const downloaded = await runFotoHdExport({
        view: {
          mateModel: s.mateModel,
          extDiameterMm: s.extDiameter,
          intDiameterMm: s.intDiameter,
          bodyPreset: s.bodyPreset,
          metalPreset: s.metalPreset,
          bodyColor: s.bodyColor,
          virolaColor: s.virolaColor,
          rotationDeg: s.design.rotation,
          mirror: s.design.mirror,
          scalePct: s.design.scale,
          designAsset: s.designAsset?.canvas ?? null,
          thermo: s.thermo,
          box: s.box,
          board: s.board,
          matebox: s.matebox,
          boxTintApplies: Boolean(s.designAsset),
          imperialBodyDesign: s.imperialBodyAsset
            ? { canvas: s.imperialBodyAsset.canvas, config: s.imperialBody }
            : null,
          imperialBandDesign: s.imperialBandAsset
            ? { canvas: s.imperialBandAsset.canvas, config: s.imperialBand }
            : null,
          torpedoBodyDesign: s.torpedoBodyAsset
            ? { canvas: s.torpedoBodyAsset.canvas, config: s.torpedoBody }
            : null,
        },
        check,
        snapshotHash: snap.hash,
        tallerTitle: brand.title,
        productId: activeProduct.id,
        confirmOverflow: askOverflowConfirm,
        onPaywallRequest: () => setPaywallOpen(true),
        onError: (msg) => setActionHint(msg),
      });
      if (downloaded) setActionHint('Foto HD descargada ✓');
    } finally {
      setFotoBusy(false);
    }
  }

  /* R4 (pos 8): bloqueo de rutas DOM del lienzo SOLO en demo (la protección es
   * honesta: capturas del SO quedan cubiertas por la marca de agua cocida).
   * Blob URLs: NINGUNO se expone desde pos 8 — el asset vive como canvas en
   * memoria de sesión (sin URL descargable que arrastrar). */
  const blockFreeDownload = useCallback((e: React.SyntheticEvent) => e.preventDefault(), []);

  return (
    <div className="flex min-h-screen flex-col">
      {!devBypass && <PlanWatcher userId={userId} />}
      <TopBar
        plan={profile.plan}
        baseName={profile.brandName?.trim() || profile.baseName}
        logoThumbUrl={profile.logoThumbUrl}
        graceDaysLeft={profile.plan === 'pro_grace' ? graceDaysLeft(profile.graceExpiresAt) : null}
        priceText={priceText}
        demoUsed={designAsset != null}
        onUnlockRequest={() => setPaywallOpen(true)}
      />

      {projectUnavailable && (
        <div className="mx-auto mt-4 w-full max-w-7xl px-4">
          <p
            role="status"
            className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2.5 text-xs leading-relaxed text-warning"
          >
            Ese proyecto no está disponible. Abrimos tu último proyecto guardado.
          </p>
        </div>
      )}

      {projectArchived && !projectId && (
        <div className="mx-auto mt-4 w-full max-w-7xl px-4">
          <div
            role="status"
            className="rounded-xl border border-info/40 bg-info/10 px-3 py-2.5 text-xs leading-relaxed text-info"
          >
            <p>
              <span className="font-semibold">
                {archivedProjectTitle ? `«${archivedProjectTitle}»` : 'Este proyecto'}
              </span>{' '}
              ya no se puede editar. El historial de enlaces y respuestas sigue disponible.
            </p>
            <Link
              href="/enlaces"
              className="mt-1.5 inline-block font-semibold text-info underline underline-offset-2"
            >
              Ver el historial
            </Link>
          </div>
        </div>
      )}

      {designRestoreError && !designAsset && (
        <div className="mx-auto mt-2 w-full max-w-7xl px-4">
          <p
            role="status"
            className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2.5 text-xs leading-relaxed text-warning"
          >
            No pudimos recuperar el diseño guardado. Volvé a cargar el archivo en la sección
            «Diseño» para seguir editando.
          </p>
        </div>
      )}

      <main className="mx-auto grid w-full max-w-7xl flex-1 gap-5 px-4 py-6 pb-28 lg:grid-cols-[1fr_320px] lg:pb-8">
        {/* Estudio 3D (posiciones 4–7: catálogo + medidas + color + grabado con rotación/
            escala + guías + auto-giro + pulso de desborde) · pos 8 R4: en demo, bloqueo
            DOM del lienzo (contextmenu/arrastre) + watermark cocida (prop watermark). */}
        <section
          className={[
            'relative min-h-[420px] overflow-hidden rounded-2xl border border-line bg-[#1C1A19] lg:sticky lg:top-20 lg:h-[calc(100vh-6rem)] lg:min-h-0 lg:self-start',
            freeDemo ? 'select-none' : '',
          ].join(' ')}
          onContextMenu={freeDemo ? blockFreeDownload : undefined}
          onDragStart={freeDemo ? blockFreeDownload : undefined}
        >
          <StudioScene
            spinning={spinning}
            onUserInteracted={pauseSpin}
            watermark={freeDemo}
            engravingView={engravingView}
          />
          <div className="pointer-events-none absolute left-3 top-3 z-10 rounded-lg border border-line bg-surface/90 px-2.5 py-1.5 text-[11px] font-semibold text-muted-strong backdrop-blur">
            Estudio 3D
          </div>
          {/* R7: barra flotante de la pestaña Estudio 3D — "Girar 360°"/"Pausar"
              + atajo de cámara "Ver grabado"/"Vista general". */}
          <AutoGiroBar
            spinning={spinning}
            onToggle={() => {
              /* Termo: el grabado vive al costado. Girar mientras "Ver grabado"
               * está activo lo saca de cuadro; el giro devuelve la vista
               * general (en los mates la corona se ve girar igual). */
              if (!spinning && thermo) setEngravingView(false);
              setSpinning((v) => !v);
            }}
            engravingView={engravingView}
            engravingLabel={box ? 'Ver estampado' : 'Ver grabado'}
            spinEnabled={!board}
            onToggleEngravingView={() => {
              /* Termo: congelar el giro al entrar al encuadre del grabado
               * (la cámara no puede seguir el giro sin anularlo). */
              if (!engravingView && thermo) setSpinning(false);
              setEngravingView((v) => !v);
            }}
          />
        </section>

        {/* Panel derecho */}
        <aside className="min-w-0 space-y-4">
          <PanelNav sections={panelSections} />

          {!profile.exists && (
            <div className="rounded-xl border border-warning/40 bg-warning/10 px-3 py-2.5 text-xs leading-relaxed text-warning">
              Completá tu perfil para que tus fichas lleven tu marca.{' '}
              <Link href="/perfil" className="font-semibold underline underline-offset-2">
                Ir a Perfil
              </Link>
            </div>
          )}

          <section
            id="panel-producto"
            className="scroll-mt-32 rounded-xl border border-line bg-panel p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-accent/80">
                  Producto
                </p>
                <h2 className="mt-1 text-base font-semibold text-foreground">Elegí el modelo</h2>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  El color, el grabado y la escala se conservan al cambiar de producto.
                </p>
              </div>
              <SaveChip dirty={dirty || titleSaving} lastSavedAt={lastSavedAt} />
            </div>
            <div className="mt-4">
              <label
                htmlFor="project-title"
                className="text-[11px] font-semibold uppercase tracking-[.14em] text-muted-soft"
              >
                Nombre del proyecto
              </label>
              <input
                id="project-title"
                type="text"
                value={projectTitle}
                maxLength={PROJECT_TITLE_MAX}
                onChange={(event) => {
                  titleTouchedRef.current = true;
                  setProjectTitle(event.target.value);
                }}
                onBlur={handleTitleBlur}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') event.currentTarget.blur();
                }}
                placeholder="Producto · dd/mm"
                className="mt-1.5 h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm text-foreground outline-none transition placeholder:text-muted-soft hover:border-line-strong focus:border-accent/60 focus:ring-2 focus:ring-accent/15"
              />
              <p className="mt-1.5 text-[11px] text-muted-soft">
                Se usa para ordenar tus proyectos en Mis enlaces.
              </p>
              {titleError && (
                <p className="mt-1 text-xs text-danger">
                  No pudimos guardar el nombre. Reintentá.
                </p>
              )}
            </div>

            <div className="mt-4">
              <ProductSelector
                activeId={mateModel}
                plan={profile.plan}
                onSelect={setMateModel}
                onLockedSelect={() => setPaywallOpen(true)}
              />
            </div>
            {offlineDraft && (
              <p className="mt-3 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-[11px] leading-relaxed text-warning">
                Sin conexión. Tus cambios quedaron guardados en este dispositivo y se sincronizan
                al reconectar.
              </p>
            )}
          </section>

          {!thermo && !box && !board && !matebox && (
            <section id="panel-medidas" className="scroll-mt-32">
              {torpedo ? <TorpedoDimensionsCard /> : <DimensionsCard />}
            </section>
          )}

          <section id="panel-materiales" className="scroll-mt-32">
            {board ? (
              <BoardWoodCard />
            ) : matebox ? (
              <MateBoxCard />
            ) : box ? (
              <BoxColorCard />
            ) : thermo ? (
              <ThermoColorCard />
            ) : (
              <ColorPickerCard />
            )}
          </section>

          <section id="panel-diseno" className="scroll-mt-32">
            <DesignCard />
            {product.id === 'imperial' && (
              <div className="mt-4">
                <ImperialDesignCard />
              </div>
            )}
            {torpedo && (
              <div className="mt-4">
                <TorpedoDesignCard />
              </div>
            )}
          </section>

          {actionHint && (
            <div
              role="status"
              className="rounded-xl border border-accent/30 bg-accent/10 px-3 py-2.5 text-xs text-accent"
            >
              {actionHint}
            </div>
          )}

          <section
            id="panel-exportar"
            className="scroll-mt-32 rounded-xl border border-accent/25 bg-panel p-4"
          >
            <p className="text-[11px] font-semibold uppercase tracking-[.18em] text-accent/80">
              Exportar
            </p>
            <h2 className="mt-1 text-base font-semibold text-foreground">Llevá tu diseño al cliente</h2>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Descargá una foto en alta calidad, generá la ficha técnica o compartí una propuesta
              interactiva.
            </p>

            <div className="mt-4 space-y-2">
              {GATED_ACTIONS.map((entry) => {
                const unlocked = gate(entry.cap, profile.plan);
                const primary = entry.action === 'link';
                return (
                  <Button
                    key={entry.label}
                    variant={primary ? 'primary' : 'outline'}
                    size="md"
                    className="w-full justify-start"
                    disabled={fotoBusy && entry.action === 'foto'}
                    onClick={() => handleGatedClick(entry)}
                  >
                    <entry.icon className="h-4 w-4" aria-hidden />
                    <span className="flex-1 text-left">{entry.label}</span>
                    {!unlocked && (
                      <>
                        <Lock className="h-4 w-4 text-muted-soft" aria-hidden />
                        <span className="sr-only">Disponible en Plan PRO</span>
                      </>
                    )}
                  </Button>
                );
              })}
            </div>

            <p className="mt-3 text-[11px] leading-relaxed text-muted-soft">
              {profile.plan === 'free'
                ? 'Las descargas y los enlaces para clientes están disponibles en Plan PRO.'
                : 'La ficha y el enlace quedan guardados en Mis enlaces.'}
            </p>
          </section>
        </aside>
      </main>

      <footer className="border-t border-line px-4 py-5">
        <div className="mx-auto max-w-3xl">
          <LegalFooter variant="compact" />
          <p className="mt-4 text-center text-[11px] text-muted-soft">
            MOCAP 3D · Simulador de mates
          </p>
        </div>
      </footer>

      {/* Pos 9: modal #quoteModal — snapshot inmutable + grilla + export.
          Las observaciones viven en la shell (sesión): sobreviven re-abrir.
          Pos 10A: linkId = enlace VIGENTE del proyecto (PASSTHROUGH al DNA).
          El modal del enlace se apila ENCIMA de la ficha (mismo z, va después
          en el DOM) para generar/compartir sin cerrar la Ficha. */}
      <QuoteModal
        open={quoteOpen}
        onClose={() => setQuoteOpen(false)}
        plan={profile.plan}
        linkId={activeLinkId}
        linkTitle={activeLinkTitle}
        profile={{
          brandName: profile.brandName,
          baseName: profile.baseName,
          workshopSlug: profile.workshopSlug,
          logoThumbUrl: profile.logoThumbUrl ?? null,
          whatsappE164: profile.whatsappE164,
          instagramHandle: profile.instagramHandle,
        }}
        onPaywallRequest={() => setPaywallOpen(true)}
        observaciones={obsText}
        onObservacionesChange={setObsText}
        onGenerateLink={() => setLinkOpen(true)}
      />

      {/* Pos 10A: modal del Enlace Comercial — publish congelado + versiones.
          El caller manda su propio confirm (CTAs "Publicar/Volver"); los
          errores de publish/copiar viven DENTRO del modal (la shell queda
          detrás del overlay). */}
      <LinkModal
        open={linkOpen}
        onClose={() => {
          setLinkOpen(false);
          void loadActiveLinkId(); // un publish fresco queda ligado a la ficha
        }}
        projectId={projectId}
        projectTitle={projectTitle}
        designAsset={designAsset}
        workshopSlug={profile.workshopSlug}
        onPaywallRequest={() => setPaywallOpen(true)}
        onPublishConfirm={(check, ctas) => askOverflowConfirm(check, ctas)}
      />

      {/* R5 spec_escala (pos 9): mini-diálogo de confirmación EXACTA ante desborde
          para la Foto HD y el publish del enlace — va DESPUÉS de los modales que
          lo invocan para quedar visible por encima (mismo z-index). */}
      {overflowConfirm && (
        <div
          ref={overflowDialogRef}
          tabIndex={-1}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm outline-none"
          role="dialog"
          aria-modal="true"
          aria-label="Confirmar export con desborde"
          onClick={(e) => {
            if (e.target === e.currentTarget) answerOverflowConfirm(false);
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-warning/45 bg-panel p-5 shadow-2xl">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
              <p className="text-xs leading-relaxed text-warning">
                {isTorpedoProduct(product)
                  ? torpedoOverflowBannerText(overflowConfirm.check)
                  : overflowBannerText(overflowConfirm.check)}
              </p>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => answerOverflowConfirm(true)}>
                {overflowConfirm.ctas[0] ?? 'Exportar de todas formas'}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => answerOverflowConfirm(false)}>
                {overflowConfirm.ctas[1] ?? 'Volver a ajustar'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Paywall al TOPE: lo abren la Ficha y el Enlace (402 server-side), y
          debe quedar por encima de ambos modales. */}
      <PaywallModal
        open={paywallOpen}
        price={price}
        priceError={priceError}
        legalVersions={legalVersions}
        onClose={() => setPaywallOpen(false)}
      />
    </div>
  );
}
