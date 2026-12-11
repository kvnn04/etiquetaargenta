/* ============================================================================
 * COMPLETITUD DEL PERFIL — spec registro §4.
 * ----------------------------------------------------------------------------
 * El indicador "Perfil configurado al X %" se calcula en CLIENTE para el
 * snapshot de UI; ninguna regla de negocio depende de él (§5 Estado Frontend).
 * Los copys priorizan WhatsApp primero ("recibir aprobaciones directas").
 * ============================================================================ */

export type CompletenessField = 'logo' | 'whatsapp' | 'brandName';

export interface ProfileCompletenessInput {
  logoUrl: string | null | undefined;
  whatsappE164: string | null | undefined;
  brandName: string | null | undefined;
}

export const COMPLETENESS_TOTAL = 100;

/** Fila vacía ⇒ campo sin completar (se evalúa tras trim). */
function filled(value: string | null | undefined): boolean {
  return !!value && value.trim().length > 0;
}

/**
 * Porcentaje entero sobre los 3 campos editables del perfil.
 * qa §7.2: cada campo completo suma; 3/3 ⇒ 100 %.
 */
export function completionPct(profile: ProfileCompletenessInput): number {
  const done: Array<[CompletenessField, boolean]> = [
    ['logo', filled(profile.logoUrl)],
    ['whatsapp', filled(profile.whatsappE164)],
    ['brandName', filled(profile.brandName)],
  ];
  const completed = done.filter(([, ok]) => ok).length;
  return Math.round((completed / done.length) * COMPLETENESS_TOTAL);
}

const SUGGESTIONS: Record<CompletenessField, string> = {
  whatsapp: 'Agregá tu WhatsApp para recibir aprobaciones directas.',
  logo: 'Subí tu logo para que tu marca aparezca en las fichas.',
  brandName: 'Definí el nombre comercial que se imprime en tus fichas.',
};

/**
 * Copy dinámico del panel (spec §4): menciona SIEMPRE el porcentaje y agrega
 * la sugerencia del campo faltante priorizado — WhatsApp primero (spec:
 * "recibir aprobaciones directas"), luego logo y nombre comercial.
 */
export function completionCopy(profile: ProfileCompletenessInput): string {
  const pct = completionPct(profile);
  if (pct >= COMPLETENESS_TOTAL) {
    return 'Perfil al 100 % — tu marca se imprime completa en las fichas y enlaces.';
  }

  const suggestions: CompletenessField[] = ['whatsapp', 'logo', 'brandName'];
  const next = suggestions.find((field) => {
    switch (field) {
      case 'logo':
        return !filled(profile.logoUrl);
      case 'whatsapp':
        return !filled(profile.whatsappE164);
      case 'brandName':
        return !filled(profile.brandName);
    }
  });

  return `Perfil al ${pct} % — así se imprimirá en tus fichas. ${next ? SUGGESTIONS[next] : ''}`;
}
