import { describe, expect, it } from 'vitest';
import {
  filterAndSortLinks,
  linkExpired,
  linkManagementActive,
  linkManagementMatches,
  linkManagementState,
  linkShareable,
  linkShouldBeDeleted,
  type LinkManagementRow,
} from '@/lib/links/management';

/* =====================================================================
 * Gestión global de enlaces: la vista reutiliza la prioridad de estados
 * R5/R14.10 (rechazado > aprobado > vencido > por vencer > vigente) y
 * suma búsqueda tolerante + orden estable. Módulo PURO: sin DB ni red.
 * ===================================================================== */

const NOW = Date.UTC(2026, 10, 25, 12, 0, 0); // 25-nov-2026 12:00 UTC
const DAY = 86_400_000;

function row(overrides: Partial<LinkManagementRow> = {}): LinkManagementRow {
  return {
    linkId: 'abc123',
    projectId: '11111111-2222-3333-4444-555555555555',
    projectTitle: 'Mate camionero',
    linkTitle: 'Mate camionero',
    version: 1,
    createdAt: new Date(NOW - DAY).toISOString(),
    expiresAt: new Date(NOW + 10 * DAY).toISOString(),
    approvalsCount: 0,
    lastApprovedVariant: null,
    decision: null,
    decisionVariantId: null,
    decidedAt: null,
    observation: null,
    observedAt: null,
    mateModel: 'Camionero',
    variantLabel: 'Diseño actual',
    ...overrides,
  };
}

describe('linkManagementState (prioridad R5/R14.10)', () => {
  it('rechazado gana sobre aprobado, vencido y aprobaciones legacy', () => {
    expect(
      linkManagementState(
        {
          expiresAt: new Date(NOW - DAY).toISOString(),
          decision: 'rejected',
          approvalsCount: 3,
        },
        NOW,
      ),
    ).toBe('rechazado');
  });

  it('aprobado gana sobre vencido', () => {
    expect(
      linkManagementState(
        {
          expiresAt: new Date(NOW - DAY).toISOString(),
          decision: 'approved',
          approvalsCount: 0,
        },
        NOW,
      ),
    ).toBe('aprobado');
  });

  it('una aprobación legacy sin fila de respuesta cuenta como aprobado', () => {
    expect(
      linkManagementState(
        { expiresAt: new Date(NOW + DAY).toISOString(), decision: null, approvalsCount: 1 },
        NOW,
      ),
    ).toBe('aprobado');
  });

  it('sin decisión: vencido, por vencer (≤6 h) o vigente', () => {
    expect(
      linkManagementState(
        { expiresAt: new Date(NOW - 1).toISOString(), decision: null, approvalsCount: 0 },
        NOW,
      ),
    ).toBe('vencido');
    expect(
      linkManagementState(
        { expiresAt: new Date(NOW + 3 * 3_600_000).toISOString(), decision: null, approvalsCount: 0 },
        NOW,
      ),
    ).toBe('por_vencer');
    expect(
      linkManagementState(
        { expiresAt: new Date(NOW + 10 * DAY).toISOString(), decision: null, approvalsCount: 0 },
        NOW,
      ),
    ).toBe('vigente');
  });

  it('fecha inválida no rompe: se trata como vencida', () => {
    expect(
      linkManagementState(
        { expiresAt: 'no-es-fecha', decision: null, approvalsCount: 0 },
        NOW,
      ),
    ).toBe('vencido');
  });
});

describe('linkManagementActive (activos del plan)', () => {
  it('vigente y por vencer sin decisión cuentan; con decisión o vencido no', () => {
    expect(linkManagementActive(row(), NOW)).toBe(true);
    expect(
      linkManagementActive(
        row({ expiresAt: new Date(NOW + 3 * 3_600_000).toISOString() }),
        NOW,
      ),
    ).toBe(true);
    expect(
      linkManagementActive(
        row({ decision: 'approved', lastApprovedVariant: 'A', approvalsCount: 1 }),
        NOW,
      ),
    ).toBe(false);
    expect(linkManagementActive(row({ decision: 'rejected', approvalsCount: 0 }), NOW)).toBe(
      false,
    );
    expect(linkManagementActive(row({ approvalsCount: 1 }), NOW)).toBe(false);
    expect(
      linkManagementActive(row({ expiresAt: new Date(NOW - 1).toISOString() }), NOW),
    ).toBe(false);
  });
});

describe('linkExpired (copiar/compartir solo mientras está vigente)', () => {
  it('vigente y por vencer se pueden compartir; vencido o fecha inválida no', () => {
    expect(linkExpired(row(), NOW)).toBe(false);
    expect(linkExpired(row({ expiresAt: new Date(NOW + 1).toISOString() }), NOW)).toBe(false);
    expect(linkExpired(row({ expiresAt: new Date(NOW).toISOString() }), NOW)).toBe(true);
    expect(linkExpired(row({ expiresAt: 'no-es-fecha' }), NOW)).toBe(true);
  });
});

describe('linkShareable (vigente y con respaldo editable)', () => {
  it('solo se comparte si el link vive y el proyecto no está archivado', () => {
    expect(linkShareable(row(), NOW)).toBe(true);
    expect(linkShareable(row({ editableArchived: true }), NOW)).toBe(false);
    expect(
      linkShareable(row({ expiresAt: new Date(NOW - 1).toISOString() }), NOW),
    ).toBe(false);
    expect(
      linkShareable(
        row({ editableArchived: true, expiresAt: new Date(NOW + DAY).toISOString() }),
        NOW,
      ),
    ).toBe(false);
  });
});

describe('linkShouldBeDeleted (solo vencidos sin aprobación)', () => {
  it('vencido sin decisión se borra, incluso con comentario', () => {
    expect(
      linkShouldBeDeleted(
        { expiresAt: new Date(NOW - 1).toISOString(), decision: null, approvalsCount: 0 },
        NOW,
      ),
    ).toBe(true);
    expect(
      linkShouldBeDeleted(
        {
          expiresAt: new Date(NOW - 1).toISOString(),
          decision: null,
          approvalsCount: 0,
          observation: 'Cambiar el color',
        } as LinkManagementRow,
        NOW,
      ),
    ).toBe(true);
  });

  it('aprobado (nuevo o legacy) se conserva; vigente no se toca', () => {
    expect(
      linkShouldBeDeleted(
        {
          expiresAt: new Date(NOW - 1).toISOString(),
          decision: 'approved',
          approvalsCount: 1,
        },
        NOW,
      ),
    ).toBe(false);
    expect(
      linkShouldBeDeleted(
        { expiresAt: new Date(NOW - 1).toISOString(), decision: null, approvalsCount: 1 },
        NOW,
      ),
    ).toBe(false);
    expect(
      linkShouldBeDeleted(
        { expiresAt: new Date(NOW + DAY).toISOString(), decision: null, approvalsCount: 0 },
        NOW,
      ),
    ).toBe(false);
  });
});

describe('linkManagementMatches (búsqueda + filtros)', () => {
  const base = row();

  it('sin query ni filtro, todo entra', () => {
    expect(linkManagementMatches(base, { query: '', filter: 'todos', nowMs: NOW })).toBe(true);
  });

  it('busca por linkId sin importar mayúsculas ni espacios', () => {
    expect(linkManagementMatches(base, { query: ' ABC123 ', filter: 'todos', nowMs: NOW })).toBe(
      true,
    );
  });

  it('busca por proyecto, modelo, variante y versión', () => {
    for (const query of ['camionero', 'diseño actual', 'v1']) {
      expect(linkManagementMatches(base, { query, filter: 'todos', nowMs: NOW })).toBe(true);
    }
  });

  it('busca por el nombre propio del enlace, aunque el proyecto se llame distinto', () => {
    const custom = row({ linkTitle: 'Regalo para Ana · v2' });
    expect(
      linkManagementMatches(custom, { query: 'regalo para ana', filter: 'todos', nowMs: NOW }),
    ).toBe(true);
    expect(
      linkManagementMatches(custom, { query: 'mate camionero', filter: 'todos', nowMs: NOW }),
    ).toBe(true); // el proyecto sigue siendo buscable
  });

  it('busca por observación y por texto de decisión', () => {
    const rejected = row({
      decision: 'rejected',
      observation: 'Prefiero el grabado más chico',
      observedAt: new Date(NOW).toISOString(),
      decidedAt: new Date(NOW).toISOString(),
    });
    expect(
      linkManagementMatches(rejected, { query: 'grabado más chico', filter: 'todos', nowMs: NOW }),
    ).toBe(true);
    expect(
      linkManagementMatches(rejected, { query: 'rechazado', filter: 'todos', nowMs: NOW }),
    ).toBe(true);
  });

  it('el filtro por estado respeta la prioridad y descarta el resto', () => {
    const expired = row({ expiresAt: new Date(NOW - DAY).toISOString() });
    const approved = row({
      expiresAt: new Date(NOW - DAY).toISOString(),
      decision: 'approved',
      approvalsCount: 1,
    });
    expect(linkManagementMatches(base, { query: '', filter: 'vigente', nowMs: NOW })).toBe(true);
    expect(linkManagementMatches(expired, { query: '', filter: 'vigente', nowMs: NOW })).toBe(false);
    expect(linkManagementMatches(approved, { query: '', filter: 'aprobado', nowMs: NOW })).toBe(
      true,
    );
  });

  it('el filtro "observacion" solo muestra filas con texto', () => {
    const withObservation = row({
      observation: 'Cambiar el color',
      observedAt: new Date(NOW).toISOString(),
    });
    expect(
      linkManagementMatches(withObservation, { query: '', filter: 'observacion', nowMs: NOW }),
    ).toBe(true);
    expect(linkManagementMatches(base, { query: '', filter: 'observacion', nowMs: NOW })).toBe(
      false,
    );
  });
});

describe('filterAndSortLinks (orden estable, sin mutar)', () => {
  const newest = row({
    linkId: 'newest',
    createdAt: new Date(NOW).toISOString(),
    expiresAt: new Date(NOW + 30 * DAY).toISOString(),
    projectTitle: 'Zeta',
  });
  const oldest = row({
    linkId: 'oldest',
    createdAt: new Date(NOW - 10 * DAY).toISOString(),
    expiresAt: new Date(NOW + 2 * DAY).toISOString(),
    projectTitle: 'Alfa',
  });
  const middle = row({
    linkId: 'middle',
    createdAt: new Date(NOW - 5 * DAY).toISOString(),
    expiresAt: new Date(NOW + 20 * DAY).toISOString(),
    projectTitle: 'Beta',
  });
  const source = [oldest, newest, middle];

  it('ordena por más reciente por defecto', () => {
    const result = filterAndSortLinks(source, {
      query: '',
      filter: 'todos',
      sort: 'recientes',
      nowMs: NOW,
    });
    expect(result.map((r) => r.linkId)).toEqual(['newest', 'middle', 'oldest']);
  });

  it('ordena por vencimiento más próximo', () => {
    const result = filterAndSortLinks(source, {
      query: '',
      filter: 'todos',
      sort: 'vence_pronto',
      nowMs: NOW,
    });
    expect(result.map((r) => r.linkId)).toEqual(['oldest', 'middle', 'newest']);
  });

  it('ordena por proyecto (locale es) y desempata por fecha', () => {
    const result = filterAndSortLinks(source, {
      query: '',
      filter: 'todos',
      sort: 'proyecto',
      nowMs: NOW,
    });
    expect(result.map((r) => r.projectTitle)).toEqual(['Alfa', 'Beta', 'Zeta']);
  });

  it('no muta el arreglo original', () => {
    const before = source.map((r) => r.linkId);
    filterAndSortLinks(source, {
      query: '',
      filter: 'todos',
      sort: 'proyecto',
      nowMs: NOW,
    });
    expect(source.map((r) => r.linkId)).toEqual(before);
  });
});
