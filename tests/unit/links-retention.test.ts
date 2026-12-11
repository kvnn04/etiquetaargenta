import { describe, expect, it } from 'vitest';
import {
  ACTIVE_LINKS_LIMIT,
  BACKUP_APPROVED_DAYS,
  BACKUP_EXPIRED_DAYS,
  BACKUP_MAX_DAYS,
  BACKUP_REJECTED_DAYS,
  FREE_ACTIVE_LINKS_LIMIT,
  FREE_MONTHLY_LINKS_LIMIT,
  activeLinksLimitFor,
  backupRemainingLabel,
  freeLinkUsageFromRow,
  linkBackupDeadlineMs,
  linkIsActive,
  linkOutcome,
  monthKeyArgentina,
  projectBackupDeadlineMs,
  type LinkRetentionInput,
} from '@/lib/links/retention';

/* =====================================================================
 * Retención del respaldo editable + topes de links activos por plan.
 * Módulo PURO: las mismas cuentas las usan el server y «Mis enlaces».
 * ===================================================================== */

const NOW = Date.UTC(2026, 11, 3, 12, 0, 0); // 03-dic-2026 12:00 UTC
const HOUR = 3_600_000;
const DAY = 86_400_000;

function input(overrides: Partial<LinkRetentionInput> = {}): LinkRetentionInput {
  return {
    createdAtMs: NOW,
    expiresAtMs: NOW + 24 * HOUR,
    decision: null,
    decidedAtMs: null,
    lastApprovedAtMs: null,
    approvalsCount: 0,
    ...overrides,
  };
}

describe('topes de links activos por plan', () => {
  it('PRO conserva 15; FREE tiene 2 activos y 10 por mes', () => {
    expect(ACTIVE_LINKS_LIMIT).toBe(15);
    expect(FREE_ACTIVE_LINKS_LIMIT).toBe(2);
    expect(FREE_MONTHLY_LINKS_LIMIT).toBe(10);
    expect(activeLinksLimitFor('free')).toBe(2);
    expect(activeLinksLimitFor('pro')).toBe(15);
    expect(activeLinksLimitFor('pro_grace')).toBe(15);
    expect(activeLinksLimitFor(null)).toBe(15);
  });

  it('linkOutcome: decisión nueva > aprobación legacy > pendiente', () => {
    expect(linkOutcome(input({ decision: 'approved' }))).toBe('aprobado');
    expect(linkOutcome(input({ decision: 'rejected' }))).toBe('rechazado');
    expect(linkOutcome(input({ approvalsCount: 1 }))).toBe('aprobado');
    expect(linkOutcome(input())).toBe('pendiente');
  });

  it('activo = pendiente y vigente (una observación sola NO libera el cupo)', () => {
    expect(linkIsActive(input(), NOW)).toBe(true);
    expect(linkIsActive(input({ expiresAtMs: NOW + 1 }), NOW)).toBe(true);
    expect(linkIsActive(input({ expiresAtMs: NOW }), NOW)).toBe(false);
    expect(linkIsActive(input({ decision: 'approved' }), NOW)).toBe(false);
    expect(linkIsActive(input({ decision: 'rejected' }), NOW)).toBe(false);
    expect(linkIsActive(input({ approvalsCount: 1 }), NOW)).toBe(false);
  });
});

describe('ventana del respaldo editable por estado', () => {
  it('aprobado: 15 días desde la aprobación (la marca más reciente), con tope global', () => {
    expect(BACKUP_APPROVED_DAYS).toBe(15);
    expect(
      linkBackupDeadlineMs(input({ decision: 'approved', decidedAtMs: NOW })) -
        NOW,
    ).toBe(15 * DAY);
    // RPC legacy: link_approvals y link_responses; gana la aprobación posterior.
    expect(
      linkBackupDeadlineMs(
        input({
          decision: 'approved',
          decidedAtMs: NOW - DAY,
          lastApprovedAtMs: NOW,
        }),
      ) - NOW,
    ).toBe(15 * DAY);
    expect(
      linkBackupDeadlineMs(
        input({
          decision: 'approved',
          decidedAtMs: NOW,
          lastApprovedAtMs: NOW - DAY,
        }),
      ) - NOW,
    ).toBe(15 * DAY);
    // Si la aprobación llega tarde, manda el tope de 15 días desde la creación.
    expect(
      linkBackupDeadlineMs(
        input({
          createdAtMs: NOW - DAY,
          expiresAtMs: NOW + HOUR,
          decision: 'approved',
          decidedAtMs: NOW,
        }),
      ) - NOW,
    ).toBe(14 * DAY);
  });

  it('rechazado: 7 días desde el rechazo', () => {
    expect(BACKUP_REJECTED_DAYS).toBe(7);
    expect(
      linkBackupDeadlineMs(input({ decision: 'rejected', decidedAtMs: NOW })) - NOW,
    ).toBe(7 * DAY);
  });

  it('pendiente: al vencer arranca la ventana de Vencido (7 días)', () => {
    expect(BACKUP_EXPIRED_DAYS).toBe(7);
    const expiresAtMs = NOW + 10 * HOUR;
    expect(linkBackupDeadlineMs(input({ expiresAtMs })) - expiresAtMs).toBe(7 * DAY);
  });

  it('tope global: nunca más de 15 días desde la creación', () => {
    expect(BACKUP_MAX_DAYS).toBe(15);

    // Link viejo de 30 días: el respaldo se corta a los 15 días.
    const legacy = input({
      createdAtMs: NOW - 20 * DAY,
      expiresAtMs: NOW + 10 * DAY,
    });
    expect(linkBackupDeadlineMs(legacy)).toBe(NOW - 5 * DAY);

    // Link nuevo: 48 h + 7 días = 9 días, por debajo del tope.
    const fresh = input({
      createdAtMs: NOW,
      expiresAtMs: NOW + 2 * DAY,
    });
    expect(linkBackupDeadlineMs(fresh) - NOW).toBe(9 * DAY);

    // Sin created_at válido no se recorta (compatibilidad).
    const noCreated = input({
      createdAtMs: null,
      expiresAtMs: NOW + 10 * DAY,
    });
    expect(linkBackupDeadlineMs(noCreated) - (NOW + 10 * DAY)).toBe(7 * DAY);
  });

  it('proyecto: máximo de sus links; sin links no se limpia', () => {
    const approved = input({ decision: 'approved', decidedAtMs: NOW });
    const pending = input({ expiresAtMs: NOW + 10 * HOUR });
    expect(projectBackupDeadlineMs([approved, pending])).toBe(
      Math.max(linkBackupDeadlineMs(approved), linkBackupDeadlineMs(pending)),
    );
    expect(projectBackupDeadlineMs([])).toBeNull();
  });
});

describe('etiquetas de la ventana visible', () => {
  it('horas hasta 48 h; días después; null al vencer', () => {
    expect(backupRemainingLabel(NOW + 20 * HOUR, NOW)).toBe('20 h');
    expect(backupRemainingLabel(NOW + 47 * HOUR, NOW)).toBe('47 h');
    expect(backupRemainingLabel(NOW + 3 * DAY, NOW)).toBe('3 días');
    expect(backupRemainingLabel(NOW, NOW)).toBeNull();
    expect(backupRemainingLabel(NOW - 1, NOW)).toBeNull();
    expect(backupRemainingLabel(0, NOW)).toBeNull();
  });
});

describe('cupo mensual FREE (America/Argentina/Buenos_Aires)', () => {
  it('clave YYYY-MM con corte a las 00:00 argentinas (UTC-3)', () => {
    expect(monthKeyArgentina(new Date('2026-12-10T12:00:00Z'))).toBe('2026-12');
    // 01-ene 02:59 UTC = 31-dic 23:59 en Argentina ⇒ todavía diciembre.
    expect(monthKeyArgentina(new Date('2027-01-01T02:59:59Z'))).toBe('2026-12');
    // 01-ene 03:00 UTC = 01-ene 00:00 en Argentina ⇒ enero nuevo.
    expect(monthKeyArgentina(new Date('2027-01-01T03:00:00Z'))).toBe('2027-01');
  });

  it('el contador persistente solo cuenta si la clave es del mes vigente', () => {
    const now = new Date('2026-12-10T12:00:00Z');
    expect(
      freeLinkUsageFromRow(
        { free_links_month_key: '2026-12', free_links_month_count: 3 },
        now,
      ),
    ).toEqual({ monthKey: '2026-12', monthlyUsed: 3, monthlyLimit: 10 });
    // Mes anterior (o nunca publicó): el mes arranca en 0 sin tocar la fila.
    expect(
      freeLinkUsageFromRow(
        { free_links_month_key: '2026-11', free_links_month_count: 9 },
        now,
      ).monthlyUsed,
    ).toBe(0);
    expect(freeLinkUsageFromRow({}, now).monthlyUsed).toBe(0);
    // Valores inválidos/negativos se normalizan a 0 (nunca cupo negativo).
    expect(
      freeLinkUsageFromRow(
        { free_links_month_key: '2026-12', free_links_month_count: -4 },
        now,
      ).monthlyUsed,
    ).toBe(0);
  });
});
