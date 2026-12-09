'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Sparkles } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { canonicalSiteOrigin } from '@/lib/http/origin';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

/**
 * Auth Overlay (spec_autenticacion_y_modelo_freemium.md §4):
 * - Google OAuth principal + email/contraseña + '¿Olvidaste tu contraseña?' visible.
 * - Registro de 2 campos (R1 de la spec de usuario): el nombre de taller
 *   NO se pide — lo deriva el trigger `handle_new_user` en la base.
 * - Failures inline, sin estados rotos; al éxito aterrizá en el editor (§7.1).
 */
type Mode = 'signin' | 'signup' | 'recover';

const VALUE_PROP =
  'Diseñá y mostrá mates 3D hiperrealistas a tus clientes en segundos. Probá tu primer diseño gratis.';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Vuelta de OAuth/confirmación: siempre al dominio canónico configurado. */
const authCallbackUrl = (): string =>
  `${canonicalSiteOrigin(window.location.origin)}/auth/callback`;

const CAMPOS_COPY: Record<Mode, { heading: string; submit: string }> = {
  signin: { heading: 'Iniciá sesión', submit: 'Entrar' },
  signup: { heading: 'Creá tu cuenta gratis', submit: 'Crear cuenta' },
  recover: { heading: 'Restablecer contraseña', submit: 'Enviar instrucciones' },
};

export default function AuthOverlay({ banner }: { banner?: string }) {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);

  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);

  function resetMessages() {
    setError(null);
    setNotice(null);
    setPasswordError(null);
  }

  async function handleGoogle() {
    resetMessages();
    setGoogleBusy(true);
    const { error: err } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: authCallbackUrl() },
    });
    setGoogleBusy(false);
    // En OAuth el éxito navega fuera; si volvió, hubo error:
    if (err) setError('No pudimos iniciar sesión con Google. Probá con tu email.');
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    resetMessages();

    if (!EMAIL_RE.test(email)) {
      setError('Ingresá un email válido.');
      return;
    }
    if (mode !== 'recover' && password.length < 8) {
      setPasswordError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signup') {
        const { data, error: err } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: authCallbackUrl() },
        });
        if (err) {
          if (err.message.toLowerCase().includes('already')) {
            setMode('signin');
            setError('Ese email ya tiene una cuenta. Iniciá sesión.');
          } else {
            setError('No pudimos crear la cuenta. Reintentá en un momento.');
          }
          return;
        }
        if (data.session) {
          router.replace('/editor');
          router.refresh();
          return;
        }
        // Supabase pide confirmación de email (config del proyecto):
        // la regla de producto es "fricción cero" (confirm OFF salvo al pagar).
        setNotice('Cuenta creada. Te enviamos un correo para confirmar tu email.');
        return;
      }

      if (mode === 'recover') {
        const { error: err } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: authCallbackUrl(),
        });
        if (err) {
          setError('No pudimos enviar el correo. Reintentá en un momento.');
          return;
        }
        // Mensaje neutro: no revela si la cuenta existe (anti-enumeración §6).
        setNotice('Si la dirección existe, enviamos un correo con los pasos para restablecer.');
        return;
      }

      const { error: err } = await supabase.auth.signInWithPassword({ email, password });
      if (err) {
        if (err.message.toLowerCase().includes('invalid')) {
          setError('Email o contraseña incorrecta.');
        } else if (err.message.toLowerCase().includes('not confirmed')) {
          setError('Falta confirmar este email. Buscá el correo de activación.');
        } else {
          setError('No pudimos entrar. Reintentá en un momento.');
        }
        return;
      }
      router.replace('/editor');
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  const copy = CAMPOS_COPY[mode];

  return (
    <main className="flex min-h-screen">
      {/* Panel de valor (decorativo) */}
      <section className="relative hidden flex-1 lg:block">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 50% 38%, #433f3c 0%, #2b2927 55%, #1c1a19 100%)',
          }}
        />
        <div className="relative z-10 flex h-full flex-col justify-between p-10">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent/30 bg-foreground/[.04] font-bold text-accent">
              M
            </div>
            <span className="text-xs font-bold uppercase tracking-[.2em] text-accent">
              MOCAP 3D
            </span>
          </div>
          <div className="max-w-lg">
            <h1 className="font-display text-4xl leading-[1.1] text-foreground">
              Tu taller, mostrando mates personalizados en minutos.
            </h1>
            <p className="mt-5 max-w-md text-sm leading-relaxed text-muted">{VALUE_PROP}</p>
            <div className="mt-8 h-px w-16 bg-accent/40" />
            <p className="mt-5 text-xs leading-relaxed text-muted-soft">
              Diseñá, compartí una propuesta interactiva y cerrá la venta por WhatsApp.
            </p>
          </div>
          <p className="text-[11px] text-muted-soft">
            Hecho para talleres que venden por WhatsApp.
          </p>
        </div>
      </section>

      {/* Formulario */}
      <section className="flex w-full items-center justify-center bg-background px-6 lg:w-[520px] lg:border-l lg:border-line">
        <div className="w-full max-w-sm py-12">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent/30 bg-foreground/[.04] font-bold text-accent">
              M
            </div>
            <span className="text-xs font-bold uppercase tracking-[.2em] text-accent">MOCAP 3D</span>
          </div>

          {banner && (
            <div
              role="status"
              className="mb-6 rounded-xl border border-accent/30 bg-accent/10 px-3 py-2.5 text-xs leading-relaxed text-accent"
            >
              {banner}
            </div>
          )}

          <div className="mb-6 flex items-start gap-2 rounded-xl border border-accent/25 bg-foreground/[.03] p-3 lg:hidden">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
            <p className="text-xs leading-relaxed text-muted-strong">{VALUE_PROP}</p>
          </div>

          <h2 className="text-2xl font-semibold text-foreground">{copy.heading}</h2>
          <p className="mt-1.5 text-sm text-muted">
            Entrá con Google o tu email. Sin tarjeta.
          </p>

          <div className="mt-5">
            <Button
              variant="primary"
              size="lg"
              className="w-full"
              onClick={handleGoogle}
              disabled={googleBusy || busy}
            >
              {googleBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : (
                <span className="font-bold leading-none" aria-hidden>G</span>
              )}
              Continuar con Google
            </Button>
          </div>

          <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-[.18em] text-muted-soft">
            <span className="h-px flex-1 bg-foreground/[.06]" />
            o con tu email
            <span className="h-px flex-1 bg-foreground/[.06]" />
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            <Input
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder="tu@taller.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              invalid={!!error && !email.includes('@')}
            />
            {mode !== 'recover' && (
              <div>
                <Input
                  type="password"
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  placeholder={mode === 'signup' ? 'Contraseña (mínimo 8)' : 'Contraseña'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  invalid={!!passwordError}
                />
                <div className="mt-1.5 flex items-center justify-between">
                  <button
                    type="button"
                    className="text-xs text-muted transition hover:text-accent"
                    onClick={() => setMode('recover')}
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>
              </div>
            )}

            {error && (
              <p className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
                {error}
              </p>
            )}
            {notice && !error && (
              <p className="rounded-lg border border-accent/30 bg-accent/10 px-3 py-2 text-xs text-accent">
                {notice}
              </p>
            )}

            <Button type="submit" variant="secondary" size="lg" className="w-full" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {copy.submit}
            </Button>
          </form>

          <p className="mt-6 text-center text-sm text-muted">
            {mode === 'signup' ? '¿Ya tenés cuenta?' : '¿Primera vez por acá?'}{' '}
            <button
              type="button"
              className="font-semibold text-accent hover:underline"
              onClick={() => {
                resetMessages();
                setMode(mode === 'signup' ? 'signin' : 'signup');
              }}
            >
              {mode === 'signup' ? 'Iniciá sesión' : 'Registrate gratis'}
            </button>
          </p>

          <p className="mt-8 text-center text-[11px] leading-relaxed text-muted-soft">
            El Plan demo no requiere tarjeta. El Plan PRO se contrata dentro del editor y exige
            aceptar los Términos y la Política de Privacidad vigentes.
          </p>
        </div>
      </section>
    </main>
  );
}
