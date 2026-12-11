/* ============================================================================
 * TESTS POSICIÓN 14 — EMAILS AL TALLER
 * (spec_decision_y_observaciones_del_cliente.md §7 + R14.5/R14.11)
 * ----------------------------------------------------------------------------
 * El contenido es PURO (no toca Resend): se fija el asunto, el escapado HTML,
 * la ausencia de datos del cliente y la clave de idempotencia. El envío real
 * se prueba en el QA de integración con el taller.
 * ============================================================================ */

import { describe, expect, it } from 'vitest';
import { mailApprovalCliente, mailObservationCliente } from '@/lib/links/mail';

const T0 = Date.UTC(2026, 10, 23, 15, 0, 0);

describe('APROBACIÓN — email al taller', () => {
  it('asunto, producto, fecha e idempotencia', () => {
    const mail = mailApprovalCliente({
      to: 'taller@example.com',
      linkId: '3a8f9b',
      linkUrl: 'https://simulador.com/v/3a8f9b',
      workshopName: 'Etiqueta Argenta',
      linkTitle: 'Mate para papá',
      productLabel: 'Mate camionero',
      variantLabel: 'Opción A: Iniciales',
      approvedAtMs: T0,
    });
    expect(mail.kind).toBe('aprobacion_cliente');
    expect(mail.to).toBe('taller@example.com');
    expect(mail.subject).toBe('Tu cliente aprobó el diseño — Mate para papá');
    expect(mail.subject).not.toContain('/v/3a8f9b');
    expect(mail.idempotencyKey).toBe('link-approval:3a8f9b');
    expect(mail.html).toContain('Mate para papá');
    expect(mail.html).toContain('Mate camionero');
    expect(mail.html).not.toContain('Opción aprobada');
    expect(mail.html).not.toContain('Opción A: Iniciales');
    expect(mail.html).toContain('aprobado');
    expect(mail.html).not.toContain('WhatsApp con el que le compartiste');
  });

  it('escapa HTML del taller, la propuesta y el producto', () => {
    const mail = mailApprovalCliente({
      to: 'taller@example.com',
      linkId: '3a8f9b',
      linkUrl: 'https://simulador.com/v/3a8f9b',
      workshopName: '<script>alert(1)</script>',
      linkTitle: '<b>Propuesta</b>',
      productLabel: '<img src=x onerror=alert(1)>',
      variantLabel: null,
      approvedAtMs: T0,
    });
    expect(mail.html).not.toContain('<script>');
    expect(mail.html).not.toContain('<img src=x');
    expect(mail.html).toContain('&lt;script&gt;');
    expect(mail.html).toContain('&lt;b&gt;Propuesta&lt;/b&gt;');
  });

  it('sin título cae al path y limpia saltos de línea del asunto', () => {
    const legacy = mailApprovalCliente({
      to: 'taller@example.com',
      linkId: '3a8f9b',
      linkUrl: 'https://simulador.com/v/3a8f9b',
      workshopName: 'Etiqueta Argenta',
      linkTitle: null,
      productLabel: 'Mate camionero',
      variantLabel: null,
      approvedAtMs: T0,
    });
    expect(legacy.subject).toBe('Tu cliente aprobó el diseño — /v/3a8f9b');

    const withBreak = mailApprovalCliente({
      to: 'taller@example.com',
      linkId: '3a8f9b',
      linkUrl: 'https://simulador.com/v/3a8f9b',
      workshopName: 'Etiqueta Argenta',
      linkTitle: 'Mate\npara papá',
      productLabel: 'Mate camionero',
      variantLabel: null,
      approvedAtMs: T0,
    });
    expect(withBreak.subject).toBe('Tu cliente aprobó el diseño — Mate para papá');
  });
});

describe('COMENTARIO — email al taller', () => {
  it('sin decisión: lo dice explícitamente y no inventa una aprobación', () => {
    const mail = mailObservationCliente({
      to: 'taller@example.com',
      linkId: '3a8f9b',
      linkUrl: 'https://simulador.com/v/3a8f9b',
      workshopName: 'Etiqueta Argenta',
      linkTitle: 'Mate para papá',
      decision: null,
      variantLabel: null,
      observation: '¿Puedo cambiar el color?',
      observedAtMs: T0,
      observationChannel: 'email',
    });
    expect(mail.kind).toBe('observacion_cliente');
    expect(mail.subject).toBe('Nuevo comentario de tu cliente — Mate para papá');
    expect(mail.subject).not.toContain('/v/3a8f9b');
    expect(mail.idempotencyKey).toBe('link-observation:3a8f9b');
    expect(mail.html).toContain('todavía no tiene una decisión registrada');
    expect(mail.html).toContain('¿Puedo cambiar el color?');
    expect(mail.html).not.toContain('Enviado por');
    expect(mail.html).not.toContain('WhatsApp con el que le compartiste');
  });

  it('sin título cae al path del enlace', () => {
    const mail = mailObservationCliente({
      to: 'taller@example.com',
      linkId: '3a8f9b',
      linkUrl: 'https://simulador.com/v/3a8f9b',
      workshopName: 'Etiqueta Argenta',
      linkTitle: null,
      decision: null,
      variantLabel: null,
      observation: 'Consulta',
      observedAtMs: T0,
      observationChannel: 'email',
    });
    expect(mail.subject).toBe('Nuevo comentario de tu cliente — /v/3a8f9b');
  });

  it('aprobada: no repite la opción; rechazada: lo dice sin pedir motivo', () => {
    const approved = mailObservationCliente({
      to: 'taller@example.com',
      linkId: '3a8f9b',
      linkUrl: 'https://simulador.com/v/3a8f9b',
      workshopName: 'Taller',
      decision: 'approved',
      variantLabel: 'Opción B: Escudo',
      observation: 'Me gustaría más grande',
      observedAtMs: T0,
      observationChannel: 'whatsapp',
    });
    expect(approved.html).toContain('aprobada');
    expect(approved.html).not.toContain('Opción B: Escudo');

    const rejected = mailObservationCliente({
      to: 'taller@example.com',
      linkId: '3a8f9b',
      linkUrl: 'https://simulador.com/v/3a8f9b',
      workshopName: 'Taller',
      decision: 'rejected',
      variantLabel: 'Opción A',
      observation: 'No era lo que esperaba',
      observedAtMs: T0,
      observationChannel: 'email',
    });
    expect(rejected.html).toContain('rechazada');
    expect(rejected.html).toContain('No era lo que esperaba');
  });

  it('el cuerpo no incluye email/teléfono del cliente (no los recibe)', () => {
    const mail = mailObservationCliente({
      to: 'taller@example.com',
      linkId: '3a8f9b',
      linkUrl: 'https://simulador.com/v/3a8f9b',
      workshopName: 'Taller',
      decision: null,
      variantLabel: null,
      observation: 'Consulta',
      observedAtMs: T0,
      observationChannel: 'email',
    });
    expect(mail.html).not.toMatch(/cliente@/i);
    expect(mail.html).not.toMatch(/\+54/);
  });
});
