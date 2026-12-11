'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  X,
  ShieldCheck,
  Link2,
  FileDown,
  BadgeCheck,
  Loader2,
  MailCheck,
  Send,
  AlertTriangle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { formatArs } from '@/lib/payments/core';
import { LEGAL_LINKS } from '@/lib/legal/links';
import { useDialogFocus } from '@/lib/ui/use-dialog-focus';

/**
 * Modal Paywall (spec_autenticacion_y_modelo_freemium §4 + spec_pagos §4):
 * precio dinámico leído del backend, beneficios concretos y CTA único hacia
 * Mercado Pago. El checkout usa un PLAN de suscripción (spec_pagos_plan_mp.md):
 *   · CTA → POST /api/billing/checkout (gates server-side: sesión, email,
 *     precio, suscripción viva) → redirección al `init_point` del plan.
 *   · MP pide la cuenta de Mercado Pago del pagador en su checkout: no hace
 *     falta que coincida con el email de la cuenta del taller.
 *   · 409 EMAIL_NOT_VERIFIED ⇒ PASO INTERMEDIO inline (spec_pagos §4:
 *     "Confirmá tu email para continuar", token 24 h) con reenvío y
 *     re-verificación sin perder el flujo.
 *   · 409 SUSCRIPCION_VIVA ⇒ cerrar + router.refresh() (el webhook puede
 *     haber llegado tarde: "Activando…" honesto, no se duplican cargas).
 * Sin countdown ni urgencia artificial (R5 de dark patterns cerradas).
 */
export interface PriceInfo {
  amount: number;
  currency: string;
  updatedAt: string;
}

const BENEFITS = [
  { icon: ShieldCheck, text: 'Sin marca de agua en tus renders' },
  { icon: Link2, text: 'Aumento de límites de enlaces y enlaces activos' },
  { icon: FileDown, text: 'Fichas en HD (PNG / PDF)' },
  { icon: BadgeCheck, text: 'Tu logo en la cabecera de la ficha' },
];

type CheckoutPhase = 'idle' | 'starting' | 'redirecting' | 'email' | 'already_active' | 'error';

const ERROR_BY_CODE: Record<string, string> = {
  PRECIO_NO_DISPONIBLE:
    'El precio del plan no está disponible en este momento — reintentá en un rato.',
  PAGOS_NO_CONFIGURADOS:
    'Los pagos no están disponibles en este momento. Reintentá en unos minutos.',
  MP_UNAVAILABLE: 'Mercado Pago no respondió — reintentá en unos minutos.',
  PLAN_INCONSISTENTE:
    'No pudimos validar el plan de pago de tu cuenta. Para no duplicar la suscripción, no iniciamos un cobro nuevo. Reintentá en unos minutos; si sigue, escribinos.',
  EVIDENCIA_NO_DISPONIBLE:
    'No pudimos registrar tu aceptación legal, así que no iniciamos el cobro. Reintentá en un rato.',
  LEGAL_NOT_ACCEPTED: 'Marcá la aceptación de los Términos y la Política de Privacidad para pagar.',
  LEGAL_VERSION_CHANGED:
    'Actualizamos los documentos legales. Cerrá este paso, revisá las versiones vigentes y volvé a aceptar.',
};

export default function PaywallModal({
  open,
  price,
  priceError,
  legalVersions,
  onClose,
}: {
  open: boolean;
  price: PriceInfo | null;
  priceError: boolean;
  /** Posición 12: versiones SERVER-SIDE (nunca se leen envs en el cliente). */
  legalVersions: { terms: string; privacy: string };
  onClose: () => void;
}) {
  const [phase, setPhase] = useState<CheckoutPhase>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resendState, setResendState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle');
  /* R13.12: checkbox SIEMPRE vacío y nunca premarcado. */
  const [legalAccepted, setLegalAccepted] = useState(false);
  const router = useRouter();
  const toast = useToast();
  const dialogRef = useDialogFocus<HTMLDivElement>(open, onClose);

  /* Reabrir limpio: cada intento de pago arranca desde idle y sin aceptación. */
  useEffect(() => {
    if (!open) {
      setPhase('idle');
      setErrorMsg(null);
      setResendState('idle');
      setLegalAccepted(false);
    }
  }, [open]);

  const startCheckout = useCallback(async () => {
    if (!legalAccepted) {
      const message = ERROR_BY_CODE.LEGAL_NOT_ACCEPTED;
      setErrorMsg(message);
      setPhase('error');
      toast.error(message);
      return;
    }
    setPhase('starting');
    setErrorMsg(null);
    try {
      const res = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          legalAccepted: true,
          termsVersion: legalVersions.terms,
          privacyVersion: legalVersions.privacy,
        }),
      });
      const body = (await res.json().catch(() => null)) as
        | { initPoint?: string; error?: string }
        | null;

      if (res.ok) {
        if (body?.initPoint) {
          // Checkout Pro: salida del app — MP hospeda el alta de tarjeta.
          setPhase('redirecting');
          window.location.assign(body.initPoint);
          return;
        }
      }
      if (res.status === 409) {
        if (body?.error === 'EMAIL_NOT_VERIFIED') {
          setPhase('email'); // paso intermedio inline (§4)
          toast.info('Confirmá tu email para continuar con el pago.');
          return;
        }
        if (body?.error === 'SUSCRIPCION_VIVA') {
          setPhase('already_active'); // webhook tarde o página vieja
          toast.info('Ya tenés una suscripción en curso. Actualizá el estado para verla.');
          return;
        }
        if (body?.error === 'LEGAL_VERSION_CHANGED') {
          /* R13.13: la versión cambió ⇒ hay que volver a aceptar la nueva,
             nunca reutilizar el tilde de la versión anterior. */
          const message = ERROR_BY_CODE.LEGAL_VERSION_CHANGED;
          setLegalAccepted(false);
          setErrorMsg(message);
          setPhase('error');
          toast.error(message);
          router.refresh(); // trae las versiones vigentes del server
          return;
        }
        if (body?.error === 'LEGAL_NOT_ACCEPTED') {
          const message = ERROR_BY_CODE.LEGAL_NOT_ACCEPTED;
          setLegalAccepted(false);
          setErrorMsg(message);
          setPhase('error');
          toast.error(message);
          return;
        }
      }
      const message =
        (body?.error && ERROR_BY_CODE[body.error]) ?? 'No pudimos iniciar el pago — reintentá.';
      setErrorMsg(message);
      setPhase('error');
      toast.error(message);
    } catch {
      const message = 'No pudimos contactar la caja — revisá tu conexión y reintentá.';
      setErrorMsg(message);
      setPhase('error');
      toast.error(message);
    }
  }, [legalAccepted, legalVersions, router, toast]);

  const resendVerification = useCallback(async () => {
    setResendState('sending');
    const supabase = createSupabaseBrowserClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user?.email) {
      const message = 'No encontramos el email de tu sesión — volvé a entrar y reintentá.';
      setResendState('failed');
      setErrorMsg(message);
      toast.error(message);
      return;
    }
    // Token de 24 h (spec usuario R7). Con confirm OFF en Supabase el envío
    // real solo ocurre si la dirección quedó sin confirmar (QA: seed NULL).
    const { error } = await supabase.auth.resend({ type: 'signup', email: user.email });
    setResendState(error ? 'failed' : 'sent');
    if (error) {
      toast.error('No pudimos reenviar el email. Esperá un momento y reintentá.');
    } else {
      toast.success('Te reenviamos el email de confirmación.');
    }
  }, [toast]);

  if (!open) return null;
  const priceText = price ? formatArs(price.amount, price.currency) : null;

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
      aria-labelledby="paywall-title"
    >
      <div className="thin-scroll relative w-full max-w-md rounded-2xl border border-accent/30 bg-panel p-6 shadow-2xl shadow-black/50">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="absolute right-3 top-3 rounded-lg p-1.5 text-muted-soft transition hover:bg-foreground/[.04] hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>

        <p className="text-[11px] font-semibold uppercase tracking-[.22em] text-accent">
          Plan PRO
        </p>
        <h2 id="paywall-title" className="mt-1.5 font-display text-3xl leading-tight text-foreground">
          Llevá las ventas de tu taller al siguiente nivel
        </h2>

        <ul className="mt-4 space-y-2.5">
          {BENEFITS.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-center gap-2.5 text-sm text-muted-strong">
              <Icon className="h-4 w-4 shrink-0 text-accent" />
              {text}
            </li>
          ))}
        </ul>

        <div className="mt-5 rounded-xl border border-accent/25 bg-surface p-4 text-center">
          {priceError ? (
            <p className="text-xs leading-relaxed text-warning">
              No pudimos cargar el precio. Cerrá y volvé a intentar en unos minutos.
            </p>
          ) : priceText ? (
            <>
              <div className="text-3xl font-semibold text-foreground">{priceText}</div>
              <div className="mt-1 text-xs text-muted">por mes · ARS</div>
            </>
          ) : (
            <div className="flex items-center justify-center gap-2 text-xs text-muted-soft">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Buscando precio…
            </div>
          )}
        </div>

        {phase === 'email' ? (
          <div className="mt-4 rounded-xl border border-accent/25 bg-surface p-4">
            <div className="flex items-start gap-3">
              <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-accent" />
              <div>
                <p className="text-sm font-semibold text-foreground">Confirmá tu email para continuar</p>
                <p className="mt-1 text-xs text-muted">
                  Te enviamos un enlace de confirmación al email de tu taller, válido por 24 horas.
                  Confirmalo y volvé acá: el flujo sigue donde quedó.
                </p>
              </div>
            </div>
            <Button
              variant="primary"
              size="lg"
              className="mt-4 w-full"
              onClick={resendVerification}
              disabled={resendState === 'sending' || resendState === 'sent'}
            >
              {resendState === 'sending' && <Loader2 className="h-4 w-4 animate-spin" />}
              {resendState === 'sent' ? 'Email enviado ✓' : <><Send className="h-4 w-4" /> Reenviar email de verificación</>}
            </Button>
            {resendState === 'failed' && (
              <p className="mt-2 text-center text-[11px] text-danger">
                No se pudo reenviar — esperá un par de minutos y tocá de nuevo.
              </p>
            )}
            <Button variant="outline" className="mt-2 w-full" onClick={startCheckout}>
              Ya lo confirmé — verificar de nuevo
            </Button>
          </div>
        ) : phase === 'already_active' ? (
          <div className="mt-4 rounded-xl border border-success/25 bg-success/20 p-4">
            <p className="text-sm font-semibold text-foreground">Ya tenés una suscripción en curso</p>
            <p className="mt-1 text-xs text-muted">
              Si recién la activaste, esta vista puede estar desactualizada — refrescá el
              estado sin recargar todo.
            </p>
            <Button
              variant="primary"
              className="mt-3 w-full"
              onClick={() => {
                toast.info('Actualizando el estado de tu suscripción…');
                onClose();
                router.refresh();
              }}
            >
              Actualizar estado
            </Button>
          </div>
        ) : (
          <>
            {/* R13.7/R13.12: aceptación EXPLÍCITA, sin premarcar. La evidencia
                versionada se guarda server-side antes de crear el cobro. */}
            <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-surface-soft px-3.5 py-3 text-xs leading-relaxed text-muted-strong">
              <input
                type="checkbox"
                checked={legalAccepted}
                onChange={(event) => {
                  setLegalAccepted(event.target.checked);
                  if (errorMsg && (phase === 'error' || phase === 'idle')) {
                    setErrorMsg(null);
                    setPhase('idle');
                  }
                }}
                aria-describedby="paywall-legal-detail"
                className="mt-0.5 h-4 w-4 shrink-0 accent-primary"
              />
              <span>
                Leí y acepto los{' '}
                <Link
                  href={LEGAL_LINKS.terms}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-accent underline underline-offset-2 hover:text-accent"
                >
                  Términos y Condiciones
                </Link>{' '}
                y la{' '}
                <Link
                  href={LEGAL_LINKS.privacy}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-accent underline underline-offset-2 hover:text-accent"
                >
                  Política de Privacidad
                </Link>{' '}
                del Plan PRO.
              </span>
            </label>
            <p id="paywall-legal-detail" className="mt-2.5 text-center text-[11px] leading-relaxed text-muted-soft">
              Suscripción mensual de renovación automática hasta que pidas la baja. Precio final en
              ARS con impuestos incluidos. Podés arrepentirte dentro de los 10 días corridos y dar de
              baja desde el{' '}
              <Link
                href={LEGAL_LINKS.cancellation}
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-2 hover:text-accent"
              >
                Botón de Baja
              </Link>
              , sin login.
            </p>

            <Button
              variant="primary"
              size="lg"
              className="mt-3 w-full"
              disabled={!priceText || !legalAccepted || phase === 'starting' || phase === 'redirecting'}
              onClick={startCheckout}
            >
              {phase === 'starting' && (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Abriendo Mercado Pago…
                </>
              )}
              {phase === 'redirecting' && (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Conectando con Mercado Pago…
                </>
              )}
              {(phase === 'idle' || phase === 'error') && <>Pagar con Mercado Pago</>}
            </Button>
            {phase === 'error' && (
              <p
                role="alert"
                className="mt-2 flex items-center justify-center gap-1.5 text-center text-[11px] text-danger"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> {errorMsg}
              </p>
            )}
            <p className="mt-3 text-center text-[11px] leading-relaxed text-muted-soft">
              Cobro automático por tarjeta. Cancelable cuando quieras desde el Portal de Mercado
              Pago o desde el Botón de Baja de Servicio.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
