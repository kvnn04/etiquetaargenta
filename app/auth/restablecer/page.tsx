import type { Metadata } from 'next';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { BRAND_NAME } from '@/lib/brand';
import ResetPasswordForm from '@/components/auth/reset-password-form';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: `Nueva contraseña · ${BRAND_NAME}`,
  robots: { index: false, follow: false },
};

/**
 * Destino del link de recuperación después del callback PKCE. No redirige a
 * /editor: necesita la sesión temporal de recuperación para llamar a
 * `updateUser({ password })`.
 */
export default async function ResetPasswordPage() {
  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  return <ResetPasswordForm hasSession={Boolean(user)} email={user?.email ?? null} />;
}
