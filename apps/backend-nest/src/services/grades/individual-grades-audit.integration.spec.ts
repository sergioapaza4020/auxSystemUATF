import { INestApplication } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { setTimeout as delay } from 'node:timers/promises';
import type { Server } from 'node:http';
import request from 'supertest';
import type { EntityManager } from 'typeorm';
import { createAcademicTestDatabase } from '../../../test/academic-postgres';
import { GradesController } from 'src/controllers/grades/grades.controller';
import { Grade } from 'src/entities/grades/grades.entity';
import { Enrollment } from 'src/entities/enrollments/enrollments.entity';
import { AuditLog } from 'src/entities/audit/audit-log.entity';
import { JwtAuthGuard } from '@core/guards/auth/auth.guard';
import { PermissionsGuard } from '@core/guards/permissions/permissions.guard';
import { JwtStrategy } from '@core/strategies/jwt/jwt.strategy';
import { createValidationPipe } from '@core/pipes/validation.pipe';
import { ResponseInterceptor } from '@core/interceptors/response/response.interceptor';
import { SessionsService } from '../sessions/sessions.service';
import { EnrollmentsService } from '../enrollments/enrollments.service';
import { UsersService } from '../users/users.service';
import { CoursesService } from '../courses/courses.service';
import { SemestersService } from '../semesters/semesters.service';
import { AuditService } from '../audit/audit.service';
import { GradesService } from './grades.service';

const pgBin = process.env.ATTENDANCE_TEST_PG_BIN;
const permissions = ['grade.create', 'grade.update', 'grade.remove'];
const dto = { enrollmentId: 2, gradeSchemeDetailId: 1, activityId: 1, score: 65 };
const projection = (score: string) => ({ enrollmentId: 2, criterionId: 1, activityId: 1, score });

(pgBin ? describe : describe.skip)('individual grade audit on isolated PostgreSQL', () => {
  let app: INestApplication;
  let database: Awaited<ReturnType<typeof createAcademicTestDatabase>>;
  let service: GradesService;
  const secret = 'synthetic-grade-audit-secret';
  const jwt = new JwtService({ secret });
  const token = (idUser = 1, allowed = permissions) =>
    jwt.sign({ idUser, idSession: 1, roles: ['ASSISTANT'], permissions: allowed });
  const http = () => request(app.getHttpServer() as Server);
  const gradeRepo = () => database.source.getRepository(Grade);
  const logs = () => database.source.getRepository(AuditLog);
  const makeService = (manager: EntityManager) => {
    const enrollments = manager.getRepository(Enrollment);
    return new GradesService(
      manager.getRepository(Grade),
      enrollments,
      new EnrollmentsService(
        enrollments,
        {} as UsersService,
        {} as SemestersService,
        {} as CoursesService,
      ),
      new AuditService(),
    );
  };

  beforeAll(async () => {
    database = await createAcademicTestDatabase(pgBin!);
    expect(await database.source.showMigrations()).toBe(false);
    await database.source.query(`INSERT INTO activities(name, id_grade_scheme_detail, due_date)
      VALUES ('Synthetic activity', 1, '2026-12-10')`);
    service = makeService(database.source.manager);
    const env = jest.replaceProperty(process, 'env', { ...process.env, JWT_ACCESS_SECRET: secret });
    try {
      const module = await Test.createTestingModule({
        controllers: [GradesController],
        providers: [
          JwtStrategy,
          { provide: GradesService, useValue: service },
          {
            provide: SessionsService,
            useValue: { assertActiveSession: jest.fn().mockResolvedValue(undefined) },
          },
        ],
      }).compile();
      app = module.createNestApplication();
      const reflector = new Reflector();
      app.useGlobalGuards(new JwtAuthGuard(reflector), new PermissionsGuard(reflector));
      app.useGlobalPipes(createValidationPipe());
      app.useGlobalInterceptors(new ResponseInterceptor());
      app.setGlobalPrefix('api');
      await app.init();
    } finally {
      env.restore();
    }
  }, 120000);

  afterAll(async () => {
    await app?.close();
    await database?.close();
  });

  beforeEach(async () => {
    await database.source.query('TRUNCATE grades, audit_logs RESTART IDENTITY');
  });

  it('authorizes writes and records actual persisted states with the signed actor', async () => {
    await http().post('/api/grades').send(dto).expect(401);
    await http()
      .post('/api/grades')
      .set('Authorization', `Bearer ${token(1, [])}`)
      .send(dto)
      .expect(403);
    await http()
      .post('/api/grades')
      .set('Authorization', `Bearer ${token()}`)
      .send({ ...dto, score: -1 })
      .expect(400);
    expect(await logs().count()).toBe(0);
    const response = await http()
      .post('/api/grades')
      .set('Authorization', `Bearer ${token()}`)
      .send({ ...dto, score: 0 })
      .expect(201);
    const body: unknown = response.body;
    const idGrade = Number((body as { data: { idGrade: number } }).data.idGrade);
    expect(await gradeRepo().findOneByOrFail({ idGrade })).toMatchObject({ score: '0.00' });
    expect(await logs().findOneByOrFail({ action: 'CREATE' })).toMatchObject({
      entityId: String(idGrade),
      actorId: 1,
      enrollmentId: 2,
      courseId: 1,
      semesterId: 1,
      group: 1,
      before: null,
      after: projection('0'),
      metadata: { assistantEnrollmentId: 1 },
    });
    await http()
      .post('/api/grades')
      .set('Authorization', `Bearer ${token()}`)
      .send(dto)
      .expect(409);
    for (const method of ['patch', 'delete'] as const) {
      await http()
        [method](`/api/grades/${idGrade}`)
        .set('Authorization', `Bearer ${token(1, [])}`)
        .send({ score: 50 })
        .expect(403);
      await http()
        [method](`/api/grades/${idGrade}`)
        .set('Authorization', `Bearer ${token(4)}`)
        .send({ score: 50 })
        .expect(403);
      await http()
        [method]('/api/grades/999')
        .set('Authorization', `Bearer ${token()}`)
        .send({ score: 50 })
        .expect(404);
    }
    expect(await logs().count()).toBe(1);
    for (const score of [50, 0, 65, 85, 65, 65, 65.001]) {
      await http()
        .patch(`/api/grades/${idGrade}`)
        .set('Authorization', `Bearer ${token()}`)
        .send({ score })
        .expect(200);
    }
    await http()
      .patch(`/api/grades/${idGrade}`)
      .set('Authorization', `Bearer ${token()}`)
      .send({ score: null })
      .expect(400);
    expect(await gradeRepo().findOneByOrFail({ idGrade })).toMatchObject({ score: '65.00' });
    const updated = await logs().find({
      where: { action: 'UPDATE' },
      order: { occurredAt: 'ASC', eventId: 'ASC' },
    });
    expect(updated.map(({ before, after }) => [before, after])).toEqual(
      [
        ['0', '50'],
        ['50', '0'],
        ['0', '65'],
        ['65', '85'],
        ['85', '65'],
      ].map(([before, after]) => [projection(before), projection(after)]),
    );
    await http()
      .delete(`/api/grades/${idGrade}`)
      .set('Authorization', `Bearer ${token()}`)
      .expect(200);
    expect(await gradeRepo().count()).toBe(0);
    const deleted = await logs().findOneByOrFail({ action: 'DELETE' });
    expect(deleted).toMatchObject({ before: projection('65'), after: null, actorId: 1 });
    expect(deleted.correlationId).toBe(deleted.idempotencyKey);
    expect(deleted.occurredAt).toBeInstanceOf(Date);
    expect(new Set((await logs().find()).map(({ correlationId }) => correlationId)).size).toBe(7);
  });

  it.each(['CREATE', 'UPDATE', 'DELETE'] as const)(
    'rolls back %s when SQL rejects evidence',
    async (action) => {
      const existing = action === 'CREATE' ? undefined : await service.create(1, dto);
      await database.source.query(`ALTER TABLE audit_logs ADD CONSTRAINT audit_fixture_failure
      CHECK (action <> '${action}') NOT VALID`);
      try {
        const mutation =
          action === 'CREATE'
            ? service.create(1, dto)
            : action === 'UPDATE'
              ? service.update(1, existing!.idGrade, { score: 85 })
              : service.remove(1, existing!.idGrade);
        await expect(mutation).rejects.toMatchObject({
          code: '23514',
          constraint: 'audit_fixture_failure',
        });
        expect(await logs().count()).toBe(existing ? 1 : 0);
        expect(await gradeRepo().count()).toBe(existing ? 1 : 0);
        if (existing)
          expect(await gradeRepo().findOneBy({ idGrade: existing.idGrade })).toMatchObject({
            score: '65.00',
          });
      } finally {
        await database.source.query('ALTER TABLE audit_logs DROP CONSTRAINT audit_fixture_failure');
      }
    },
  );

  async function concurrently<T>(
    hold: (first: GradesService) => Promise<unknown>,
    compete: () => Promise<T>,
  ) {
    const runner = database.source.createQueryRunner();
    try {
      await runner.startTransaction();
      const [{ pid }] = await runner.manager.query<{ pid: number }[]>(
        'SELECT pg_backend_pid() AS pid',
      );
      await hold(makeService(runner.manager));
      const pending = compete().then(
        (value) => ({ value }),
        (error: unknown) => ({ error }),
      );
      try {
        const deadline = Date.now() + 3000;
        let blocked = false;
        do {
          const [state] = await database.source.query<{ blocked: boolean }[]>(
            'SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))) AS blocked',
            [pid],
          );
          blocked = state.blocked;
          if (!blocked) await delay(15);
        } while (!blocked && Date.now() < deadline);
        expect(blocked).toBe(true);
        await runner.commitTransaction();
      } finally {
        if (runner.isTransactionActive) await runner.rollbackTransaction();
        await pending;
      }
      return await pending;
    } finally {
      if (runner.isTransactionActive) await runner.rollbackTransaction();
      await runner.release();
    }
  }

  it.each([false, true])(
    'uses the committed prior score when the waiting writer deletes=%s',
    async (remove) => {
      const { idGrade } = await service.create(1, dto);
      const result = await concurrently(
        (first) => first.update(1, idGrade, { score: 85 }),
        async () => {
          if (remove) await service.remove(1, idGrade);
          else await service.update(1, idGrade, { score: 50 });
        },
      );
      expect(result).not.toHaveProperty('error');
      const events = await logs().find({ order: { occurredAt: 'ASC', eventId: 'ASC' } });
      expect(events.map(({ action, before, after }) => [action, before, after])).toEqual([
        ['CREATE', null, projection('65')],
        ['UPDATE', projection('65'), projection('85')],
        remove
          ? ['DELETE', projection('85'), null]
          : ['UPDATE', projection('85'), projection('50')],
      ]);
      expect(await gradeRepo().count()).toBe(remove ? 0 : 1);
    },
  );

  it.each([undefined, 1])('allows one concurrent create for activity %s', async (activityId) => {
    const input = { ...dto, activityId };
    const result = await concurrently(
      (first) => first.create(1, input),
      () => service.create(1, input),
    );
    expect(result).toMatchObject({ error: { status: 409 } });
    expect(await gradeRepo().count()).toBe(1);
    expect(await logs().count()).toBe(1);
  });

  const save = (writer: GradesService, score: number) =>
    writer.saveBulk({ idUser: 1, roles: ['ASSISTANT'], permissions }, 1, {
      grades: [{ enrollmentId: 2, activityId: 1, score }],
    });

  it.each(['update', 'remove', 'create', 'matrix'] as const)(
    'matrix observes the committed %s of another writer',
    async (firstAction) => {
      const existing =
        firstAction === 'update' || firstAction === 'remove'
          ? await service.create(1, dto)
          : undefined;
      const result = await concurrently(
        async (first) => {
          if (firstAction === 'update') return first.update(1, existing!.idGrade, { score: 75 });
          if (firstAction === 'remove') return first.remove(1, existing!.idGrade);
          if (firstAction === 'create') return first.create(1, { ...dto, score: 75 });
          return save(first, 75);
        },
        () => save(service, 85),
      );
      expect(result).not.toHaveProperty('error');
      const last = await logs().findOneOrFail({ where: { after: projection('85') } });
      expect(last).toMatchObject({
        action: firstAction === 'remove' ? 'CREATE' : 'UPDATE',
        before: firstAction === 'remove' ? null : projection('75'),
        after: projection('85'),
      });
      expect(await gradeRepo().count()).toBe(1);
    },
  );

  it('rolls back all matrix rows on an audit insert failure', async () => {
    await service.create(1, dto);
    await database.source.query(
      'ALTER TABLE audit_logs ADD CONSTRAINT matrix_failure CHECK (enrollment_id <> 3)',
    );
    try {
      await expect(
        service.saveBulk({ idUser: 1, roles: ['ASSISTANT'], permissions }, 1, {
          grades: [
            { enrollmentId: 2, activityId: 1, score: 90 },
            { enrollmentId: 3, activityId: 1, score: 0 },
          ],
        }),
      ).rejects.toMatchObject({ code: '23514' });
      expect(await gradeRepo().find()).toMatchObject([{ score: '65.00' }]);
      expect(await logs().count()).toBe(1);
    } finally {
      await database.source.query('ALTER TABLE audit_logs DROP CONSTRAINT matrix_failure');
    }
  });

  it('measures mixed and unchanged matrix writes in one PostgreSQL transaction per request', async () => {
    const ids = await database.source.query<{ id_activity: number }[]>(`
      INSERT INTO activities(name, id_grade_scheme_detail, due_date)
      SELECT 'Audit measurement ' || n, 1, '2026-12-10' FROM generate_series(1,500) n
      RETURNING id_activity`);
    const actor = { idUser: 1, roles: ['ASSISTANT'], permissions };
    const sizes: { count: number; mixedMs: number; unchangedMs: number }[] = [];
    for (const count of [1, 50, 500]) {
      await database.source.query('TRUNCATE grades, audit_logs RESTART IDENTITY');
      const cells = ids
        .slice(0, count)
        .map(({ id_activity }) => ({ enrollmentId: 2, activityId: id_activity, score: 80 }));
      const existing = cells
        .slice(0, Math.floor(count / 2))
        .map((cell) => ({ ...cell, score: 60 }));
      if (existing.length) await service.saveBulk(actor, 1, { grades: existing });
      const start = performance.now();
      await service.saveBulk(actor, 1, { grades: cells });
      const mixedMs = performance.now() - start;
      const unchangedStart = performance.now();
      expect((await service.saveBulk(actor, 1, { grades: cells })).grades).toHaveLength(count);
      const unchangedMs = performance.now() - unchangedStart;
      expect(await logs().count()).toBe(count + existing.length);
      sizes.push({ count, mixedMs, unchangedMs });
    }
    const [size] = await database.source.query<{ bytes: number }[]>(
      'SELECT avg(pg_column_size(audit_logs))::float AS bytes FROM audit_logs',
    );
    process.stdout.write(
      `AUDIT bulk measurement ${JSON.stringify({ sizes, rowBytes: size.bytes })}\n`,
    );
  });
});
