/* ============================================================================
 * ESTADOS DEL LINK + CIERRE COMERCIAL — posición 10A
 * (spec_ficha_comercial_interactiva_shareable_link.md §3-R5/R6/R8 + §4)
 * ----------------------------------------------------------------------------
 * R5: vigencia 48 horas (2 días corridos) desde `createdAt` (expiresAt
 * calculada). Estados del EDITOR: `vigente` / `por vencer` (≤6 horas: badge
 * ámbar + sugerir regenerar) / `vencido` / `aprobado` (badge con la última
 * opción). Al abrir un link vencido: página amable — jamás redirect a otra
 * versión.
 * R6: la aprobación registra `POST /links/{linkId}/decision` ANTES de abrir
 * WhatsApp (la ruta legacy `/approvals` queda como alias, pos 14); badge
 * "APROBADO Opción B" en el editor.
 * R8: mensaje pre-armado EXACTO de la spec §4 con URL-encoding + aviso de las
 * 48 h. El SHARE del taller usa `wa.me/?text=` SIN destinatario (selector de
 * contactos): el E.164 del Perfil es el número del taller para la APROBACIÓN
 * del cliente, no el destinatario del enlace (usarlo acá mandaba el link al
 * propio taller).
 * Módulo PURO: el route pasa el request origin para la URL canónica.
 * ============================================================================ */

import { PUBLIC_LINK_PATH, canonicalizeLinkId } from '@/lib/links/identity';

/** Vigencia EXACTA de la regla PRO: 48 horas (2 días corridos). */
export const LINK_TTL_HOURS = 48;
export const LINK_TTL_DAYS = LINK_TTL_HOURS / 24;
export const LINK_TTL_MS = LINK_TTL_HOURS * 3_600_000;

/** Umbral del badge ámbar: últimas 6 horas de vigencia. */
export const LINK_WARN_HOURS = 6;
export const LINK_WARN_MS = LINK_WARN_HOURS * 3_600_000;

/**
 * Estado del EDITOR para una versión (R5 + R14.10 — prioridad):
 * rechazado > aprobado > vencido > por_vencer > vigente.
 */
export type LinkEditionState = 'vigente' | 'por_vencer' | 'vencido' | 'aprobado' | 'rechazado';

/** daysLeft = techo a días (badge negativo censurado a 0). */
export function linkDaysLeft(expiresAtMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil((expiresAtMs - nowMs) / 86_400_000));
}

/** hoursLeft = techo a horas (vencido ⇒ 0). */
export function linkHoursLeft(expiresAtMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil((expiresAtMs - nowMs) / 3_600_000));
}

/** Etiqueta corta de tiempo restante: horas hasta 48 h y días después. */
export function linkTimeLeftLabel(expiresAtMs: number, nowMs: number): string {
  if (nowMs >= expiresAtMs) return 'vencido';
  const hours = linkHoursLeft(expiresAtMs, nowMs);
  if (hours <= LINK_TTL_HOURS) return `${hours} h`;
  return `${Math.ceil(hours / 24)} d`;
}

/**
 * Estado visible de UNA versión del editor (R5/R14.10, prioridad exacta):
 * rechazado > aprobado > vencido > por_vencer > vigente. La vigencia igual se
 * muestra en la fila (fecha de vencimiento), pero el BADGE de la decisión gana.
 * `rejected` es opcional para no romper a los consumidores de la posición 10A.
 */
export function linkEditionState(input: {
  expiresAtMs: number;
  approved: boolean;
  rejected?: boolean;
}, nowMs: number): LinkEditionState {
  if (input.rejected) return 'rechazado';
  if (input.approved) return 'aprobado';
  if (nowMs >= input.expiresAtMs) return 'vencido';
  if (input.expiresAtMs - nowMs <= LINK_WARN_MS) return 'por_vencer';
  return 'vigente';
}

/** Etiqueta del badge en el panel de versiones (R5 + R6 + R14.10). */
export function editionBadgeText(state: LinkEditionState, lastVariant: string | null): string {
  switch (state) {
    case 'rechazado':
      return 'RECHAZADO';
    case 'aprobado':
      return lastVariant ? `APROBADO Opción ${lastVariant}` : 'APROBADO';
    case 'por_vencer':
      return 'POR VENCER';
    case 'vencido':
      return 'VENCIDO';
    default:
      return 'VIGENTE';
  }
}

/* -------------------------------------------------------------------------- */
/* URL canónica + WhatsApp (R2 + R8)                                          */
/* -------------------------------------------------------------------------- */

/**
 * URL canónica de la versión: `{origin}{PUBLIC_LINK_PATH}/{linkId}` (R2).
 * El server la resuelve con el origin canónico (`NEXT_PUBLIC_SITE_URL` si está
 * configurado; si no, el origin del request: dev :3000 / prod dominio).
 */
export function canonicalLinkUrl(linkId: string, origin: string): string {
  const id = canonicalizeLinkId(linkId) ?? '';
  return `${origin.replace(/\/+$/, '')}${PUBLIC_LINK_PATH}/${id}`;
}

/**
 * Texto pre-armado de la spec §4 (con el share link interpolado); la misma
 * cadena impresa en el mensaje de WhatsApp y en el modal. Incluye el aviso
 * visible de vigencia de 48 horas.
 *
 * Si el enlace tiene título propio, se nombra esa propuesta para que el
 * cliente sepa cuál está recibiendo; sin título se conserva el texto EXACTO
 * de la spec (compatibilidad con links legacy).
 */
export function whatsappShareText(linkUrl: string, title?: string | null): string {
  const cleanTitle = typeof title === 'string' ? title.replace(/\s+/g, ' ').trim() : '';
  if (cleanTitle) {
    return `¡Hola! Te comparto la propuesta interactiva en 3D «${cleanTitle}»: ${linkUrl}. Podés girarlo y elegir tu opción favorita. El enlace estará vigente 48 horas.`;
  }
  return `¡Hola! Te comparto la propuesta interactiva en 3D para tu mate personalizado: ${linkUrl}. Podés girarlo y elegir tu opción favorita. El enlace estará vigente 48 horas.`;
}

/**
 * COMPARTIR el enlace con el cliente final: `wa.me/?text=…` SIN número de
 * destinatario. WhatsApp abre el selector de contactos y el taller elige a
 * quién mandarlo (su cliente, no su propio número de negocio).
 *
 * El E.164 del Perfil sigue siendo el destino del CTA de APROBACIÓN (R6,
 * `whatsappApprovalHref`): el cliente le escribe AL taller. Son dos flujos
 * distintos y mezclarlos mandaba el link al WhatsApp del propio taller.
 *
 * Siempre devuelve href: compartir depende del WhatsApp del dispositivo, no
 * de que el Perfil tenga número cargado.
 */
export function whatsappShareHref(linkUrl: string, title?: string | null): string {
  return `https://wa.me/?text=${encodeURIComponent(whatsappShareText(linkUrl, title))}`;
}

/* -------------------------------------------------------------------------- */
/* Cierre comercial del CLIENTE (R6 + spec usuario §R5)                        */
/* -------------------------------------------------------------------------- */

/** RPM del giro del visor público (spec §4: "giro automático tenue 0.5 RPM"). */
export const LINK_VIEWER_SPIN_RPM = 0.5;

/**
 * Código de aprobación EXACTO del fallback sin WhatsApp (spec usuario R5):
 * `APROBADA-{VARIANTE}-{LINKID}` en mayúsculas (ej. `APROBADA-B-3A8F9B`).
 * linkId llega minúscula (canónico R2); el formato lo imprime en MAYÚSCULAS.
 */
export function approvalCode(linkId: string, variantId: string): string {
  return `APROBADA-${variantId}-${linkId.toUpperCase()}`;
}

/**
 * Texto que el Modo Cliente manda por WhatsApp al aprobar (R6: el mensaje
 * "nombra exactamente la opción visible" — el label congelado del payload,
 * jamás una etiqueta genérica "Opción A" cuando el taller renombró).
 */
export function whatsappApprovalText(linkUrl: string, variantLabel: string): string {
  return `¡Hola! Aprobé la opción "${variantLabel}" de mi mate personalizado: ${linkUrl}. ¿Sigamos con el pedido?`;
}

/**
 * `wa.me` de la APROBACIÓN (R6: se dispara DESPUÉS de que el POST registra el
 * evento). Mismo contrato de dígitos que el share (E.164 roto ⇒ null).
 */
export function whatsappApprovalHref(
  phoneE164: string | null,
  linkUrl: string,
  variantLabel: string,
): string | null {
  const digits = (phoneE164 ?? '').replace(/\D/g, '');
  if (digits.length < 6) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(
    whatsappApprovalText(linkUrl, variantLabel),
  )}`;
}
