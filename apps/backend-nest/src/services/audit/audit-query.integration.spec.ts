import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import type { Server } from 'node:http';
import request from 'supertest';
import { createAcademicTestDatabase } from '../../../test/academic-postgres';
import { AuditQueryController } from 'src/controllers/audit/audit-query.controller';
import { JwtAuthGuard } from '@core/guards/auth/auth.guard';
import { PermissionsGuard } from '@core/guards/permissions/permissions.guard';
import { JwtStrategy } from '@core/strategies/jwt/jwt.strategy';
import { ResponseInterceptor } from '@core/interceptors/response/response.interceptor';
import { AuditLog } from 'src/entities/audit/audit-log.entity';
import { UserSession } from 'src/entities/user-sessions/user-sessions.entity';
import { SessionsService } from '../sessions/sessions.service';
import { AuditQueryService } from './audit-query.service';
import { AuditService } from './audit.service';
import { randomUUID } from 'node:crypto';

const pgBin = process.env.ATTENDANCE_TEST_PG_BIN;
const secret = 'isolated-audit-console-fixture';
(pgBin ? describe : describe.skip)('Audit read API on disposable PostgreSQL', () => {
  let db: Awaited<ReturnType<typeof createAcademicTestDatabase>>;
  let app: INestApplication;
  const previousSecret = process.env.JWT_ACCESS_SECRET;
  const jwt = new JwtService({ secret });
  const operationId = randomUUID();
  const client = () => request(app.getHttpServer() as Server);
  const token = (id: number, roles: string[], permissions: string[] = ['audit-log.read']) =>
    jwt.sign({ idUser: id, idSession: id, roles, permissions }, { expiresIn: 900 });
  const admin = () => token(1, ['SUPERADMIN'], []);

  beforeAll(async () => {
    process.env.JWT_ACCESS_SECRET = secret;
    db = await createAcademicTestDatabase(pgBin!);
    const source = db.source;
    await source.query("INSERT INTO roles(name) VALUES ('SUPERADMIN'),('DIRECTOR'),('DEAN')");
    await source.query(
      'INSERT INTO user_role ("usersIdUser","rolesIdRole") VALUES (1,1),(2,2),(3,3)',
    );
    await source.query(
      "INSERT INTO user_sessions(id_session,id_user,refresh_token,expires_at,is_active) SELECT id_user,id_user,'test-session-' || id_user,now()+interval '1 hour',true FROM users",
    );
    const audit = new AuditService();
    await source.transaction(async (manager) => {
      await audit.recordMany(
        manager,
        Array.from({ length: 500 }, (_, index) => ({
          entityType: 'GRADE' as const,
          entityId: index + 1,
          action: 'UPDATE' as const,
          actor: { type: 'USER' as const, id: 1 },
          outcome: 'CONFIRMED' as const,
          origin: 'HTTP' as const,
          context: { courseId: 1, semesterId: 1 },
          before: { score: 0 },
          after: { score: index + 1 },
          idempotencyKey: randomUUID(),
          operationId,
        })),
      );
      await audit.record(manager, {
        entityType: 'ATTENDANCE_SESSION',
        entityId: 1,
        action: 'UPDATE',
        actor: { type: 'USER', id: 1 },
        outcome: 'CONFIRMED',
        origin: 'HTTP',
        before: { topicDigest: '0'.repeat(64) },
        after: { topicDigest: '1'.repeat(64) },
        idempotencyKey: randomUUID(),
        context: { courseId: 1 },
      });
      await audit.record(manager, {
        entityType: 'USER_ROLE',
        entityId: 2,
        action: 'UPDATE',
        actor: { type: 'USER', id: 1 },
        before: { roleIds: [1] },
        after: { roleIds: [1, 2] },
        origin: 'HTTP',
        outcome: 'CONFIRMED',
        metadata: { addedIds: [2] },
        idempotencyKey: randomUUID(),
      });
    });
    const module = await Test.createTestingModule({
      imports: [PassportModule],
      controllers: [AuditQueryController],
      providers: [
        ConfigService,
        JwtAuthGuard,
        JwtStrategy,
        PermissionsGuard,
        AuditQueryService,
        {
          provide: SessionsService,
          useValue: new SessionsService(source.getRepository(UserSession)),
        },
        { provide: getRepositoryToken(AuditLog), useValue: source.getRepository(AuditLog) },
      ],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalGuards(module.get(JwtAuthGuard), module.get(PermissionsGuard));
    app.useGlobalInterceptors(new ResponseInterceptor());
    await app.init();
  }, 120000);

  afterAll(async () => {
    if (previousSecret === undefined) delete process.env.JWT_ACCESS_SECRET;
    else process.env.JWT_ACCESS_SECRET = previousSecret;
    await app?.close();
    await db?.close();
  }, 45000);

  it('rejects unauthenticated callers, academic roles and stale global role claims', async () => {
    const endpoint = '/api/audit-logs';
    const row = await db.source
      .getRepository(AuditLog)
      .findOneByOrFail({ entityType: 'USER_ROLE' });
    await client().get(endpoint).expect(401);
    for (const [id, role, permissions] of [
      [2, 'DIRECTOR', ['audit-log.read']],
      [3, 'DEAN', ['audit-log.read']],
      [4, 'ADMIN', ['audit-log.read']],
      [4, 'TEACHER', ['audit-log.read']],
      [4, 'ASSISTANT', []],
      [4, 'STUDENT', []],
      [4, 'SUPERADMIN', []],
    ] as const) {
      const access = token(id, [role], [...permissions]);
      await client()
        .get(endpoint)
        .query({ courseId: 1 })
        .auth(access, { type: 'bearer' })
        .expect(403);
      await client().get(`${endpoint}/${row.eventId}`).auth(access, { type: 'bearer' }).expect(403);
    }
    await client()
      .delete(`${endpoint}/${row.eventId}`)
      .auth(admin(), { type: 'bearer' })
      .expect(404);
  });

  it('applies filters, signs cursors and traverses tied timestamps without gaps', async () => {
    const endpoint = '/api/audit-logs';
    const filters = {
      operationId,
      module: 'GRADES',
      action: 'UPDATE',
      actorId: 1,
      courseId: 1,
      limit: 50,
    };
    const start = performance.now();
    const visited = new Set<string>();
    let cursor: string | undefined;
    for (let index = 0; index < 10; index++) {
      const response = await client()
        .get(endpoint)
        .query({ ...filters, ...(cursor ? { cursor } : {}) })
        .auth(admin(), { type: 'bearer' })
        .expect(200);
      const body = response.body as {
        data: { eventId: string; before?: unknown }[];
        meta: { nextCursor: string | null };
      };
      expect(body.data).toHaveLength(50);
      for (const row of body.data) {
        expect(visited.has(row.eventId)).toBe(false);
        expect(row).toMatchObject({ responsibleUser: { id: 1, name: 'Synthetic Fixture' } });
        expect(row).not.toHaveProperty('before');
        expect(row).not.toHaveProperty('metadata');
        visited.add(row.eventId);
      }
      cursor = body.meta.nextCursor ?? undefined;
      if (index === 0) {
        await db.source.transaction((manager) =>
          new AuditService().record(manager, {
            entityType: 'GRADE',
            entityId: 501,
            action: 'UPDATE',
            actor: { type: 'USER', id: 1 },
            outcome: 'CONFIRMED',
            origin: 'HTTP',
            context: { courseId: 1, semesterId: 1 },
            before: { score: 0 },
            after: { score: 1 },
            idempotencyKey: randomUUID(),
            operationId,
          }),
        );

        await client()
          .get(endpoint)
          .query({ ...filters, cursor, actorId: 2 })
          .auth(admin(), { type: 'bearer' })
          .expect(400);
      }
    }
    expect(cursor).toBeUndefined();
    expect(visited.size).toBe(500);
    process.stdout
      .write(`AUDIT query 500 rows / 10 HTTP pages ms ${Math.round(performance.now() - start)}
`);
    await db.source.query('ANALYZE audit_logs');
    const plan: unknown = await db.source.query(
      "EXPLAIN (FORMAT JSON) SELECT event_id FROM audit_logs WHERE occurred_at >= now() - interval '30 days' ORDER BY occurred_at DESC,event_id DESC LIMIT 50",
    );
    expect(JSON.stringify(plan)).toContain('occurred_at');
    const indexes: { indexname: string }[] = await db.source.query(
      "SELECT indexname FROM pg_indexes WHERE tablename = 'audit_logs'",
    );
    expect(indexes.map((index) => index.indexname)).toContain('IDX_audit_log_time');
    process.stdout.write(
      `AUDIT query EXPLAIN uses time index ${JSON.stringify(plan).includes('IDX_audit_log_time')}\n`,
    );
    for (const query of [
      { limit: 101 },
      { from: '2026-02-30T00:00:00.000Z' },
      { action: 'UNKNOWN' },
      { cursor: 'tampered' },
    ])
      await client().get(endpoint).query(query).auth(admin(), { type: 'bearer' }).expect(400);
  });

  it('returns scoped detail with zero, historical context and private digests excluded', async () => {
    const logs = db.source.getRepository(AuditLog);
    const grade = await logs.findOneByOrFail({ entityType: 'GRADE', entityId: '1' });
    const response = await client()
      .get(`/api/audit-logs/${grade.eventId}`)
      .auth(admin(), { type: 'bearer' })
      .expect(200);
    expect(response.body).toMatchObject({
      data: { before: { score: '0' }, after: { score: '1' }, courseId: 1 },
    });
    const attendance = await logs.findOneByOrFail({ entityType: 'ATTENDANCE_SESSION' });
    const detail = await client()
      .get(`/api/audit-logs/${attendance.eventId}`)
      .auth(admin(), { type: 'bearer' })
      .expect(200);
    expect(detail.body).toMatchObject({
      data: { concealedChanges: ['topic'], before: {}, after: {} },
    });
    expect(JSON.stringify(detail.body)).not.toContain('topicDigest');
    const missing = randomUUID();
    await client().get(`/api/audit-logs/${missing}`).auth(admin(), { type: 'bearer' }).expect(404);
  });

  it('resolves names only for an authorized event and bounds audit lookups', async () => {
    const base = '/api/audit-logs';
    const source = db.source;
    const event = await source.transaction((manager) =>
      new AuditService().record(manager, {
        entityType: 'ENROLLMENT',
        entityId: 2,
        action: 'CREATE',
        actor: { type: 'USER', id: 1 },
        outcome: 'CONFIRMED',
        origin: 'HTTP',
        context: { courseId: 1, semesterId: 1, group: 1, enrollmentId: 2 },
        before: null,
        after: { userId: 2, courseId: 1, semesterId: 1, group: 1 },
        idempotencyKey: randomUUID(),
      }),
    );
    const row = await source
      .getRepository(AuditLog)
      .findOneByOrFail({ entityType: 'ENROLLMENT', entityId: '2' });
    expect(event.status).toBe('INSERTED');
    const path = `${base}/${row.eventId}/context`;
    const response = await client().get(path).auth(admin(), { type: 'bearer' }).expect(200);
    expect(response.body).toMatchObject({
      data: {
        current: {
          course: { id: 1, label: 'Synthetic academic course', code: 'ACADEMIC' },
          semester: { id: 1, label: `II-${new Date().getUTCFullYear()}` },
          group: 1,
          user: { id: 2, label: 'Synthetic Fixture' },
          academicRole: 'STUDENT',
        },
        previous: null,
      },
    });
    expect(JSON.stringify(response.body)).not.toContain('academic-2@test.invalid');
    await client()
      .get(path)
      .auth(token(2, ['DIRECTOR']), { type: 'bearer' })
      .expect(403);
    await client()
      .get(`${base}/${randomUUID()}/context`)
      .auth(admin(), { type: 'bearer' })
      .expect(404);
    await client().get(`${base}/options`).query({ kind: 'users' }).expect(401);
    await client()
      .get(`${base}/options`)
      .query({ kind: 'users' })
      .auth(token(4, ['SUPERADMIN']), { type: 'bearer' })
      .expect(403);
    for (const [kind, term] of [
      ['users', 'Synthetic'],
      ['courses', 'ACADEMIC'],
      ['faculties', 'anything'],
      ['careers', 'anything'],
      ['semesters', 'II'],
    ]) {
      const options = await client()
        .get(`${base}/options`)
        .query({ kind, term })
        .auth(admin(), { type: 'bearer' })
        .expect(200);
      const { data } = options.body as {
        data: { id: number; label: string; hint: string | null }[];
      };
      expect(data.length).toBeLessThanOrEqual(20);
      for (const item of data) expect(Object.keys(item).sort()).toEqual(['hint', 'id', 'label']);
      if (kind === 'users' || kind === 'courses' || kind === 'semesters')
        expect(data.length).toBeGreaterThan(0);
    }
    const literal = await client()
      .get(`${base}/options`)
      .query({ kind: 'users', term: '%_' })
      .auth(admin(), { type: 'bearer' })
      .expect(200);
    expect(literal.body).toMatchObject({ data: [] });
  });

  it('preserves both sides of a transfer and marks an unavailable recorded relationship', async () => {
    const source = db.source;
    await source.transaction((manager) =>
      new AuditService().record(manager, {
        entityType: 'ENROLLMENT',
        entityId: 987654,
        action: 'UPDATE',
        actor: { type: 'USER', id: 1 },
        outcome: 'CONFIRMED',
        origin: 'HTTP',
        context: { courseId: 2, semesterId: 1, group: 0, enrollmentId: 987654, facultyId: 987654 },
        before: { courseId: 1, semesterId: 1, group: 1, userId: 2 },
        after: { courseId: 2, semesterId: 1, group: 0, userId: 2 },
        idempotencyKey: randomUUID(),
      }),
    );
    const row = await source
      .getRepository(AuditLog)
      .findOneByOrFail({ entityType: 'ENROLLMENT', entityId: '987654' });
    const response = await client()
      .get(`/api/audit-logs/${row.eventId}/context`)
      .auth(admin(), { type: 'bearer' })
      .expect(200);
    expect(response.body).toMatchObject({
      data: {
        previous: {
          course: { id: 1, label: 'Synthetic academic course' },
          group: 1,
          faculty: null,
          user: { id: 2 },
        },
        current: {
          course: { id: 2, label: 'Foreign synthetic course' },
          group: 0,
          faculty: { id: 987654, label: null },
          enrollmentAvailable: false,
          user: { id: 2 },
        },
      },
    });
  });

  it('revokes both auxiliary reads immediately using the same signed token', async () => {
    const access = admin();
    const row = await db.source
      .getRepository(AuditLog)
      .findOneByOrFail({ entityType: 'ATTENDANCE_SESSION' });
    const context = `/api/audit-logs/${row.eventId}/context`;
    const options = '/api/audit-logs/options?kind=users';
    await client().get(context).auth(access, { type: 'bearer' }).expect(200);
    await client().get(options).auth(access, { type: 'bearer' }).expect(200);
    await db.source.query(
      'DELETE FROM user_role WHERE "usersIdUser" = $1 AND "rolesIdRole" = $2',
      [1, 1],
    );
    try {
      await client().get(context).auth(access, { type: 'bearer' }).expect(403);
      await client().get(options).auth(access, { type: 'bearer' }).expect(403);
    } finally {
      await db.source.query(
        'INSERT INTO user_role ("usersIdUser","rolesIdRole") VALUES ($1,$2)',
        [1, 1],
      );
    }
  });

  it('resolves the initiating user, preserves missing actors, and exposes only a minimal identity', async () => {
    const op = randomUUID();
    const audit = new AuditService();
    await db.source.transaction(async (manager) => {
      for (const [entityId, actor, origin] of [
        [11, { type: 'USER', id: 1 }, 'HTTP'],
        [12, { type: 'USER', id: 1, executorId: 'USER_IMPORT_WORKER' }, 'WORKER'],
        [13, { type: 'USER', id: 999999 }, 'HTTP'],
        [14, { type: 'SERVICE', executorId: 'ADMIN_CLI' }, 'CLI'],
      ] as const) {
        await audit.record(manager, {
          entityType: 'USER',
          entityId,
          actor,
          origin,
          operationId: op,
          action: 'CREATE',
          before: null,
          after: { isActive: true },
          outcome: 'CONFIRMED',
          idempotencyKey: randomUUID(),
        });
      }
    });
    const response = await client()
      .get('/api/audit-logs')
      .query({ operationId: op })
      .auth(admin(), { type: 'bearer' })
      .expect(200);
    const { data } = response.body as { data: { entityId: string; responsibleUser: unknown }[] };
    const names = new Map(data.map((row) => [row.entityId, row.responsibleUser]));
    expect(names.get('11')).toEqual({ id: 1, name: 'Synthetic Fixture' });
    expect(names.get('12')).toEqual({ id: 1, name: 'Synthetic Fixture' });
    expect(names.get('13')).toBeNull();
    expect(names.get('14')).toBeNull();
  });
});
