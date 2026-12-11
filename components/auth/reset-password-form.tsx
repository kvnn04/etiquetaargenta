'use client';

import { useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Loader2, ShieldCheck } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { validateNewPassword } from '@/lib/auth/password';
import { BRAND_NAME } from '@/lib/brand';
import { Button } from '@/components/ui/button';
import PasswordField from '@/components/ui/password-field';
import { useToast } from '@/components/ui/toast';

/**
 * Pantalla a la que llega el link de recuperación después del callback PKCE.
 * El link es de un solo uso: sin sesión mostramos un aviso claro para pedir
 * otro, en lugar de un error técnico.
 */
export default function ResetPasswordForm({
  hasSession,
  email,
}: {
  hasSession: boolean;
  email: string | null;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const toast = useToast();

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setPasswordError(null);
    setConfirmError(null);

    const validation = validateNewPassword(password, confirmPassword);
    if (validation.password || validation.confirm) {
      setPasswordError(validation.password ?? null);
      setConfirmError(validation.confirm ?? null);
      toast.error('Revisá los campos marcados.');
      return;
    }

    setBusy(true);
    try {
      const { error: err } = await supabase.auth.updateUser({ password });
      if (err) {
        const message = updateErrorMessage(err.message);
        setError(message);
        toast.error(message);
        return;
      }
      toast.success('Contraseña actualizada. Ya podés usar la nueva.');
      router.replace('/editor');
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-accent/30 bg-foreground/[.04] font-bold text-accent">
            Y
          </div>
          <span className="text-xs font-bold uppercase tracking-[.2em] text-accent">
            {BRAND_NAME}
          </span>
        </div>

        <div className="rounded-2xl border border-line bg-panel p-6 shadow-2xl shadow-black/30">
          {hasSession ? (
            <>
              <div className="flex items-center gap-2 text-accent">
                <ShieldCheck className="h-5 w-5" aria-hidden />
                <p className="text-xs font-bold uppercase tracking-[.16em]">Cuenta segura</p>
              </div>
              <h1 className="mt-3 font-display text-2xl font-semibold text-foreground">
                Definí tu nueva contraseña
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Elegí una contraseña nueva para{' '}
                <span className="text-foreground">{email ?? 'tu cuenta'}</span>. La vas a usar la
                próxima vez que entres con email.
              </p>

              <form onSubmit={handleSubmit} className="mt-5 space-y-3" noValidate>
                <PasswordField
                  id="reset-password"
                  label="Nueva contraseña"
                  autoComplete="new-password"
                  placeholder="Mínimo 8 caracteres"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  error={passwordError}
                  hint="Usá al menos 8 caracteres."
                  maxLength={72}
                />
                <PasswordField
                  id="reset-password-confirm"
                  label="Repetí la nueva contraseña"
                  autoComplete="new-password"
                  placeholder="Escribila otra vez"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  error={confirmError}
                  maxLength={72}
                />

                {error && (
                  <p
                    role="alert"
                    className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs leading-relaxed text-danger"
                  >
                    {error}
                  </p>
                )}

                <Button
                  type="submit"
                  variant="secondary"
                  size="lg"
                  className="w-full"
                  disabled={busy}
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  Guardar contraseña
                </Button>
              </form>
            </>
          ) : (
            <>
              <h1 className="font-display text-2xl font-semibold text-foreground">
                El link venció o no es válido
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-muted">
                Los links de recuperación se usan una sola vez y tienen vencimiento. Pedí uno nuevo
                desde la pantalla de acceso.
              </p>
              <Link
                href="/auth"
                className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-lg bg-accent px-4 text-base font-bold text-[#FFF9F5] transition hover:bg-accent-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
              >
                Pedir otro link
              </Link>
            </>
          )}
        </div>

        <p className="mt-6 text-center text-xs leading-relaxed text-muted-soft">
          Si algo no funciona, escribinos desde el email de tu cuenta.
        </p>
      </div>
    </main>
  );
}

function updateErrorMessage(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('different')) {
    return 'La nueva contraseña tiene que ser distinta de la anterior.';
  }
  if (lower.includes('weak') || lower.includes('least')) {
    return 'La contraseña es demasiado débil. Usá al menos 8 caracteres.';
  }
  if (lower.includes('reauth') || lower.includes('reauthentication') || lower.includes('session')) {
    return 'Por seguridad, pedí un link nuevo y volvé a intentar.';
  }
  return 'No pudimos actualizar la contraseña. Reintentá en un momento.';
}
