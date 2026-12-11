/* ============================================================================
 * EMAILS DEL ENLACE — posición 14
 * (spec_decision_y_observaciones_del_cliente.md §7 + R14.5/R14.6)
 * ----------------------------------------------------------------------------
 * Dos avisos legítimos al TALLER (R10 ampliada):
 *   · `aprobacion_cliente`: el cliente aprobó el diseño (producto/versión);
 *   · `observacion_cliente`: comentario del cliente (siempre antes de aprobar).
 * El rechazo legacy NO manda email: el visor público ya no ofrece esa acción.
 * El cliente NO deja datos de contacto y el Reply-To no se setea. Todo valor
 * del cliente se escapa (HTML/XSS). `sendMail` es fail-soft: la fila ya quedó
 * guardada antes de intentar el envío.
 * ============================================================================ */

import { formatDateAR } from '@/lib/payments/core';
import { sendMail, type MailContent, type MailOutcome } from '@/lib/payments/mail';
import { escapeHtml, escapeHtmlMultiline } from '@/lib/legal/requests';
import type { LinkChannel, LinkDecision } from '@/lib/links/responses';

const MAIL_STYLE = 'font-family:sans-serif;color:#1c1917';
const QUOTE_STYLE =
  'margin:8px 0;padding:10px 12px;border-left:3px solid #b88a4e;background:#faf7f2;white-space:pre-wrap';

/** Fecha + hora en es-AR (mismo huso que el resto de los emails). */
function formatDateTimeAR(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '';
  const date = formatDateAR(ms) ?? '';
  const time = new Date(ms).toLocaleTimeString('es-AR', {
    timeZone: 'America/Argentina/Buenos_Aires',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${date} ${time}`.trim();
}

/** El asunto no es HTML, pero un salto de línea del branding no debe colarse. */
function subjectSafe(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim().slice(0, 120);
}

/** Nombre visible de la propuesta; si el link legacy no tiene título, el path. */
function proposalName(linkTitle: string | null | undefined, linkPath: string): string {
  const title = typeof linkTitle === 'string' ? linkTitle.trim() : '';
  return title || linkPath;
}

/** Path legible del enlace para el cuerpo (la URL puede ser la nueva). */
function linkPathLabel(linkUrl: string, linkId: string): string {
  try {
    const path = new URL(linkUrl).pathname.replace(/\/+$/, '');
    if (path) return path;
  } catch {
    // URL relativa o inválida: se cae al formato mínimo histórico.
  }
  return `/v/${linkId}`;
}

export interface LinkApprovalMailInput {
  to: string;
  linkId: string;
  linkUrl: string;
  workshopName: string;
  linkTitle: string | null;
  productLabel: string;
  variantLabel: string | null;
  approvedAtMs: number | null;
}

/**
 * Aviso de APROBACIÓN. El cliente ya vio la confirmación en pantalla; este
 * email le cuenta al taller qué producto/versión aprobó y le deja el enlace.
 */
export function mailApprovalCliente(input: LinkApprovalMailInput): MailContent {
  const workshop = escapeHtml(input.workshopName);
  const linkUrl = escapeHtml(input.linkUrl);
  const linkPath = linkPathLabel(input.linkUrl, input.linkId);
  const title = input.linkTitle ? escapeHtml(input.linkTitle) : null;
  const product = escapeHtml(input.productLabel);
  const approvedAt = formatDateTimeAR(input.approvedAtMs);
  const subject = `Tu cliente aprobó el diseño — ${subjectSafe(
    proposalName(input.linkTitle, linkPath),
  )}`;

  return {
    kind: 'aprobacion_cliente',
    to: input.to,
    subject,
    html: `<div style="${MAIL_STYLE}">
      <h2 style="margin:0 0 8px">Tu cliente aprobó el diseño</h2>
      <p><strong>${workshop}</strong> · <a href="${linkUrl}">${escapeHtml(linkPath)}</a></p>
      ${title ? `<p><strong>Propuesta:</strong> ${title}</p>` : ''}
      <p><strong>Producto:</strong> ${product}</p>
      <p><strong>Fecha:</strong> ${approvedAt || '—'}</p>
      <p>La aprobación quedó registrada y el proyecto figura como <strong>aprobado</strong>.</p>
      <p><a href="${linkUrl}">Abrir la propuesta</a></p>
    </div>`,
    idempotencyKey: `link-approval:${input.linkId}`,
  };
}

export interface LinkObservationMailInput {
  to: string;
  linkId: string;
  linkUrl: string;
  workshopName: string;
  linkTitle?: string | null;
  productLabel?: string | null;
  decision: LinkDecision | null;
  variantLabel: string | null;
  observation: string;
  observedAtMs: number | null;
  observationChannel: LinkChannel | null;
}

/**
 * Aviso de OBSERVACIÓN sola o posterior a una aprobación. Si la decisión ya
 * existe, el cuerpo la nombra para dar contexto sin pedir nada al taller.
 */
export function mailObservationCliente(input: LinkObservationMailInput): MailContent {
  const workshop = escapeHtml(input.workshopName);
  const linkUrl = escapeHtml(input.linkUrl);
  const linkPath = linkPathLabel(input.linkUrl, input.linkId);
  const observation = escapeHtmlMultiline(input.observation);
  const observedAt = formatDateTimeAR(input.observedAtMs);
  const title = input.linkTitle ? escapeHtml(input.linkTitle) : null;
  const product = input.productLabel ? escapeHtml(input.productLabel) : null;

  const decisionLine =
    input.decision === 'approved'
      ? 'La propuesta está <strong>aprobada</strong>.'
      : input.decision === 'rejected'
        ? 'La propuesta está <strong>rechazada</strong>.'
        : 'La propuesta todavía no tiene una decisión registrada.';

  return {
    kind: 'observacion_cliente',
    to: input.to,
    subject: `Nuevo comentario de tu cliente — ${subjectSafe(
      proposalName(input.linkTitle, linkPath),
    )}`,
    html: `<div style="${MAIL_STYLE}">
      <h2 style="margin:0 0 8px">Nuevo comentario de tu cliente</h2>
      <p><strong>${workshop}</strong> · <a href="${linkUrl}">${escapeHtml(linkPath)}</a></p>
      ${title ? `<p><strong>Propuesta:</strong> ${title}</p>` : ''}
      ${product ? `<p><strong>Producto:</strong> ${product}</p>` : ''}
      <p>${decisionLine}</p>
      <blockquote style="${QUOTE_STYLE}">${observation}</blockquote>
      <p><strong>Fecha:</strong> ${observedAt || '—'}</p>
      <p><a href="${linkUrl}">Abrir la propuesta</a></p>
    </div>`,
    idempotencyKey: `link-observation:${input.linkId}`,
  };
}

/** Envía el aviso de aprobación; nunca lanza. */
export async function sendLinkApprovalMail(input: LinkApprovalMailInput): Promise<MailOutcome> {
  if (!input.to) return { sent: false, note: 'workshop-email-missing' };
  return sendMail(mailApprovalCliente(input));
}

/** Envía el aviso de observación; nunca lanza. */
export async function sendLinkObservationMail(input: LinkObservationMailInput): Promise<MailOutcome> {
  if (!input.to) return { sent: false, note: 'workshop-email-missing' };
  return sendMail(mailObservationCliente(input));
}
