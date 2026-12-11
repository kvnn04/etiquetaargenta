'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { KeyRound, Loader2, Mail } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { authCallbackUrl, RESTABLECER_PATH } from '@/lib/auth/urls';
import { validateNewPassword } from '@/lib/auth/password';
import { Button } from '@/components/ui/button';
import PasswordField from '@/components/ui/password-field';
import { useToast } from '@/components/ui/toast';

/**
 * Cambio de contraseña dentro del perfil. Si la cuenta tiene identidad email,
 * pedimos la contraseña actual antes de cambiarla; si entró solo con Google,
 * permitimos crear una para también poder entrar con email.
 */
export default function SecurityCard({
  email,
  hasPassword,
}: {
  email: string | null;
  hasPassword: boolean;
}) {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const toast = useToast();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [currentError, setCurrentError] = useState<string | null>(null);
  const [newError, setNewError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function validate(): boolean {
    const errors: string[] = [];
    setCurrentError(null);
    setNewError(null);
    setConfirmError(null);

    if (hasPassword && currentPassword.length === 0) {
      setCurrentError('Ingresá tu contraseña actual.');
      errors.push('current');
    }
    const passwordErrors = validateNewPassword(newPassword, confirmPassword);
    if (passwordErrors.password) {
      setNewError(passwordErrors.password);
      errors.push('new');
    }
    if (passwordErrors.confirm) {
      setConfirmError(passwordErrors.confirm);
      errors.push('confirm');
    }
    if (hasPassword && currentPassword && newPassword && currentPassword === newPassword) {
      setNewError('La nueva contraseña tiene que ser distinta de la actual.');
      errors.push('same');
    }
    if (errors.length > 0) toast.error('Revisá los campos marcados.');
    return errors.length === 0;
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setNotice(null);
    if (!validate()) return;

    if (hasPassword) {
      if (!email) {
        const message = 'No pudimos leer el email de tu cuenta. Recargá la página y probá de nuevo.';
        setNotice(message);
        toast.error(message);
        return;
      }
      setBusy(true);
      try {
        // Verificación de la contraseña actual antes de permitir el cambio.
        const { error: authError } = await supabase.auth.signInWithPassword({
          email,
          password: currentPassword,
        });
        if (authError) {
          setCurrentError('La contraseña actual no es correcta.');
          toast.error('La contraseña actual no es correcta.');
          return;
        }
      } finally {
        setBusy(false);
      }
    }

    setBusy(true);
    try {
      const { error: err } = await supabase.auth.updateUser({
        password: newPassword,
        // Marca para que una cuenta creada con Google pase a pedir la actual
        // en la próxima visita, ahora que ya tiene contraseña.
        data: { has_password: true },
      });
      if (err) {
        const message = updateErrorMessage(err.message);
        setNewError(message);
        toast.error(message);
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast.success('Contraseña actualizada. La próxima vez entrá con la nueva.');
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function sendResetEmail() {
    if (!email) {
      toast.error('No pudimos leer el email de tu cuenta.');
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: authCallbackUrl(RESTABLECER_PATH),
      });
      if (error) {
        toast.error('No pudimos enviar el correo. Reintentá en un momento.');
        return;
      }
      const message =
        'Te enviamos un correo para restablecer la contraseña. Revisá también la carpeta de spam.';
      setNotice(message);
      toast.success(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="rounded-xl border border-line bg-panel p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-[.14em] text-muted-strong">
        <KeyRound className="h-4 w-4" /> Contraseña
      </h3>
      <p className="mt-2 text-base leading-relaxed text-foreground/90">
        {hasPassword
          ? 'Cambiala cuando quieras. Te pedimos la actual para cuidar tu cuenta.'
          : 'Tu cuenta entra con Google. Podés crear una contraseña para también entrar con tu email.'}
      </p>
      {email && (
        <p className="mt-2 inline-flex items-center gap-1.5 text-sm text-muted">
          <Mail className="h-4 w-4" aria-hidden /> {email}
        </p>
      )}

      <form onSubmit={handleSubmit} className="mt-4 space-y-3" noValidate>
        {hasPassword && (
          <PasswordField
            id="profile-current-password"
            label="Contraseña actual"
            autoComplete="current-password"
            placeholder="Tu contraseña actual"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            error={currentError}
            maxLength={72}
          />
        )}
        <PasswordField
          id="profile-new-password"
          label={hasPassword ? 'Nueva contraseña' : 'Crear contraseña'}
          autoComplete="new-password"
          placeholder="Mínimo 8 caracteres"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          error={newError}
          hint="Usá al menos 8 caracteres."
          maxLength={72}
        />
        <PasswordField
          id="profile-confirm-password"
          label="Repetí la nueva contraseña"
          autoComplete="new-password"
          placeholder="Escribila otra vez"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          error={confirmError}
          maxLength={72}
        />

        {notice && (
          <p
            role="status"
            className="rounded-lg border border-success/30 bg-success/10 px-3 py-2 text-sm leading-relaxed text-success"
          >
            {notice}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button type="submit" variant="outline" size="md" disabled={busy}>
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <KeyRound className="h-4 w-4" aria-hidden />
            )}
            {hasPassword ? 'Actualizar contraseña' : 'Crear contraseña'}
          </Button>
          {hasPassword && (
            <button
              type="button"
              onClick={() => void sendResetEmail()}
              disabled={busy}
              className="text-sm text-muted underline decoration-accent/40 underline-offset-2 transition hover:text-accent disabled:opacity-60"
            >
              ¿Olvidaste tu contraseña actual?
            </button>
          )}
        </div>
      </form>
    </section>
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
    return 'Por seguridad, volvé a iniciar sesión y probá de nuevo.';
  }
  return 'No pudimos actualizar la contraseña. Reintentá en un momento.';
}
