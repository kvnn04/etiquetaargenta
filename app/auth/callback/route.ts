import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { RESTABLECER_PATH } from '@/lib/auth/paths';

/**
 * Callback OAuth / verificación de email / recuperación (PKCE):
 * intercambia ?code= por sesión y cae al editor, salvo que `next` pida la
 * pantalla de nueva contraseña. `next` solo acepta el destino conocido.
 * Con error ⇒ vuelve al overlay con aviso genérico (sin detalles técnicos).
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const next = searchParams.get('next');
  const safeNext = next === RESTABLECER_PATH ? next : '/editor';

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      return NextResponse.redirect(`${origin}${safeNext}`);
    }
  }

  const errorCode = safeNext === RESTABLECER_PATH ? 'recuperacion' : 'oauth';
  return NextResponse.redirect(`${origin}/auth?error=${errorCode}`);
}
