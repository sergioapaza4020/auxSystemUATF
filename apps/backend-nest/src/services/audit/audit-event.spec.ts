import { randomUUID } from 'node:crypto';
import { AuditEvent, normalizeAuditEvent, projectAuditState, sameAuditState } from './audit-event';

const base = {
  entityType: 'GRADE',
  entityId: 3,
  action: 'UPDATE',
  outcome: 'CONFIRMED',
  origin: 'HTTP',
  actor: { type: 'USER', id: 4, role: 'ASSISTANT' },
  context: { facultyId: 1, courseId: 2, semesterId: 4, group: 0, enrollmentId: 6 },
  idempotencyKey: randomUUID(),
  requestId: randomUUID(),
  correlationId: randomUUID(),
  operationId: randomUUID(),
  before: { score: 0 },
  after: { score: '01.2500' },
  metadata: { processedCount: 1 },
} satisfies AuditEvent;

describe('audit event contract', () => {
  it('canonicalizes scheme criteria by persisted order and preserves exact weights', () => {
    const first = {
      detailId: 5,
      itemId: 9,
      percentage: 70,
      permissionWeight: 0.123456789012345,
      order: 1,
      isActive: true,
    };
    const second = {
      detailId: 7,
      itemId: 8,
      percentage: 30,
      permissionWeight: 0.5,
      order: 2,
      isActive: false,
    };
    const before = projectAuditState('GRADE_SCHEME', { criteria: [second, first] });
    expect(
      sameAuditState(before, projectAuditState('GRADE_SCHEME', { criteria: [first, second] })),
    ).toBe(true);
    expect(before?.criteria).toMatchObject([
      { permissionWeight: '0.123456789012345' },
      { isActive: false },
    ]);
    expect(
      sameAuditState(
        before,
        projectAuditState('GRADE_SCHEME', { criteria: [{ ...first, order: 3 }, second] }),
      ),
    ).toBe(false);
    expect(() =>
      projectAuditState('GRADE_SCHEME', { criteria: [{ ...first, password: 'private' }] }),
    ).toThrow();
  });
  it('normalizes a user event, scope, projections, metadata and correlation', () => {
    expect(normalizeAuditEvent(base)).toMatchObject({
      module: 'GRADES',
      entityId: '3',
      actorId: 4,
      actorRole: 'ASSISTANT',
      facultyId: 1,
      courseId: 2,
      semesterId: 4,
      group: 0,
      enrollmentId: 6,
      before: { score: '0' },
      after: { score: '1.25' },
      metadata: { processedCount: 1 },
      requestId: base.requestId,
      correlationId: base.correlationId,
      operationId: base.operationId,
      idempotencyKey: base.idempotencyKey,
    });
  });

  it('supports a service actor without academic scope and an unknown actor for rejection', () => {
    expect(
      normalizeAuditEvent({
        ...base,
        entityType: 'ROLE',
        context: undefined,
        actor: { type: 'SERVICE', executorId: 'ADMIN_CLI' },
        before: { permissionIds: [2] },
        after: { permissionIds: [3, 2] },
      }),
    ).toMatchObject({ actorId: null, executorId: 'ADMIN_CLI', courseId: null });
    expect(
      normalizeAuditEvent({
        ...base,
        action: 'RESULT',
        outcome: 'REJECTED',
        actor: { type: 'UNKNOWN' },
        before: null,
        after: null,
        metadata: { reasonCode: 'FORBIDDEN' },
      }),
    ).toMatchObject({ actorType: 'UNKNOWN', actorId: null });
  });

  it('records a reference only, without copying existing attendance evidence', () => {
    expect(
      normalizeAuditEvent({
        ...base,
        entityType: 'ATTENDANCE',
        action: 'REFERENCE',
        before: null,
        after: null,
        attendanceAuditEventId: 8,
      }),
    ).toMatchObject({ attendanceAuditEventId: 8, before: null, after: null });
  });

  it.each([
    { action: undefined },
    { entityType: undefined },
    { entityId: 0 },
    { entityId: 'bad' },
    { actor: { type: 'USER' } },
    { actor: { type: 'UNKNOWN' } },
    { actor: { type: 'SERVICE', executorId: 'custom' } },
    { context: { courseId: -1 } },
    { requestId: 'token' },
    { idempotencyKey: undefined },
    { outcome: 'FAILED' },
    { metadata: { password: 'secret' } },
    { metadata: { reasonCode: 'a'.repeat(9000) } },
    { after: { score: 20, passwordHash: 'secret' } },
    { after: { score: {} } },
    { after: { score: { nested: { nested: { nested: 1 } } } } },
    { after: { score: Infinity } },
    { after: { score: NaN } },
    { after: { score: '1e7' } },
  ])('rejects invalid case %#', (patch) => {
    expect(() => normalizeAuditEvent({ ...base, ...patch } as AuditEvent)).toThrow(TypeError);
  });

  it('bounds arrays and total UTF-8 payload', () => {
    expect(() =>
      projectAuditState('ROLE', { permissionIds: Array<number>(513).fill(1) }),
    ).toThrow();
    const criterionIds = Array<number>(512).fill(2147483647);
    expect(() =>
      normalizeAuditEvent({
        ...base,
        entityType: 'ACTIVITY',
        before: { criterionIds },
        after: { criterionIds },
      }),
    ).toThrow('payload size');
  });

  it('distinguishes absent, null, zero, false and empty values', () => {
    expect(sameAuditState(projectAuditState('GRADE', {}), { score: null })).toBe(false);
    expect(sameAuditState(projectAuditState('GRADE', { score: 0 }), { score: null })).toBe(false);
    expect(sameAuditState(projectAuditState('USER', { isActive: false }), { isActive: null })).toBe(
      false,
    );
    expect(
      sameAuditState(projectAuditState('ACTIVITY', { publicationLabel: '' }), {
        publicationLabel: null,
      }),
    ).toBe(false);
  });

  it('compares normalized dates, decimals and sets, preserving ordered arrays', () => {
    expect(projectAuditState('ACTIVITY', { publishedAt: '2026-11-30T08:00:00-04:00' })).toEqual(
      projectAuditState('ACTIVITY', { publishedAt: new Date('2026-11-30T12:00:00Z') }),
    );
    expect(projectAuditState('GRADE', { score: 1.5 })).toEqual(
      projectAuditState('GRADE', { score: '001.500' }),
    );
    expect(projectAuditState('ROLE', { permissionIds: [3, 2, 2, 1] })).toEqual({
      permissionIds: [1, 2, 3],
    });
    expect(
      sameAuditState(
        projectAuditState('ACTIVITY', { criterionIds: [1, 2] }),
        projectAuditState('ACTIVITY', { criterionIds: [2, 1] }),
      ),
    ).toBe(false);
  });
});
