'use client';

import { useEffect, useState } from 'react';
import { CircleX, Download, ExternalLink, Mail, RefreshCw, Sparkles } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import {
  formatArs,
  formatDateAR,
  formatPricePerMonth,
  graceDaysLeft,
  isCancelableSubscriptionStatus,
  MERCADOPAGO_PORTAL_URL,
  nextCycleDateMs,
  cycleAnchorDayOfStr,
  SUBSCRIPTION_STATUS_LABEL,
  type ClosureReason,
  type PaymentStatus,
  type SubscriptionStatus,
} from '@/lib/payments/core';
import type { Plan } from '@/lib/permissions';

/* ==========================================================================
 * CENTRO DE SUSCRIPCIÓN — posición 10B (spec_pagos.md §4 + R4/R8/R9/R10)
 * --------------------------------------------------------------------------
 * Vista DENTRO del Panel de Perfil: plan vigente, precio CONGELADO con tag
 * "precio de tu alta" (grandfathering R4 visible), próxima fecha de cobro
 * (ancla R1, tz AR del core), historial con constancia MP (R6: la app guarda
 * receipt_url y lo expone — la factura ARCA la emite a mano el responsable) y
 * acciones de baja: botón principal "Cancelar suscripción" (R9: baja directa,
 * acceso hasta period_end) + link secundario al Portal de MP (actualizar
 * tarjeta o vía alternativa).
 * Banners por estado (§4): gracia con días restantes; cierre programado con
 * fecha exacta. Retorno de Checkout: success activo → 🎉; success sin
 * webhook aún → "Activando…" + re-verificar; failure/pending honestos.
 * Sin countdown de urgencia y sin dark patterns (R5) — solo datos reales.
 * ========================================================================== */

export interface SubscriptionView {
  /** Fila de subscriptions o inexistente; plan SIEMPRE viene de users.plan (gating). */
  status: SubscriptionStatus | 'sin_suscripcion';
  plan: Plan;
  priceFrozen: number | null; // null ⇒ sin ciclo R4 que mostrar
  currency: string;
  cycleAnchorDate: string | null; // 'YYYY-MM-DD' (DATE de Postgres)
  graceExpiresMs: number | null;
  periodEndMs: number | null;
  preapprovalId: string | null; // eco del id MP en el pie (contexto de soporte)
  /** R11.4/R11.6: motivo del cierre cuando status = 'revocada'. */
  closureReason: ClosureReason | null;
}

export interface PaymentRowView {
  id: string;
  amount: number;
  status: PaymentStatus;
  /** R11.2: ARS devueltos acumulados (nunca supera `amount`). */
  refundedAmount: number;
  occurredMs: number;
  receiptUrl: string | null;
}

export type PagoBanner = 'success' | 'failure' | 'pending' | null;

/** Canales públicos de soporte (R12.7 / decisión 7 del Anexo A). */
export interface SupportChannels {
  email: string | null;
  whatsapp: string | null;
}

/**
 * R12.3: cooldown manual de 20 s. Se replica acá (constante de UI) para no
 * importar `lib/payments/sync.ts` — ese módulo es server-only (MP + service
 * role) y no debe entrar al bundle del cliente.
 */
const MANUAL_COOLDOWN_MS = 20_000;

type VerifyState =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | {
      kind: 'found';
      receiptUrl: string | null;
      plan: Plan;
      status: SubscriptionStatus | null;
    }
  | { kind: 'empty' }
  | { kind: 'mp_down' }
  | { kind: 'error'; message: string };

type CancelState =
  | { kind: 'idle' }
  | { kind: 'confirming' }
  | { kind: 'sending' }
  | {
      kind: 'done';
      status: SubscriptionStatus;
      periodEndMs: number | null;
      warning: 'LOCAL_SYNC_PENDING' | null;
    }
  | {
      kind: 'error';
      message: string;
      periodEndMs?: number | null;
    };

interface BadgeStyle {
  className: string;
  label: string;
}

/* Badge por estado (colores del sistema: emerald ok, amber aviso, rose/rojo disputa). */
function badgeFor(view: SubscriptionView): BadgeStyle {
  if (view.status === 'revocada') {
    if (view.closureReason === 'chargeback') {
      return {
        className: 'bg-danger/15 text-danger border-danger/30',
        label: 'CONTRACARGO',
      };
    }
    if (view.closureReason === 'refund') {
      return {
        className: 'bg-warning/15 text-warning border-warning/30',
        label: 'REEMBOLSADO',
      };
    }
    return {
      className: 'bg-foreground/[.04] text-muted border-line',
      label: 'CERRADA',
    };
  }
  /* El estado manda SIEMPRE sobre `plan`: en `programada_cierre` el usuario
   * conserva PRO hasta `period_end` (R9), así que `plan === 'pro'` no debe
   * pintar "Activa" una suscripción que ya no renueva. */
  if (view.status === 'programada_cierre') {
    return { className: 'bg-info/15 text-info border-info/30', label: SUBSCRIPTION_STATUS_LABEL.programada_cierre };
  }
  if (view.status === 'gracia' || view.plan === 'pro_grace') {
    return { className: 'bg-warning/15 text-warning border-warning/30', label: SUBSCRIPTION_STATUS_LABEL.gracia };
  }
  if (view.status === 'activa' || view.plan === 'pro') {
    return { className: 'bg-success/15 text-success border-success/30', label: SUBSCRIPTION_STATUS_LABEL.activa };
  }
  return { className: 'bg-foreground/[.04] text-muted border-line', label: SUBSCRIPTION_STATUS_LABEL.inactiva };
}

/** Badge de una fila del historial (R11.2: el estado del dinero es explícito). */
function paymentBadge(status: PaymentStatus): BadgeStyle {
  switch (status) {
    case 'approved':
      return { className: 'text-success', label: 'aprobado' };
    case 'rejected':
      return { className: 'text-danger', label: 'rechazado' };
    case 'refunded':
      return { className: 'text-warning', label: 'REEMBOLSADO' };
    case 'partially_refunded':
      return { className: 'text-warning', label: 'REEMBOLSO PARCIAL' };
    case 'charged_back':
      return { className: 'text-danger', label: 'CONTRACARGO' };
  }
}

export default function SubscriptionCard({
  sub,
  payments,
  pago,
  nowMs,
  lastSyncedAtMs,
  accountEmail,
  support,
  priceText,
  onUpgrade,
}: {
  sub: SubscriptionView | null;
  payments: PaymentRowView[];
  pago: PagoBanner;
  nowMs: number; // del server (evita hydration shift; PlanWatcher/refresh mantienen vigencia)
  lastSyncedAtMs: number | null;
  accountEmail: string | null;
  support: SupportChannels;
  /** Precio vigente para el CTA de compra (null ⇒ solo “Pasar a PRO”). */
  priceText: string | null;
  /** Abre el Paywall sin salir de Perfil. */
  onUpgrade: () => void;
}) {
  const router = useRouter();
  const planPro = sub?.plan === 'pro';
  const planGrace = sub?.plan === 'pro_grace';
  const badge = sub ? badgeFor(sub) : { className: 'bg-foreground/[.04] text-muted border-line', label: SUBSCRIPTION_STATUS_LABEL.inactiva };
  const anchorDay = sub?.cycleAnchorDate ? cycleAnchorDayOfStr(sub.cycleAnchorDate) : null;
  const nextChargeMs = !planPro && anchorDay ? nextCycleDateMs(anchorDay, nowMs) : null;
  const frozenText =
    sub?.priceFrozen != null ? formatPricePerMonth(sub.priceFrozen, sub.currency) : null;
  /* Plan Free sin ciclo vivo: el CTA de compra va acá, no escondido en el editor.
   * Gracia y revocada conservan sus acciones propias (tarjeta / reactivar). */
  const canUpgrade =
    !planPro &&
    !planGrace &&
    (sub == null || sub.status === 'sin_suscripcion' || sub.status === 'inactiva');
  /* Solo el pago que FINANCIA el ciclo vigente importa para el aviso parcial
   * (un parcial de un ciclo pasado queda en el historial, sin banner). */
  const fundingPayment = payments.find(
    (p) => p.status === 'approved' || p.status === 'partially_refunded',
  );
  const partialRefund = planPro && fundingPayment?.status === 'partially_refunded';

  /* R9: baja directa sólo antes de programar el cierre. La fecha mostrada es
   * la del fin del ciclo ya pagado (o la ventana de gracia si está en dunning). */
  const canCancel =
    sub != null &&
    sub.status !== 'sin_suscripcion' &&
    isCancelableSubscriptionStatus(sub.status);
  const cancelAccessUntilMs =
    sub?.status === 'gracia'
      ? sub.graceExpiresMs
      : sub?.periodEndMs ?? (anchorDay ? nextCycleDateMs(anchorDay, nowMs) : null);

  /* ------------------------------------------------------------------ */
  /* "Verifico de nuevo" REAL (R12.2/R12.3 + §3.5/§4)                    */
  /* ------------------------------------------------------------------ */
  const [verify, setVerify] = useState<VerifyState>({ kind: 'idle' });
  const [cancel, setCancel] = useState<CancelState>({ kind: 'idle' });
  const [failedChecks, setFailedChecks] = useState(0);
  const toast = useToast();
  const [clockMs, setClockMs] = useState(nowMs);
  const [cooldownUntilMs, setCooldownUntilMs] = useState<number | null>(() =>
    lastSyncedAtMs != null ? lastSyncedAtMs + MANUAL_COOLDOWN_MS : null,
  );

  useEffect(() => {
    if (cooldownUntilMs == null) return;
    const tick = () => {
      const current = Date.now();
      setClockMs(current);
      if (current >= cooldownUntilMs) setCooldownUntilMs(null);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [cooldownUntilMs]);

  // El server pudo sincronizar on-read después del montaje: el lease manda.
  useEffect(() => {
    if (lastSyncedAtMs == null) return;
    const until = lastSyncedAtMs + MANUAL_COOLDOWN_MS;
    if (until <= Date.now()) return;
    setCooldownUntilMs((prev) => (prev == null || until > prev ? until : prev));
  }, [lastSyncedAtMs]);

  const cooldownSeconds =
    cooldownUntilMs != null && cooldownUntilMs > clockMs
      ? Math.max(1, Math.ceil((cooldownUntilMs - clockMs) / 1000))
      : 0;

  async function verifyNow() {
    if (verify.kind === 'checking' || cooldownSeconds > 0) return;
    setVerify({ kind: 'checking' });

    try {
      const res = await fetch('/api/billing/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // Sin body: el user_id sale SIEMPRE de la sesión (R12.1/§6).
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        plan?: Plan;
        status?: SubscriptionStatus | null;
        applied?: number;
        repaired?: number;
        receiptUrl?: string | null;
        retryAfterSeconds?: number;
      } | null;

      if (res.status === 429) {
        const seconds = Math.max(1, Number(data?.retryAfterSeconds ?? MANUAL_COOLDOWN_MS / 1000));
        setCooldownUntilMs(Date.now() + seconds * 1000);
        setVerify({ kind: 'idle' });
        toast.info('Esperá unos segundos antes de verificar de nuevo.');
        return;
      }
      if (res.status === 401) {
        const message = 'Tu sesión venció. Recargá la página para verificar de nuevo.';
        setVerify({ kind: 'error', message });
        toast.error(message);
        return;
      }
      if (res.status === 409) {
        const message = 'Tu cuenta no está disponible para verificar el pago.';
        setVerify({ kind: 'error', message });
        toast.error(message);
        return;
      }
      if (res.status === 503) {
        const message = 'Los pagos no están configurados en este entorno.';
        setVerify({ kind: 'error', message });
        toast.error(message);
        return;
      }
      if (!res.ok) {
        setFailedChecks((n) => n + 1);
        setVerify({ kind: 'mp_down' });
        toast.error('Mercado Pago no respondió. Probá de nuevo en unos minutos.');
        return;
      }

      // El servidor ya mutó si encontró el pago: solo refrescamos el render.
      // `found` no promete PRO: un rechazo puede dejar el ciclo en gracia.
      const touched = Number(data?.applied ?? 0) + Number(data?.repaired ?? 0) > 0;
      if (data?.plan === 'pro' || touched) {
        setVerify({
          kind: 'found',
          receiptUrl: data?.receiptUrl ?? null,
          plan: data?.plan ?? 'free',
          status: data?.status ?? null,
        });
        setCooldownUntilMs(Date.now() + MANUAL_COOLDOWN_MS);
        setFailedChecks(0);
        toast.success(
          data?.plan === 'pro'
            ? 'Pago verificado: tu Plan PRO está activo.'
            : 'Verificamos tu suscripción.',
        );
        router.refresh();
        return;
      }

      setFailedChecks((n) => n + 1);
      setVerify({ kind: 'empty' });
      toast.info('Todavía no encontramos un pago nuevo.');
      const retry = Number(data?.retryAfterSeconds ?? MANUAL_COOLDOWN_MS / 1000);
      setCooldownUntilMs(Date.now() + Math.max(1, retry) * 1000);
    } catch {
      setFailedChecks((n) => n + 1);
      setVerify({ kind: 'mp_down' });
      toast.error('No pudimos conectar con Mercado Pago. Probá de nuevo en unos minutos.');
    }
  }

  /* ------------------------------------------------------------------ */
  /* Baja estándar (R9): POST sin body; el server resuelve el preapproval */
  /* desde la sesión y aplica `programada_cierre` + `period_end`.        */
  /* La baja NO reembolsa: el reembolso total vive en Arrepentimiento.   */
  /* ------------------------------------------------------------------ */
  async function cancelSubscription() {
    if (cancel.kind === 'sending') return;
    setCancel({ kind: 'sending' });

    try {
      const res = await fetch('/api/billing/cancel', {
        method: 'POST',
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        status?: SubscriptionStatus;
        periodEndMs?: number | null;
        alreadyCancelled?: boolean;
        warning?: string | null;
      } | null;

      if (res.status === 401) {
        const message = 'Tu sesión venció. Recargá la página para cancelar.';
        setCancel({ kind: 'error', message });
        toast.error(message);
        return;
      }
      if (res.status === 409) {
        const message =
          data?.error === 'SIN_PREAPPROVAL'
            ? 'No encontramos el débito automático asociado. Escribinos o gestioná la baja desde Mercado Pago.'
            : data?.error === 'TITULARIDAD_NO_VALIDADA'
              ? 'No pudimos validar que la suscripción sea tuya. No cancelamos nada; escribinos.'
              : data?.error === 'SIN_SUSCRIPCION'
                ? 'No tenés una suscripción PRO activa para cancelar.'
                : 'La suscripción ya no está en un estado cancelable desde acá.';
        setCancel({
          kind: 'error',
          message,
          periodEndMs: data?.periodEndMs ?? null,
        });
        toast.error(message);
        router.refresh();
        return;
      }
      if (res.status === 502) {
        const message =
          'Mercado Pago no respondió en este momento. Probá de nuevo en unos minutos.';
        setCancel({
          kind: 'error',
          message,
          periodEndMs: data?.periodEndMs ?? null,
        });
        toast.error(message);
        router.refresh();
        return;
      }
      if (res.status === 503) {
        const message = data?.periodEndMs
          ? `Cancelamos la renovación, pero no pudimos guardar el estado local. Tu PRO sigue hasta el ${formatDateAR(
              data.periodEndMs,
            )}; recargá en unos minutos o escribinos.`
          : 'La cancelación no está disponible en este momento. Probá más tarde o usá Mercado Pago.';
        setCancel({
          kind: 'error',
          message,
          periodEndMs: data?.periodEndMs ?? null,
        });
        toast.error(message);
        router.refresh();
        return;
      }
      if (!res.ok || !data?.ok) {
        const message = 'No pudimos cancelar la suscripción. Probá de nuevo.';
        setCancel({ kind: 'error', message });
        toast.error(message);
        return;
      }

      setCancel({
        kind: 'done',
        status: data.status ?? 'programada_cierre',
        periodEndMs:
          typeof data.periodEndMs === 'number' && Number.isFinite(data.periodEndMs)
            ? data.periodEndMs
            : null,
        warning:
          data.warning === 'LOCAL_SYNC_PENDING' ? 'LOCAL_SYNC_PENDING' : null,
      });
      toast.success('Cancelamos la renovación. Tu PRO sigue activo hasta el fin del ciclo pago.');
      router.refresh();
    } catch {
      const message = 'No pudimos conectar. Probá de nuevo.';
      setCancel({ kind: 'error', message });
      toast.error(message);
    }
  }

  const showSupport = !planPro && failedChecks >= 2;

  return (
    <section
      id="suscripcion"
      className="scroll-mt-24 rounded-xl border border-line bg-panel p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-foreground">Plan PRO</h2>
          <p className="mt-1.5 text-base leading-relaxed text-foreground/90">
            Tu ciclo de cobro: débito automático de tarjeta. Podés cancelar cuando quieras desde
            acá.
          </p>
        </div>
        <span className={`shrink-0 rounded-md border px-2.5 py-1 text-sm font-semibold uppercase tracking-wide ${badge.className}`}>
          {badge.label}
        </span>
      </div>

      {canUpgrade && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-accent/30 bg-accent/10 px-3.5 py-3">
          <div>
            <p className="text-base font-semibold text-foreground">Pasá al Plan PRO</p>
            <p className="text-base text-muted-strong">
              Sin marca de agua, fichas en HD y más enlaces para compartir.
            </p>
          </div>
          <Button variant="primary" size="sm" onClick={onUpgrade}>
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            Pasar a PRO{priceText ? ` · ${priceText}` : ''}
          </Button>
        </div>
      )}

      {/* -------------------------------------------------------------- */}
      {/* Retorno del Checkout Pro (§4): banner inline honesto            */}
      {/* -------------------------------------------------------------- */}
      {pago === 'success' && planPro && (
        <p className="mt-3 rounded-lg border border-success/30 bg-success/10 px-3.5 py-3 text-base font-semibold text-success">
          Plan PRO activo. Todas las funciones están disponibles.
        </p>
      )}
      {pago === 'failure' && (
        <p className="mt-3 rounded-lg border border-danger/30 bg-danger/10 px-3.5 py-3 text-base text-danger">
          El pago no se completó. Podés reintentarlo desde el editor cuando quieras.
        </p>
      )}
      {pago === 'pending' && (
        <p className="mt-3 rounded-lg border border-line bg-surface px-3.5 py-3 text-base text-foreground/90">
          El pago quedó <b>en proceso</b>. Si se aprueba, tu plan se activa solo y recibís la
          constancia por email.
        </p>
      )}

      {/* Posición 13 (R11.5/Q2): parcial no baja el plan. */}
      {partialRefund && (
        <p className="mt-3 rounded-lg border border-warning/30 bg-warning/10 px-3.5 py-3 text-base text-warning">
          Registramos un reembolso parcial. Tu plan sigue activo hasta el fin del ciclo.
        </p>
      )}

      {/* -------------------------------------------------------------- */}
      {/* Verificación REAL contra MP (R12.2–R12.5 + §4)                 */}
      {/* Visible SIEMPRE que no haya PRO, con o sin ?pago= (decisión).  */}
      {/* -------------------------------------------------------------- */}
      {(!planPro || verify.kind === 'found') && (
        <div
          aria-live="polite"
          className={cn(
            'mt-3 rounded-lg border px-3.5 py-3',
            verify.kind === 'found' && verify.plan === 'pro'
              ? 'border-success/30 bg-success/10'
              : verify.kind === 'found' ||
                  verify.kind === 'empty' ||
                  verify.kind === 'mp_down'
                ? 'border-warning/30 bg-warning/10'
                : verify.kind === 'error'
                  ? 'border-danger/30 bg-danger/10'
                  : 'border-line bg-surface',
          )}
        >
          <p
            className={cn(
              'text-base',
              verify.kind === 'found' && verify.plan === 'pro'
                ? 'text-success'
                : verify.kind === 'error'
                  ? 'text-danger'
                  : verify.kind === 'found' ||
                      verify.kind === 'empty' ||
                      verify.kind === 'mp_down'
                    ? 'text-warning'
                    : 'text-muted-strong',
            )}
          >
            {verify.kind === 'found'
              ? verify.plan === 'pro'
                ? '¡Listo! Encontramos tu pago y activamos PRO.'
                : `Encontramos tu pago. Tu ciclo quedó en ${
                    verify.status ? SUBSCRIPTION_STATUS_LABEL[verify.status] : 'un estado no activo'
                  }.`
              : verify.kind === 'empty'
                ? 'Todavía no vemos el pago. Puede demorar unos minutos.'
                : verify.kind === 'mp_down'
                  ? 'Mercado Pago no responde en este momento.'
                  : verify.kind === 'error'
                    ? verify.message
                    : pago === 'success'
                      ? 'Estamos verificando tu pago con Mercado Pago…'
                      : '¿Ya pagaste y todavía no ves PRO? Verificá tu pago con Mercado Pago.'}
          </p>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            {!planPro && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void verifyNow()}
                disabled={verify.kind === 'checking' || cooldownSeconds > 0}
                aria-busy={verify.kind === 'checking'}
              >
                <RefreshCw
                  className={cn('h-3 w-3', verify.kind === 'checking' && 'animate-spin')}
                />
                {verify.kind === 'checking'
                  ? 'Consultando Mercado Pago…'
                  : cooldownSeconds > 0
                    ? `Verifico de nuevo en ${cooldownSeconds} s`
                    : 'Verifico de nuevo'}
              </Button>
            )}

            {verify.kind === 'found' && verify.receiptUrl && (
              <a
                href={verify.receiptUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-base text-accent underline"
              >
                <ExternalLink className="h-3 w-3" /> Ver constancia
              </a>
            )}
          </div>

          {showSupport && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {support.email ? (
                <a
                  href={supportMailto(support.email, accountEmail)}
                  className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'w-fit')}
                >
                  <Mail className="h-3 w-3" /> Contactar soporte
                </a>
              ) : null}
              {support.whatsapp ? (
                <a
                  href={supportWhatsapp(support.whatsapp, accountEmail)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'w-fit')}
                >
                  <ExternalLink className="h-3 w-3" /> WhatsApp
                </a>
              ) : null}
              {!support.email && !support.whatsapp && null}
              <span className="text-base text-muted-strong">Respondemos en menos de 24 h.</span>
            </div>
          )}

          {lastSyncedAtMs != null && (
            <p className="mt-1.5 text-base text-muted-strong">
              Última verificación: {formatDateAR(lastSyncedAtMs) ?? '—'}
            </p>
          )}
        </div>
      )}

      {/* -------------------------------------------------------------- */}
      {/* Estado del ciclo (R8 gracia / R9 cierre programado / R4 alto)   */}
      {/* -------------------------------------------------------------- */}
      {statusMessage(sub, payments.length > 0, nowMs)}

      {/* Posición 13: acciones de la revocación (R11.4/R11.6/§4). */}
      {sub?.status === 'revocada' && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {sub.closureReason === 'chargeback' ? (
            <>
              {support.email ? (
                <a
                  href={supportMailto(support.email, accountEmail)}
                  className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'w-fit')}
                >
                  <Mail className="h-3 w-3" /> Contactar soporte
                </a>
              ) : null}
              <PortalButton />
            </>
          ) : (
            <a
              href="/editor?paywall=1"
              className={cn(buttonVariants({ variant: 'primary', size: 'sm' }), 'w-fit')}
            >
              Reactivar PRO
            </a>
          )}
        </div>
      )}

      {frozenText && anchorDay && sub?.status !== 'sin_suscripcion' && (
        <dl className="mt-3 grid grid-cols-2 gap-3 text-base">
          <div className="rounded-lg bg-surface px-3 py-2.5">
            <dt className="text-sm uppercase tracking-[.1em] text-muted">Precio de tu alta</dt>
            <dd className="mt-0.5 font-semibold text-foreground">
              {formatArs(sub?.priceFrozen ?? 0, sub?.currency ?? 'ARS')}
              <span className="text-muted"> / mes</span>
            </dd>
            <dd className="text-base text-muted">congelado: no sube mientras sigas suscripto</dd>
          </div>
          <div className="rounded-lg bg-surface px-3 py-2.5">
            <dt className="text-sm uppercase tracking-[.1em] text-muted">
              {planPro || planGrace ? 'Próximo cobro' : 'Próxima fecha del ciclo'}
            </dt>
            <dd className="mt-0.5 font-semibold text-foreground">
              {nextChargeMs ? formatDateAR(nextChargeMs) : '—'}
            </dd>
            <dd className="text-base text-muted">
              débito el día <b>{anchorDay}</b> de cada mes
            </dd>
          </div>
        </dl>
      )}

      {planPro && sub?.status === 'programada_cierre' && sub.periodEndMs != null && (
        <p className="mt-3 rounded-lg border border-info/30 bg-info/10 px-3.5 py-3 text-base leading-relaxed text-info">
          Tu plan vuelve al Plan Free el <b>{formatDateAR(sub.periodEndMs)}</b>. Sin cobros extra:
          podés reactivarlo cuando quieras desde acá.
        </p>
      )}
      {planGrace && sub?.graceExpiresMs != null && (
        <div className="mt-3 rounded-lg border border-warning/30 bg-warning/10 px-3.5 py-3">
          <p className="text-base leading-relaxed text-warning">
            <b>Te quedan {graceDaysLeft(sub.graceExpiresMs, nowMs)} día(s) de gracia</b> (vence{' '}
            {formatDateAR(sub.graceExpiresMs)}). Actualizá la tarjeta y tu PRO vuelve al instante.
          </p>
          <div className="mt-2">
            <PortalButton label="Actualizar tarjeta en Mercado Pago" />
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------- */}
      {/* Historial (privado por RLS) + constancia MP (R6)               */}
      {/* -------------------------------------------------------------- */}
      <h3 className="mt-5 text-sm font-semibold uppercase tracking-[.14em] text-muted-strong">
        Historial de pagos
      </h3>
      {payments.length === 0 ? (
        <p className="mt-2 text-base leading-relaxed text-muted-strong">
          Todavía no hay cobros registrados. Tras cada débito aparece acá con su constancia en
          PDF y, si Mercado Pago la devuelve, también la constancia del pago. La factura ARCA se
          emite a pedido tuyo.
        </p>
      ) : (
        <div className="mt-2 overflow-x-auto">
          <table className="w-full text-left text-base">
            <thead className="text-muted-strong">
              <tr className="border-b border-line/50">
                <th className="py-1.5 pr-3 font-medium">Fecha</th>
                <th className="py-1.5 pr-3 font-medium">Monto</th>
                <th className="py-1.5 pr-3 font-medium">Estado</th>
                <th className="py-1.5 font-medium">Constancia</th>
              </tr>
            </thead>
            <tbody>
              {payments.map((p) => {
                const badgeRow = paymentBadge(p.status);
                const refunded =
                  p.status === 'refunded' || p.status === 'partially_refunded';
                return (
                  <tr key={p.id} className="border-b border-line/30 text-foreground/90">
                    <td className="py-1.5 pr-3 tabular-nums">{formatDateAR(p.occurredMs)}</td>
                    <td className="py-1.5 pr-3">
                      <div>{formatArs(p.amount) ?? '—'}</div>
                      {refunded && p.refundedAmount > 0 && (
                        <div className="text-base text-warning">
                          devuelto {formatArs(p.refundedAmount) ?? '—'}
                        </div>
                      )}
                    </td>
                    <td className="py-1.5 pr-3">
                      <span className={badgeRow.className}>{badgeRow.label}</span>
                    </td>
                    <td className="py-1.5">
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        {p.status !== 'rejected' && (
                          <a
                            href={`/api/billing/receipt/${p.id}`}
                            className="inline-flex items-center gap-1 text-accent underline"
                          >
                            <Download className="h-3 w-3" /> PDF
                          </a>
                        )}
                        {p.receiptUrl && (
                          <a
                            href={p.receiptUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-muted underline"
                          >
                            <ExternalLink className="h-3 w-3" /> Mercado Pago
                          </a>
                        )}
                        {p.status === 'rejected' && !p.receiptUrl && (
                          <span className="text-muted-soft">—</span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* -------------------------------------------------------------- */}
      {/* Baja de la suscripción (R9): confirmación + resultado           */}
      {/* -------------------------------------------------------------- */}
      {(cancel.kind === 'confirming' || cancel.kind === 'sending') && (
        <div
          className="mt-4 rounded-lg border border-danger/30 bg-danger/10 px-3 py-3"
          role="alertdialog"
          aria-labelledby="cancel-sub-title"
          aria-describedby="cancel-sub-desc"
        >
          <p id="cancel-sub-title" className="text-base font-bold text-danger">
            ¿Estás seguro de que querés cancelar?
          </p>
          <p id="cancel-sub-desc" className="mt-1.5 text-base leading-relaxed text-foreground/90">
            Cancelamos el débito automático y no se generan más cobros. La baja opera al final
            del ciclo ya pago: seguís con PRO hasta{' '}
            {cancelAccessUntilMs ? (
              <b className="text-foreground">{formatDateAR(cancelAccessUntilMs)}</b>
            ) : (
              'el fin del ciclo ya pagado'
            )}{' '}
            y después tu cuenta vuelve al Plan Free sin perder proyectos, diseños ni enlaces.
          </p>
          <p className="mt-2 rounded-lg border border-line bg-surface-soft px-3 py-2.5 text-base leading-relaxed text-muted-strong">
            La baja desde acá no genera reembolsos. El reembolso total solo corresponde al{' '}
            <b className="text-foreground">Botón de Arrepentimiento</b> dentro de los 10 días
            corridos desde el pago.
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void cancelSubscription()}
              disabled={cancel.kind === 'sending'}
              className="border-danger/50 bg-danger/10 text-danger hover:bg-danger/20"
            >
              <CircleX className="h-3.5 w-3.5" />
              Cancelar al final del ciclo
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setCancel({ kind: 'idle' })}
              disabled={cancel.kind === 'sending'}
            >
              Volver
            </Button>
            {cancel.kind === 'sending' && (
              <span className="text-base text-muted-strong">Cancelando el débito…</span>
            )}
          </div>
        </div>
      )}

      {cancel.kind === 'error' && (
        <div
          className="mt-4 rounded-lg border border-danger/30 bg-danger/10 px-3.5 py-3 text-base text-danger"
          role="alert"
        >
          <p>{cancel.message}</p>
          <button
            type="button"
            onClick={() => setCancel({ kind: 'idle' })}
            className="mt-1 font-semibold underline decoration-danger/40 underline-offset-2"
          >
            Volver a intentar
          </button>
        </div>
      )}

      {cancel.kind === 'done' && sub?.status !== 'programada_cierre' && (
        <div
          className="mt-4 rounded-lg border border-success/30 bg-success/10 px-3.5 py-3 text-base text-success"
          role="status"
        >
          {cancel.warning === 'LOCAL_SYNC_PENDING' ? (
            <>
              Cancelamos el débito en Mercado Pago. Estamos actualizando tu estado local: recargá
              en unos segundos para ver el cierre programado.{' '}
              <button
                type="button"
                onClick={() => router.refresh()}
                className="font-semibold underline decoration-success/40 underline-offset-2"
              >
                Actualizar estado
              </button>
            </>
          ) : cancel.periodEndMs ? (
            <>
              Listo: no se generan más cobros. Seguís con PRO hasta el{' '}
              <b>{formatDateAR(cancel.periodEndMs)}</b> y después tu cuenta vuelve al Plan Free.
            </>
          ) : (
            <>Listo: no se generan más cobros sobre esta suscripción.</>
          )}
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {canCancel &&
          cancel.kind !== 'confirming' &&
          cancel.kind !== 'sending' &&
          cancel.kind !== 'done' && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setCancel({ kind: 'confirming' })}
            className="border-danger/30 text-danger hover:border-danger hover:text-danger"
          >
            <CircleX className="h-3 w-3" />
            Cancelar suscripción
          </Button>
        )}
        {planPro && sub?.preapprovalId && (
          <p className="text-base text-muted-strong">Suscripción de Mercado Pago activa.</p>
        )}
      </div>

      {(planPro || canCancel) && (
        <p className="mt-2 text-base leading-relaxed text-muted-strong">
          Si tenés algún problema, también podés gestionarlo desde{' '}
          <a
            href={MERCADOPAGO_PORTAL_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-white/20 underline-offset-2 hover:text-muted-strong"
          >
            Mercado Pago
          </a>
          .
        </p>
      )}
    </section>
  );
}

/** Mensaje del ciclo según el estado (banners §4: gracia/cierre/vacío). */
function statusMessage(sub: SubscriptionView | null, hasPayments: boolean, nowMs: number) {
  if (sub?.status === 'revocada') {
    if (sub.closureReason === 'chargeback') {
      return (
        <p className="mt-3 rounded-lg border border-danger/30 bg-danger/10 px-3.5 py-3 text-base leading-relaxed text-danger">
          Se inició un contracargo sobre tu pago. El acceso PRO está suspendido mientras se
          resuelve. Tus proyectos, diseños y enlaces siguen guardados.
        </p>
      );
    }
    if (sub.closureReason === 'refund') {
      return (
        <p className="mt-3 rounded-lg border border-warning/30 bg-warning/10 px-3.5 py-3 text-base leading-relaxed text-warning">
          Reembolsamos tu último pago. El plan PRO quedó inactivo; tus proyectos y enlaces siguen
          guardados.
        </p>
      );
    }
    return (
      <p className="mt-3 rounded-lg border border-line bg-surface px-3.5 py-3 text-base leading-relaxed text-foreground/90">
        Tu suscripción quedó cerrada. Tus proyectos, diseños y enlaces siguen guardados: podés
        reactivar PRO cuando quieras con un pago nuevo.
      </p>
    );
  }
  if (!sub || sub.status === 'inactiva' || sub.status === 'sin_suscripcion') {
    return (
      <p className="mt-3 rounded-lg border border-line bg-surface px-3.5 py-3 text-base leading-relaxed text-foreground/90">
        {hasPayments
          ? 'No hay suscripción activa: tus proyectos, diseños y enlaces siguen guardados. Podés activar PRO cuando quieras al precio vigente.'
          : 'Sin suscripción activa. Activá PRO desde el editor cuando quieras.'}
      </p>
    );
  }
  if (sub.status === 'gracia' && sub.graceExpiresMs != null && nowMs >= sub.graceExpiresMs) {
    return (
      <p className="mt-3 rounded-lg border border-warning/30 bg-warning/10 px-3.5 py-3 text-base leading-relaxed text-warning">
        La ventana de gracia ya venció: cuando termine la revisión, el plan vuelve al Plan Free
        (proyectos, diseños y enlaces se conservan).
      </p>
    );
  }
  return null;
}

/**
 * Soporte (decisión 7): el mensaje lleva la cuenta y el contexto, NUNCA datos
 * de tarjeta. El `mp_payment_id` no está en la fila que ve el cliente; el
 * email de la cuenta alcanza para que soporte cruce el pago.
 */
function supportMailto(email: string, accountEmail: string | null): string {
  const subject = encodeURIComponent('Ayuda con mi pago — YunqueDeIdeas');
  const body = encodeURIComponent(
    'Hola, necesito ayuda con mi pago.\n\n' +
      `Cuenta: ${accountEmail ?? '—'}\n` +
      'Ya verifiqué dos veces y todavía no veo el plan PRO.\n\n' +
      'Por favor revisen el pago en Mercado Pago.',
  );
  return `mailto:${email}?subject=${subject}&body=${body}`;
}

function supportWhatsapp(raw: string, accountEmail: string | null): string {
  const digits = raw.replace(/\D/g, '');
  const text = encodeURIComponent(
    `Hola, necesito ayuda con mi pago. Cuenta: ${accountEmail ?? '—'}. ` +
      'Ya verifiqué dos veces y todavía no veo el plan PRO.',
  );
  return digits ? `https://wa.me/${digits}?text=${text}` : `https://wa.me/?text=${text}`;
}

/** R9: el Portal es la vía alternativa para cancelar y la principal para la tarjeta. */
function PortalButton({
  label = 'Abrir Portal de Mercado Pago',
}: {
  label?: string;
}) {
  return (
    <a
      href={MERCADOPAGO_PORTAL_URL}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'w-fit')}
    >
      <ExternalLink className="h-3 w-3" /> {label}
    </a>
  );
}
