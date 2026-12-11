/**
 * URLs de retorno de Supabase Auth. Solo se usan desde componentes cliente
 * (leen `window.location.origin`).
 */

import { canonicalSiteOrigin } from '@/lib/http/origin';

export { RESTABLECER_PATH } from '@/lib/auth/paths';

/** Callback PKCE; `next` permite volver a la pantalla de nueva contraseña. */
export function authCallbackUrl(next?: string): string {
  const base = `${canonicalSiteOrigin(window.location.origin)}/auth/callback`;
  return next ? `${base}?next=${encodeURIComponent(next)}` : base;
}
