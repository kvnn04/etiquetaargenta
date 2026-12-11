'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Sparkles } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { authCallbackUrl, RESTABLECER_PATH } from '@/lib/auth/urls';
import { MIN_PASSWORD_LENGTH, validateNewPassword } from '@/lib/auth/password';
import { BRAND_NAME } from '@/lib/brand';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import PasswordField from '@/components/ui/password-field';
import { useToast } from '@/components/ui/toast';

/**
 * Auth Overlay (spec_autenticacion_y_modelo_freemium.md §4):
 * - Google OAuth desactivado por ahora con un interruptor (código intacto);
 *   email/contraseña + '¿Olvidaste tu contraseña?' siempre visible.
 * - Registro con email, contraseña y repetición; el nombre de taller NO se pide
 *   — lo deriva el trigger `handle_new_user` en la base.
 * - Failures inline y aviso flotante en cada acción; al éxito aterriza en el editor.
 * - Si Supabase pide confirmación de email, se avisa que llegará el correo.
 */
type Mode = 'signin' | 'signup' | 'recover';

const VALUE_PROP =
  'Diseñá y mostrá mates 3D hiperrealistas a tus clientes en segundos. Probá tu primer diseño gratis.';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Interruptor temporal del acceso con Google.
 * En `false` se oculta el botón, pero el flujo OAuth y su callback quedan
 * intactos: alcanza con volver a `true` para reactivarlo.
 */
const GOOGLE_AUTH_ENABLED = false;

const CAMPOS_COPY: Record<Mode, { heading: string; submit: string; helper: string }> = {
  signin: {
    heading: 'Iniciá sesión',
    submit: 'Entrar',
    helper: GOOGLE_AUTH_ENABLED
      ? 'Entrá con Google o tu email. Sin tarjeta.'
      : 'Entrá con tu email. Sin tarjeta.',
  },
  signup: {
    heading: 'Creá tu cuenta gratis',
    submit: 'Crear cuenta',
    helper: 'Solo necesitás un email y una contraseña. Sin tarjeta.',
  },
  recover: {
    heading: 'Restablecer contraseña',
    submit: 'Enviar instrucciones',
    helper: 'Te enviamos un link para elegir una contraseña nueva.',
  },
};

interface FieldErrors {
  email?: string;
  password?: string;
  confirm?: string;
}

export default function AuthOverlay({ banner }: { banner?: string }) {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const toast = useToast();

  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  useEffect(() => {
    if (banner) toast.info(banner);
  }, [banner, toast]);

  function resetMessages() {
    setError(null);
    setNotice(null);
    setFieldErrors({});
  }

  function changeMode(next: Mode) {
    resetMessages();
    setMode(next);
    setPassword('');
    setConfirmPassword('');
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
    if (err) {
      const message = 'No pudimos iniciar sesión con Google. Probá con tu email.';
      setError(message);
      toast.error(message);
    }
  }

  function validate(): boolean {
    const nextErrors: FieldErrors = {};
    if (!EMAIL_RE.test(email.trim())) {
      nextErrors.email = 'Ingresá un email válido.';
    }
    if (mode === 'signin' && password.length === 0) {
      // En acceso solo exigimos que escriba algo: una cuenta vieja podría
      // tener una contraseña más corta que la regla actual de registro.
      nextErrors.password = 'Ingresá tu contraseña.';
    }
    if (mode === 'signup') {
      const passwordErrors = validateNewPassword(password, confirmPassword);
      if (passwordErrors.password) nextErrors.password = passwordErrors.password;
      if (passwordErrors.confirm) nextErrors.confirm = passwordErrors.confirm;
    }
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      toast.error('Revisá los campos marcados.');
      return false;
    }
    return true;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    resetMessages();
    if (!validate()) return;

    const cleanEmail = email.trim();
    setBusy(true);
    try {
      if (mode === 'signup') {
        const { data, error: err } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: { emailRedirectTo: authCallbackUrl() },
        });
        if (err) {
          const message = authErrorMessage(err.message, 'No pudimos crear la cuenta. Reintentá en un momento.');
          if (err.message.toLowerCase().includes('already')) {
            setMode('signin');
            setError('Ese email ya tiene una cuenta. Iniciá sesión.');
            toast.info('Ese email ya tiene una cuenta. Probá iniciando sesión.');
          } else {
            setError(message);
            toast.error(message);
          }
          return;
        }
        if (data.session) {
          toast.success(`Cuenta creada. ¡Bienvenido a ${BRAND_NAME}!`);
          router.replace('/editor');
          router.refresh();
          return;
        }
        // Fallback si el proyecto tiene la confirmación de email activada.
        const message =
          'Cuenta creada. Te enviamos un correo para confirmar tu email; revisá también spam.';
        setNotice(message);
        toast.info(message);
        return;
      }

      if (mode === 'recover') {
        const { error: err } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: authCallbackUrl(RESTABLECER_PATH),
        });
        if (err) {
          const message = authErrorMessage(
            err.message,
            'No pudimos enviar el correo. Reintentá en un momento.',
          );
          setError(message);
          toast.error(message);
          return;
        }
        // Mensaje neutro: no revela si la cuenta existe (anti-enumeración §6).
        const message =
          'Si la dirección existe, enviamos un correo con los pasos para restablecer.';
        setNotice(message);
        toast.success(message);
        return;
      }

      const { error: err } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });
      if (err) {
        const message = authErrorMessage(err.message, 'No pudimos entrar. Reintentá en un momento.');
        setError(message);
        toast.error(message);
        return;
      }
      toast.success('Sesión iniciada. ¡Bienvenido de nuevo!');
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
              Y
            </div>
            <span className="text-xs font-bold tracking-[.2em] text-accent">
              {BRAND_NAME}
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
              Y
            </div>
            <span className="text-xs font-bold tracking-[.2em] text-accent">
              {BRAND_NAME}
            </span>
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
          <p className="mt-1.5 text-sm text-muted">{copy.helper}</p>

          {GOOGLE_AUTH_ENABLED && mode !== 'recover' && (
            <>
              <div className="mt-5">
                <Button
                  variant="primary"
                  size="lg"
                  className="w-full"
                  onClick={handleGoogle}
                  disabled={googleBusy || busy}
                >
                  {googleBusy ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <span className="font-bold leading-none" aria-hidden>
                      G
                    </span>
                  )}
                  Continuar con Google
                </Button>
              </div>

              <div className="my-5 flex items-center gap-3 text-[11px] uppercase tracking-[.18em] text-muted-soft">
                <span className="h-px flex-1 bg-foreground/[.06]" />
                o con tu email
                <span className="h-px flex-1 bg-foreground/[.06]" />
              </div>
            </>
          )}

          <form onSubmit={handleSubmit} className="mt-5 space-y-3" noValidate>
            <div>
              <label
                htmlFor="auth-email"
                className="mb-1.5 block text-sm font-medium text-muted-strong"
              >
                Email
              </label>
              <Input
                id="auth-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="tu@taller.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                invalid={Boolean(fieldErrors.email)}
                aria-invalid={Boolean(fieldErrors.email) || undefined}
                aria-describedby={fieldErrors.email ? 'auth-email-error' : undefined}
              />
              {fieldErrors.email && (
                <p id="auth-email-error" role="alert" className="mt-1.5 text-sm text-danger">
                  {fieldErrors.email}
                </p>
              )}
            </div>

            {mode !== 'recover' && (
              <div>
                <PasswordField
                  id="auth-password"
                  label="Contraseña"
                  autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                  placeholder={
                    mode === 'signup' ? `Mínimo ${MIN_PASSWORD_LENGTH} caracteres` : 'Tu contraseña'
                  }
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  error={fieldErrors.password}
                  hint={
                    mode === 'signup'
                      ? `Usá al menos ${MIN_PASSWORD_LENGTH} caracteres.`
                      : undefined
                  }
                  maxLength={72}
                />
                {mode === 'signin' && (
                  <div className="mt-1.5 flex justify-end">
                    <button
                      type="button"
                      className="text-xs text-muted transition hover:text-accent"
                      onClick={() => changeMode('recover')}
                    >
                      ¿Olvidaste tu contraseña?
                    </button>
                  </div>
                )}
              </div>
            )}

            {mode === 'signup' && (
              <PasswordField
                id="auth-password-confirm"
                label="Repetí la contraseña"
                autoComplete="new-password"
                placeholder="Escribila otra vez"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                error={fieldErrors.confirm}
                maxLength={72}
              />
            )}

            {error && (
              <p
                role="alert"
                className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger"
              >
                {error}
              </p>
            )}
            {notice && !error && (
              <p
                role="status"
                className="rounded-lg border border-accent/30 bg-accent/10 px-3 py-2 text-xs text-accent"
              >
                {notice}
              </p>
            )}

            <Button type="submit" variant="secondary" size="lg" className="w-full" disabled={busy}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {copy.submit}
            </Button>
          </form>

          {mode === 'recover' ? (
            <p className="mt-6 text-center text-sm text-muted">
              ¿Ya la recordás?{' '}
              <button
                type="button"
                className="font-semibold text-accent hover:underline"
                onClick={() => changeMode('signin')}
              >
                Volver a iniciar sesión
              </button>
            </p>
          ) : (
            <p className="mt-6 text-center text-sm text-muted">
              {mode === 'signup' ? '¿Ya tenés cuenta?' : '¿Primera vez por acá?'}{' '}
              <button
                type="button"
                className="font-semibold text-accent hover:underline"
                onClick={() => changeMode(mode === 'signup' ? 'signin' : 'signup')}
              >
                {mode === 'signup' ? 'Iniciá sesión' : 'Registrate gratis'}
              </button>
            </p>
          )}

          <p className="mt-8 text-center text-[11px] leading-relaxed text-muted-soft">
            El Plan demo no requiere tarjeta. El Plan PRO se contrata dentro del editor y exige
            aceptar los Términos y la Política de Privacidad vigentes.
          </p>
        </div>
      </section>
    </main>
  );
}

function authErrorMessage(message: string, fallback: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('rate limit') || lower.includes('too many')) {
    return 'Demasiados intentos. Esperá unos minutos y probá de nuevo.';
  }
  if (lower.includes('not confirmed')) {
    return 'Falta confirmar este email. Buscá el correo de activación y revisá spam.';
  }
  if (lower.includes('invalid login') || lower.includes('invalid credentials')) {
    return 'Email o contraseña incorrecta.';
  }
  if (lower.includes('password') && (lower.includes('weak') || lower.includes('least'))) {
    return `La contraseña es demasiado débil. Usá al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  }
  return fallback;
}
