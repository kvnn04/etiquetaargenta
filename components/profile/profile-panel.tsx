'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  BadgeCheck,
  Camera,
  Check,
  FileText,
  ImageOff,
  Mail,
  MapPin,
  RefreshCw,
  Scale,
  ShieldCheck,
  Trash2,
  AtSign,
  Phone,
  UserMinus,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import AppHeader from '@/components/layout/app-header';
import type { Plan } from '@/lib/permissions';
import LegalFooter from '@/components/legal/legal-footer';
import { LEGAL_LINKS } from '@/lib/legal/links';
import DangerConfirm from '@/components/profile/danger-confirm';
import SecurityCard from '@/components/profile/security-card';
import SubscriptionCard, {
  type PaymentRowView,
  type PagoBanner,
  type SubscriptionView,
  type SupportChannels,
} from '@/components/profile/subscription-card';
import { useToast } from '@/components/ui/toast';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import {
  encodeLogo,
  LOGO_INLINE_MESSAGES,
  type LogoError,
} from '@/lib/encode-logo';
import {
  completionCopy,
  completionPct,
} from '@/lib/profile';
import { digitsOnly, initialsOf, normalizeInstagram, splitE164, toE164, WHATSAPP_PREFIXES } from '@/lib/branding';

/* ==========================================================================
 * PANEL DE PERFIL — spec registro §4 (posición 2).
 * Tarjetas con guardado inline + aviso flotante, indicador 5×20 %
 * calculado en cliente, pipeline de logo client-side y Zona de peligra R8.
 * ========================================================================== */

interface EditableFields {
  brandName: string;
  whatsappE164: string;
  instagramHandle: string;
  location: string;
}

interface LogoProps {
  stored: boolean;
  thumbViewUrl: string | null;
  fullViewUrl: string | null;
}

/** Motivos del API (server) → el mismo mensaje inline del codificador. */
function reasonToMessage(status: number, payload: { error?: string; reason?: string }): string {
  if (status === 503) return 'No pudimos subir el logo: tu logo anterior sigue a salvo.';
  if (status === 500) return 'No pudimos guardar el logo en tu perfil — probá de nuevo.';
  if (status === 401) return 'Tu sesión expiró — refrescá la página e iniciá sesión otra vez.';
  switch (payload.reason) {
    case 'format':
      return LOGO_INLINE_MESSAGES.format;
    case 'decode':
      return LOGO_INLINE_MESSAGES.decode;
    case 'dims':
      return 'No pudimos procesar la imagen. Probá con otro archivo.';
    case 'size':
      return LOGO_INLINE_MESSAGES.size;
    default:
      return 'No pudimos guardar el logo — reintentá en un momento.';
  }
}

export default function ProfilePanel({
  userId,
  displayName,
  emailVerified,
  hasPassword,
  plan,
  billing,
  legal,
  initial,
  logo,
}: {
  userId: string;
  displayName: string;
  emailVerified: boolean;
  /** true ⇒ la cuenta tiene identidad email/contraseña (no solo Google). */
  hasPassword: boolean;
  plan: Plan;
  /** Ciclo de cobro (10B): la CARD renderiza badges/banners; acá solo passthrough. */
  billing: {
    sub: SubscriptionView | null;
    payments: PaymentRowView[];
    pago: PagoBanner;
    nowMs: number;
    /** Lease del sync (R12.3): la card calcula el cooldown de 20 s. */
    lastSyncedAtMs: number | null;
    accountEmail: string | null;
    support: SupportChannels;
  };
  /** Posición 12 (R13.7/R13.13): aceptación versionada y aviso no bloqueante. */
  legal: {
    current: { terms: string; privacy: string };
    accepted: { terms: string | null; privacy: string | null };
    stale: boolean;
    /** Horario de atención electrónica (R13.14), configurable por env. */
    hours: string;
  };
  initial: EditableFields;
  logo: LogoProps;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const toast = useToast();

  const [brandName, setBrandName] = useState(initial.brandName);
  const W = splitE164(initial.whatsappE164);
  const [waPrefix, setWaPrefix] = useState(W.prefix);
  const [waDigits, setWaDigits] = useState(W.local);
  /* Si el número guardado trae un prefijo fuera de la lista, se muestra tal
   * cual en vez de dejar el <select> sin opción (y que caiga en la primera). */
  const prefixOptions = WHATSAPP_PREFIXES.some((p) => p.code === waPrefix)
    ? WHATSAPP_PREFIXES
    : [{ code: waPrefix, label: `Otro (+${waPrefix})` }, ...WHATSAPP_PREFIXES];
  const [instagramRaw, setInstagramRaw] = useState(
    initial.instagramHandle ? `@${initial.instagramHandle}` : '',
  );
  const [location, setLocation] = useState(initial.location);

  const [flash, setFlash] = useState<Record<string, boolean>>({});
  const [fieldError, setFieldError] = useState<Record<string, string | null>>({});
  const [logoBusy, setLogoBusy] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [dangerOpen, setDangerOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const flashTimer = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const instagram = normalizeInstagram(instagramRaw);
  const whatsappE164 = toE164(waPrefix, waDigits);
  const whatsappInvalid = waDigits.length > 0 && !whatsappE164;
  const instagramInvalid = instagramRaw.trim().length > 0 && !instagram;

  const completeness = {
    logoUrl: logo.stored ? 'set' : null,
    whatsappE164: whatsappE164,
    brandName: brandName,
    instagramHandle: instagram,
    location: location,
  };
  const pct = completionPct(completeness);

  function doFlash(key: string) {
    clearTimeout(flashTimer.current.get(key));
    setFlash((prev) => ({ ...prev, [key]: true }));
    flashTimer.current.set(
      key,
      setTimeout(() => setFlash((prev) => ({ ...prev, [key]: false })), 1600),
    );
  }

  async function saveField(
    key: string,
    patch: Record<string, string | null>,
    successMessage = 'Cambios guardados.',
  ) {
    setFieldError((prev) => ({ ...prev, [key]: null }));
    const { error } = await supabase.from('users').update(patch).eq('id', userId);
    if (error) {
      setFieldError((prev) => ({ ...prev, [key]: error.message }));
      toast.error('No pudimos guardar los cambios. Revisá el mensaje y reintentá.');
      return;
    }
    doFlash(key);
    toast.success(successMessage);
    router.refresh();
  }

  async function saveLogo(file?: File | null) {
    if (!file) return;
    setLogoError(null);
    setLogoBusy(true);
    try {
      const encoded = await encodeLogo(file);
      const body = new FormData();
      body.set('main', encoded.main, `logo.${encoded.mime === 'image/webp' ? 'webp' : 'png'}`);
      body.set('thumb', encoded.thumb, `logo_thumb.${encoded.mime === 'image/webp' ? 'webp' : 'png'}`);
      const res = await fetch('/api/profile/logo', { method: 'POST', body });
      const payload = await res.json().catch(() => ({}) as { error?: string; reason?: string });
      if (!res.ok) throw new Error(reasonToMessage(res.status, payload));
      doFlash('logo');
      toast.success('Logo actualizado.');
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : LOGO_INLINE_MESSAGES.decode;
      setLogoError(message);
      toast.error(message);
    } finally {
      setLogoBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  async function removeLogo() {
    setLogoError(null);
    setLogoBusy(true);
    try {
      const res = await fetch('/api/profile/logo', { method: 'DELETE' });
      if (!res.ok) throw new Error('No pudimos quitar el logo — reintentá.');
      doFlash('logo');
      toast.success('Logo eliminado.');
      router.refresh();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No pudimos quitar el logo.';
      setLogoError(message);
      toast.error(message);
    } finally {
      setLogoBusy(false);
    }
  }

  async function deleteAccount() {
    setDeleteBusy(true);
    try {
      const res = await fetch('/api/profile/delete', { method: 'POST' });
      if (!res.ok) throw new Error('No pudimos ejecutar la eliminación — reintentá.');
      toast.success('Cuenta eliminada. Cerramos tu sesión y te llevamos al acceso.');
      // cold path: la sesión ya se mató server-side
      setTimeout(() => router.replace('/auth?cuenta=eliminada'), 700);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setFieldError((prev) => ({ ...prev, delete: message }));
      toast.error(message);
      setDeleteBusy(false);
      setDangerOpen(true);
    }
  }

  const initialsPreview = initialsOf(brandName.trim() || displayName);

  return (
    <>
      <AppHeader
        baseName={brandName.trim() || displayName || 'Mi taller'}
        logoThumbUrl={logo.thumbViewUrl}
        plan={plan}
      />
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-8 pb-28 lg:pb-12">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[.18em] text-accent/80">
          Tu cuenta
        </p>
        <h1 className="mt-1 font-display text-3xl font-semibold tracking-tight text-foreground">
          Perfil del taller
        </h1>
        <p className="mt-2 max-w-xl text-base leading-relaxed text-muted-strong">
          Estos datos alimentan tus fichas, el visor y los enlaces que compartís.
        </p>
      </header>

      {/* ---------------------------------------------------------------- */}
      {/* Indicador 5 × 20 % con copy dinámico (§4)                         */}
      {/* ---------------------------------------------------------------- */}
      <section className="rounded-xl border border-line bg-panel p-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-[.14em] text-muted-strong">
            Perfil configurado
          </h2>
          <span className="text-lg font-semibold text-accent">{pct} %</span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-foreground/[.04]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-accent-strong to-accent-soft transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="mt-2 text-base leading-relaxed text-foreground/90">{completionCopy(completeness)}</p>
      </section>

      {/* ---------------------------------------------------------------- */}
      {/* Posición 12: aviso legal NO bloqueante (R13.13)                  */}
      {/* ---------------------------------------------------------------- */}
      {legal.stale && (
        <section
          role="status"
          className="rounded-xl border border-accent/35 bg-accent/10 px-4 py-4 text-base leading-relaxed text-accent"
        >
          <p className="flex items-center gap-2 text-base font-semibold">
            <FileText className="h-4 w-4" aria-hidden /> Actualizamos los documentos legales
          </p>
          <p className="mt-1 text-foreground/90">
            Podés leer las versiones vigentes acá. Te vamos a pedir que las aceptes en tu próximo
            pago; no bloquea tu acceso actual.
          </p>
          <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
            <a
              href={LEGAL_LINKS.terms}
              className="font-semibold underline decoration-accent/40 underline-offset-2 hover:text-foreground"
            >
              Leer Términos
            </a>
            <a
              href={LEGAL_LINKS.privacy}
              className="font-semibold underline decoration-accent/40 underline-offset-2 hover:text-foreground"
            >
              Leer Privacidad
            </a>
          </p>
        </section>
      )}

      {/* ---------------------------------------------------------------- */}
      {/* CENTRO DE SUSCRIPCIÓN (10B — spec_pagos §4)                       */}
      {/* ---------------------------------------------------------------- */}
      <SubscriptionCard
        sub={billing.sub}
        payments={billing.payments}
        pago={billing.pago}
        nowMs={billing.nowMs}
        lastSyncedAtMs={billing.lastSyncedAtMs}
        accountEmail={billing.accountEmail}
        support={billing.support}
      />

      {/* ---------------------------------------------------------------- */}
      {/* Logo (R4): re-encodado en cliente; preview del editable exact     */}
      {/* ---------------------------------------------------------------- */}
      <section className="rounded-xl border border-line bg-panel p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[.14em] text-muted-strong">
              <Camera className="h-4 w-4" /> Logo del taller
            </h3>
            <p className="mt-2 text-base leading-relaxed text-foreground/90">
              PNG, JPG o SVG hasta 2 MB. En el editor lo ves siempre; en fichas y enlaces se muestra
              con el Plan PRO.
            </p>
          </div>
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              void saveLogo(e.dataTransfer.files?.[0]);
            }}
            className={`flex h-24 w-24 shrink-0 flex-col items-center justify-center overflow-hidden rounded-xl border-2 border-dashed transition ${
              dragOver ? 'border-accent/60 bg-accent/10' : 'border-line bg-surface'
            }`}
          >
            {logoBusy ? (
              <RefreshCw className="h-5 w-5 animate-spin text-accent" />
            ) : logo.thumbViewUrl ? (
              <img
                src={logo.thumbViewUrl}
                alt="Logo actual"
                className="h-24 w-24 object-cover"
              />
            ) : (
              <div className="flex flex-col items-center gap-1 px-2 text-center">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-accent/30 bg-foreground/[.04] text-sm font-bold text-accent">
                  {initialsPreview}
                </div>
                <span className="text-sm leading-tight text-muted-strong">
                  Se mostrarán tus iniciales
                </span>
              </div>
            )}
          </div>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/svg+xml"
          className="hidden"
          onChange={(e) => void saveLogo(e.target.files?.[0])}
        />
        <div className="mt-3 flex items-center gap-2">
          <Button
            variant="outline"
            size="md"
            disabled={logoBusy}
            onClick={() => fileInputRef.current?.click()}
          >
            {logo.stored ? 'Reemplazar' : 'Subir'}
          </Button>
          {logo.stored && (
            <Button variant="ghost" size="md" disabled={logoBusy} onClick={() => void removeLogo()}>
              <ImageOff className="h-4 w-4" /> Quitar
            </Button>
          )}
          {flash.logo && (
            <span className="inline-flex items-center gap-1.5 text-base text-success">
              <Check className="h-4 w-4" /> Actualizado
            </span>
          )}
        </div>
        {logoError && <FieldFooter error={logoError} />}
      </section>

      {/* Nombre comercial (R3: prefilled con el derivado) ------------------ */}
      <section className="rounded-xl border border-line bg-panel p-4">
        <h3 className="text-sm font-semibold uppercase tracking-[.14em] text-muted-strong">
          Nombre comercial
        </h3>
        <p className="mt-2 text-base text-foreground/90">
          Se imprime en fichas y enlaces. Si lo dejás vacío, usamos el nombre de tu cuenta.
        </p>
        <div className="mt-3 flex items-center gap-2">
          <Input
            value={brandName}
            onChange={(e) => setBrandName(e.target.value)}
            placeholder="Firma de tu taller"
            maxLength={60}
          />
          <Button
            variant="outline"
            size="md"
            disabled={brandName.trim() === initial.brandName}
            onClick={() =>
              void saveField(
                'brandName',
                { brand_name: brandName.trim() || null },
                'Nombre comercial actualizado.',
              )
            }
          >
            Guardar
          </Button>
        </div>
        <FieldFooter flash={flash.brandName} error={fieldError.brandName} />
      </section>

      {/* WhatsApp (E.164, prefijo +54 default) ----------------------------- */}
      <section className="rounded-xl border border-line bg-panel p-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[.14em] text-muted-strong">
          <Phone className="h-4 w-4" /> WhatsApp
        </h3>
        <p className="mt-2 text-base text-foreground/90">
          Tus clientes te contactan desde la ficha con este número.
        </p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <select
            value={waPrefix}
            onChange={(e) => setWaPrefix(e.target.value)}
            className="h-11 rounded-lg border border-line bg-surface px-3 text-base text-foreground outline-none focus:border-accent/60 sm:w-52"
          >
            {prefixOptions.map(({ code, label }) => (
              <option key={code} value={code}>
                {label}
              </option>
            ))}
          </select>
          <Input
            value={waDigits}
            onChange={(e) => setWaDigits(digitsOnly(e.target.value))}
            placeholder="11 2345 6789"
            inputMode="numeric"
            maxLength={13}
            invalid={whatsappInvalid}
            className="sm:flex-1"
          />
          <Button
            variant="outline"
            size="md"
            disabled={!whatsappE164 || whatsappE164 === initial.whatsappE164}
            onClick={() =>
              whatsappE164 &&
              void saveField(
                'whatsapp',
                { whatsapp_e164: whatsappE164 },
                'WhatsApp actualizado.',
              )
            }
          >
            Guardar
          </Button>
        </div>
        {whatsappInvalid && (
          <p className="mt-2 rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-base text-warning">
            Revisá el prefijo y la cantidad de dígitos. No guardamos un número inválido.
          </p>
        )}
        <FieldFooter flash={flash.whatsapp} error={fieldError.whatsapp} />
      </section>

      {/* Instagram (normaliza a minúsculas sin @) -------------------------- */}
      <section className="rounded-xl border border-line bg-panel p-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[.14em] text-muted-strong">
          <AtSign className="h-4 w-4" /> Instagram
        </h3>
        <p className="mt-2 text-base text-foreground/90">
          Aparece en la ficha cuando lo completás.
        </p>
        <div className="mt-3 flex items-center gap-2">
          <Input
            value={instagramRaw}
            onChange={(e) => setInstagramRaw(e.target.value)}
            onBlur={(e) => setInstagramRaw((v) => (v.trim() ? `@${normalizeInstagram(v) ?? v.replace(/^@+/, '')}` : ''))}
            placeholder="@taller.delvalle"
            maxLength={31}
            invalid={instagramInvalid}
          />
          <Button
            variant="outline"
            size="md"
            disabled={instagramInvalid || instagram === initial.instagramHandle}
            onClick={() =>
              void saveField(
                'instagram',
                { instagram_handle: instagram },
                'Instagram actualizado.',
              )
            }
          >
            Guardar
          </Button>
        </div>
        {instagramInvalid && (
          <p className="mt-2 rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-base text-warning">
            Usá letras, números, puntos y guion bajo.
          </p>
        )}
        <FieldFooter flash={flash.instagram} error={fieldError.instagram} />
      </section>

      {/* Ubicación (R2: SOLO perfil interno) -------------------------------- */}
      <section className="rounded-xl border border-line bg-panel p-4">
        <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[.14em] text-muted-strong">
          <MapPin className="h-4 w-4" /> Ubicación
        </h3>
        <p className="mt-2 text-base text-foreground/90">
          Solo visible para vos. No se muestra en fichas ni enlaces.
        </p>
        <div className="mt-3 flex items-center gap-2">
          <Input
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Ciudad, provincia"
            maxLength={80}
          />
          <Button
            variant="outline"
            size="md"
            disabled={location.trim() === initial.location}
            onClick={() =>
              void saveField('location', { location: location.trim() || null }, 'Ubicación actualizada.')
            }
          >
            Guardar
          </Button>
        </div>
        <FieldFooter flash={flash.location} error={fieldError.location} />
      </section>

      {/* Email verificado (R7): derivado de auth, info de pago en 8–10 ----- */}
      <section className="flex items-center gap-2.5 rounded-xl border border-line bg-panel px-4 py-3.5 text-base text-foreground/90">
        <Mail className="h-5 w-5 text-muted" />
        {emailVerified ? (
          <span className="inline-flex items-center gap-1.5 text-success">
            <BadgeCheck className="h-5 w-5" /> Email verificado.
          </span>
        ) : (
          <span>Sin verificar. Te lo pediremos al contratar PRO.</span>
        )}
      </section>

      {/* Seguridad: cambio de contraseña con verificación de la actual. */}
      <SecurityCard email={billing.accountEmail} hasPassword={hasPassword} />

      {/* ---------------------------------------------------------------- */}
      {/* Posición 12: derechos del consumidor (R13.2/R13.10)              */}
      {/* ---------------------------------------------------------------- */}
      <section
        aria-labelledby="derechos-consumidor"
        className="rounded-xl border border-accent/25 bg-panel p-4"
      >
        <h3
          id="derechos-consumidor"
          className="flex items-center gap-2 text-base font-bold uppercase tracking-wider text-accent"
        >
          <Scale className="h-4 w-4" aria-hidden /> Tus derechos
        </h3>
        <p className="mt-2 text-base leading-relaxed text-foreground/90">
          Sin login, sin justificar el motivo y sin llamadas obligatorias. Atención electrónica:{' '}
          {legal.hours}.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <a
            href={LEGAL_LINKS.withdrawal}
            className="rounded-lg border border-line bg-surface-soft px-3 py-2.5 transition hover:border-accent/50 hover:bg-accent/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span className="flex items-center gap-1.5 text-base font-semibold text-foreground">
              <RefreshCw className="h-4 w-4 text-accent" aria-hidden /> Arrepentimiento
            </span>
            <span className="mt-1 block text-base leading-relaxed text-foreground/90">
              10 días corridos, reembolso del ciclo completo.
            </span>
          </a>
          <a
            href={LEGAL_LINKS.cancellation}
            className="rounded-lg border border-line bg-surface-soft px-3 py-2.5 transition hover:border-accent/50 hover:bg-accent/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span className="flex items-center gap-1.5 text-base font-semibold text-foreground">
              <UserMinus className="h-4 w-4 text-accent" aria-hidden /> Baja de servicio
            </span>
            <span className="mt-1 block text-base leading-relaxed text-foreground/90">
              Cancela el débito; el acceso sigue hasta el fin del ciclo pago.
            </span>
          </a>
          <a
            href={LEGAL_LINKS.privacyRights}
            className="rounded-lg border border-line bg-surface-soft px-3 py-2.5 transition hover:border-accent/50 hover:bg-accent/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            <span className="flex items-center gap-1.5 text-base font-semibold text-foreground">
              <ShieldCheck className="h-4 w-4 text-accent" aria-hidden /> Datos personales
            </span>
            <span className="mt-1 block text-base leading-relaxed text-foreground/90">
              Acceso, rectificación, supresión u oposición en 5 días hábiles.
            </span>
          </a>
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-base leading-relaxed text-foreground/90">
          <a
            href={LEGAL_LINKS.terms}
            className="underline decoration-accent/40 underline-offset-2 hover:text-accent"
          >
            Términos y Condiciones
          </a>
          <a
            href={LEGAL_LINKS.privacy}
            className="underline decoration-accent/40 underline-offset-2 hover:text-accent"
          >
            Política de Privacidad
          </a>
          <button
            type="button"
            onClick={() => setDangerOpen(true)}
            className="underline decoration-accent/40 underline-offset-2 hover:text-danger"
          >
            Eliminar mi cuenta
          </button>
        </p>
        <p className="mt-2 text-base leading-relaxed text-muted-strong">
          También podés reclamar ante la{' '}
          <a
            href={LEGAL_LINKS.consumerDefense}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-accent/40 underline-offset-2 hover:text-accent"
          >
            Defensa del Consumidor
          </a>{' '}
          o la{' '}
          <a
            href={LEGAL_LINKS.aaip}
            target="_blank"
            rel="noopener noreferrer"
            className="underline decoration-accent/40 underline-offset-2 hover:text-accent"
          >
            AAIP
          </a>
          .
        </p>
      </section>

      {/* ---------------------------------------------------------------- */}
      {/* Zona de peligro (R8)                                              */}
      {/* ---------------------------------------------------------------- */}
      <section className="rounded-xl border border-danger/20 bg-panel p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="leading-tight">
            <h3 className="text-sm font-semibold uppercase tracking-[.14em] text-danger">
              Zona de peligro
            </h3>
            <p className="mt-2 text-base leading-relaxed text-foreground/90">
              Eliminar la cuenta borra tus proyectos y diseños. Podés pedir la restauración por
              soporte durante los próximos 30 días.
            </p>
          </div>
          <Button
            variant="ghost"
            size="md"
            onClick={() => setDangerOpen(true)}
            className="shrink-0 text-danger hover:bg-danger/10"
          >
            <Trash2 className="h-4 w-4" /> Eliminar cuenta
          </Button>
        </div>
        {fieldError.delete && (
          <p className="mt-2 rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-base text-warning">
            {fieldError.delete}
          </p>
        )}
      </section>

      <DangerConfirm
        open={dangerOpen}
        busy={deleteBusy}
        onCancel={() => !deleteBusy && setDangerOpen(false)}
        onConfirm={() => void deleteAccount()}
      />

      {/* Posición 12 (R13.2): footer legal con los dos botones. */}
      <LegalFooter variant="compact" className="mt-2 rounded-xl border border-line" />
      </div>
    </>
  );
}

function FieldFooter({ flash, error }: { flash?: boolean; error?: string | null }) {
  if (error)
    return (
      <p
        role="alert"
        className="mt-2 inline-flex items-start gap-2 rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-base text-warning"
      >
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden /> {error}
      </p>
    );
  if (flash)
    return (
      <p
        role="status"
        className="mt-2 inline-flex items-center gap-2 rounded-md border border-success/30 bg-success/10 px-3 py-2 text-base text-success"
      >
        <Check className="h-5 w-5" aria-hidden /> Guardado
      </p>
    );
  return null;
}
