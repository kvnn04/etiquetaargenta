'use client';

import { useId, type ReactNode } from 'react';
import { Check, PenLine, Sparkles } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useDialogFocus } from '@/lib/ui/use-dialog-focus';

/* ============================================================================
 * MODALES DE CERCANÍA DEL VISOR PÚBLICO
 * ----------------------------------------------------------------------------
 * Tres hitos del recorrido del cliente: bienvenida, comentario enviado y
 * aprobación registrada. Solo UI: no alteran decisiones, observaciones,
 * estados ni emails. Misma estética que el resto de la plataforma: fondo
 * atenuado con blur, panel oscuro glass, borde sutil y tipografía display.
 * ========================================================================== */

type Tone = 'gold' | 'amber' | 'emerald';

const TONES: Record<
  Tone,
  { panel: string; badge: string; halo: string; cta: string }
> = {
  gold: {
    panel: 'border-accent/25',
    badge: 'border-accent/30 bg-accent/10 text-accent shadow-[0_0_38px_-10px_rgba(201,122,74,0.7)]',
    halo: 'bg-accent/[.14]',
    cta: 'bg-accent text-[#FFF9F5] shadow-sm shadow-accent/25 hover:bg-accent-strong hover:shadow-md focus-visible:ring-accent/60',
  },
  amber: {
    panel: 'border-warning/25',
    badge: 'border-warning/30 bg-warning/10 text-warning shadow-[0_0_38px_-10px_rgba(251,191,36,0.55)]',
    halo: 'bg-warning/[.12]',
    cta: 'bg-accent text-[#FFF9F5] shadow-sm shadow-accent/25 hover:bg-accent-strong hover:shadow-md focus-visible:ring-accent/60',
  },
  emerald: {
    panel: 'border-success/30',
    badge: 'border-success/35 bg-success/10 text-success shadow-[0_0_38px_-10px_rgba(52,211,153,0.6)]',
    halo: 'bg-success/[.13]',
    cta: 'bg-success text-[#07231A] shadow-sm shadow-success/25 hover:bg-success/90 hover:shadow-md focus-visible:ring-success/60',
  },
};

function StepDialog({
  open,
  onClose,
  tone,
  icon,
  title,
  subtitle,
  ctaLabel,
}: {
  open: boolean;
  onClose: () => void;
  tone: Tone;
  icon: ReactNode;
  title: string;
  subtitle: string;
  ctaLabel: string;
}) {
  const titleId = useId();
  const subtitleId = useId();
  const dialogRef = useDialogFocus<HTMLDivElement>(open, onClose);

  if (!open) return null;
  const styles = TONES[tone];

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={subtitleId}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm outline-none"
    >
      <div
        className={cn(
          'relative w-full max-w-sm overflow-hidden rounded-2xl border bg-panel-soft/90 p-6 text-center shadow-2xl shadow-black/60 backdrop-blur-xl',
          styles.panel,
        )}
      >
        {/* Halo cálido superior: profundidad sin competir con el contenido. */}
        <div
          aria-hidden
          className={cn(
            'pointer-events-none absolute inset-x-0 -top-20 h-40 bg-gradient-to-b to-transparent blur-2xl',
            styles.halo,
          )}
        />

        <div className="relative">
          <div
            className={cn(
              'mx-auto flex size-14 items-center justify-center rounded-2xl border',
              styles.badge,
            )}
          >
            {icon}
          </div>

          <h2
            id={titleId}
            className="mt-5 font-display text-2xl leading-tight text-foreground"
          >
            {title}
          </h2>
          <p id={subtitleId} className="mt-2 text-sm leading-relaxed text-muted-strong">
            {subtitle}
          </p>

          <button
            type="button"
            onClick={onClose}
            className={cn(
              'mt-6 inline-flex h-11 w-full items-center justify-center rounded-lg px-5 text-base font-semibold transition-[background-color,box-shadow,transform] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-[.98]',
              styles.cta,
            )}
          >
            {ctaLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Bienvenida: se muestra al abrir la propuesta vigente todavía sin decidir. */
export function WelcomeModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <StepDialog
      open={open}
      onClose={onClose}
      tone="gold"
      icon={
        <span className="relative inline-flex">
          <Sparkles className="size-6" strokeWidth={2.2} aria-hidden />
          <span
            aria-hidden
            className="absolute -right-2 -top-1.5 size-1.5 rounded-full bg-accent-soft/80"
          />
        </span>
      }
      title="¡Hola! Preparamos esta vista 3D especialmente para vos"
      subtitle="Divertite navegando en el diseño para ver cada detalle antes de aprobarlo"
      ctaLabel="Ver mi diseño"
    />
  );
}

/** Comentario guardado con éxito: confirma la recepción antes de volver al 3D. */
export function CommentSentModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <StepDialog
      open={open}
      onClose={onClose}
      tone="amber"
      icon={<PenLine className="size-6" strokeWidth={2.2} aria-hidden />}
      title="¡Listo! Ya recibimos tu comentario"
      subtitle="Nos encanta cuidar cada detalle con vos. Lo tenemos en cuenta para dejar tu diseño impecable."
      ctaLabel="Continuar"
    />
  );
}

/** Aprobación registrada con éxito: confirmación central y protagonista. */
export function ApprovedModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <StepDialog
      open={open}
      onClose={onClose}
      tone="emerald"
      icon={
        <span className="relative inline-flex">
          <Check className="size-6" strokeWidth={2.8} aria-hidden />
          <Sparkles
            aria-hidden
            className="absolute -right-2.5 -top-2 size-3 text-success/70"
          />
          <Sparkles
            aria-hidden
            className="absolute -bottom-1.5 -left-2 size-2 text-accent/70"
          />
        </span>
      }
      title="¡Diseño aprobado! Gracias por elegirnos"
      subtitle="Ya guardamos tu elección para empezar a darle forma a tu pieza única."
      ctaLabel="Entendido"
    />
  );
}
