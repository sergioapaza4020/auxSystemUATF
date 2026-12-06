import { setTimeout as delay } from 'node:timers/promises';
import type { Server } from 'node:http';
import type { NextFunction, Request, Response } from 'express';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PermissionsGuard } from '@core/guards/permissions/permissions.guard';
import { createValidationPipe } from '@core/pipes/validation.pipe';
import { GradeSchemesController } from '../../controllers/grade-schemes/grade-schemes.controller';
import type { DataSource, EntityManager } from 'typeorm';
import { createAcademicTestDatabase } from '../../../test/academic-postgres';
import { Activity } from '../../entities/activities/activity.entity';
import { AuditLog } from '../../entities/audit/audit-log.entity';
import { Course } from '../../entities/courses/courses.entity';
import { Enrollment } from '../../entities/enrollments/enrollments.entity';
import { GradeItem } from '../../entities/grade-items/grade-items.entity';
import { GradeScheme } from '../../entities/grade-schemes/grade-schemes.entity';
import { Grade } from '../../entities/grades/grades.entity';
import { ActivitiesService } from '../activities/activities.service';
import { AuditService } from '../audit/audit.service';
import { GradeItemsService } from '../grade-items/grade-items.service';
import { GradesService } from '../grades/grades.service';
import { EnrollmentsService } from '../enrollments/enrollments.service';
import type { CoursesService } from '../courses/courses.service';
import type { SemestersService } from '../semesters/semesters.service';
import type { UsersService } from '../users/users.service';
import { AssistantGradeSchemesService } from './assistant-grade-schemes.service';
import { GradeSchemesService } from './grade-schemes.service';

const pgBin = process.env.ATTENDANCE_TEST_PG_BIN;
const actorId = 1;

(pgBin ? describe : describe.skip)('Evaluation audit in disposable PostgreSQL', () => {
  let database: Awaited<ReturnType<typeof createAcademicTestDatabase>>;
  let attendanceGradeItemId: number;
  const dto = (name: string, first = 60) => ({
    name,
    description: 'Private description fixture',
    details: [
      {
        gradeItem: { idGradeItem: database.practicalGradeItemId },
        percentage: first,
        permissionWeight: 1,
        order: 1,
      },
      {
        gradeItem: { idGradeItem: attendanceGradeItemId },
        percentage: 100 - first,
        permissionWeight: 0.5,
        order: 2,
      },
    ],
  });
  const audit = new AuditService();
  const services = (manager = database.source.manager, source = database.source) => ({
    activities: new ActivitiesService(manager.getRepository(Activity), audit),
    items: new GradeItemsService(manager.getRepository(GradeItem), audit),
    schemes: new GradeSchemesService(manager.getRepository(GradeScheme), source, audit),
    assistant: new AssistantGradeSchemesService(
      manager.getRepository(GradeScheme),
      manager.getRepository(Enrollment),
      source,
      audit,
    ),
    grades: new GradesService(
      manager.getRepository(Grade),
      manager.getRepository(Enrollment),
      new EnrollmentsService(
        manager.getRepository(Enrollment),
        {} as UsersService,
        {} as SemestersService,
        {} as CoursesService,
      ),
      audit,
    ),
  });
  const evidence = () => database.source.getRepository(AuditLog);

  beforeAll(async () => {
    database = await createAcademicTestDatabase(pgBin!);
    expect(await database.source.showMigrations()).toBe(false);
    const attendance = await database.source.getRepository(GradeItem).save({ name: 'Asistencia' });
    attendanceGradeItemId = attendance.idGradeItem;
  }, 120000);

  afterAll(async () => {
    await database?.close();
  });

  it('keeps the HTTP status and records the authenticated actor and persisted numeric ID', async () => {
    const module = await Test.createTestingModule({
      controllers: [GradeSchemesController],
      providers: [{ provide: GradeSchemesService, useValue: services().schemes }],
    }).compile();
    const app = module.createNestApplication();
    app.use((req: Request, _res: Response, next: NextFunction) => {
      Object.assign(req, {
        user: {
          idUser: 2,
          roles: ['ADMIN'],
          permissions: req.headers['x-denied']
            ? []
            : [
                'grade-scheme.create',
                'grade-scheme.update',
                'grade-scheme.delete',
                'grade-scheme.reactivate',
              ],
        },
      });
      next();
    });
    app.useGlobalGuards(new PermissionsGuard(new Reflector()));
    app.useGlobalPipes(createValidationPipe());
    app.setGlobalPrefix('api');
    await app.init();
    try {
      const http = request(app.getHttpServer() as Server);
      const base = '/api/grade-schemes';
      await http.post(base).set('x-denied', 'yes').send(dto('Denied scheme')).expect(403);
      const response = await http.post(base).send(dto('HTTP weights')).expect(201);
      const body: unknown = response.body;
      const { idGradeScheme: id } = body as { idGradeScheme: number };
      await http.put(`${base}/update/${id}`).send(dto('HTTP weights', 70)).expect(200);
      await http.delete(`${base}/${id}`).expect(200);
      await http.patch(`${base}/reactivate/${id}`).expect(200);
      expect(
        await evidence().countBy({ entityType: 'GRADE_SCHEME', entityId: String(id), actorId: 2 }),
      ).toBe(4);
    } finally {
      await app.close();
    }
  });

  it('records activity creation, edits, soft removal and reactivation without leaking descriptions', async () => {
    const { activities } = services();
    const activity = await activities.create(1, actorId, {
      name: 'Synthetic activity',
      description: 'Private activity description',
      gradeSchemeDetailId: 1,
      publicationDate: '2026-10-10',
      dueDate: '2026-10-20',
    });
    const id = activity.idActivity;
    await expect(activities.update(id, 4, { name: 'Forbidden name' })).rejects.toMatchObject({
      status: 403,
    });
    await activities.update(id, actorId, { name: 'Synthetic activity' });
    const updateStart = performance.now();
    await activities.update(id, actorId, {
      name: 'Synthetic activity revised',
      dueDate: '2026-10-30',
      countsTowardGrade: false,
      includeInReport: false,
    });
    process.stdout.write(`AUDIT activity edit ms ${performance.now() - updateStart}\n`);
    await activities.delete(id, actorId);
    await activities.reactivate(id, actorId);
    const events = await evidence().find({
      where: { entityType: 'ACTIVITY', entityId: String(id) },
      order: { occurredAt: 'ASC', eventId: 'ASC' },
    });
    expect(events).toMatchObject([
      {
        action: 'CREATE',
        before: null,
        actorId,
        courseId: 1,
        enrollmentId: 1,
        semesterId: 1,
        after: {
          name: 'Synthetic activity',
          criterionId: 1,
          isActive: true,
          dueDate: '2026-10-20',
          countsTowardGrade: true,
          includeInReport: true,
        },
      },
      {
        action: 'UPDATE',
        before: { dueDate: '2026-10-20', countsTowardGrade: true, includeInReport: true },
        after: { dueDate: '2026-10-30', countsTowardGrade: false, includeInReport: false },
      },
      { action: 'UPDATE', before: { isActive: true }, after: { isActive: false } },
      { action: 'UPDATE', before: { isActive: false }, after: { isActive: true } },
    ]);
    expect(JSON.stringify(events)).not.toContain('Private activity description');
  });

  it('records item transitions and keeps existing scheme references', async () => {
    const { items, schemes } = services();
    const item = await items.create({ name: 'Synthetic item' }, actorId);
    const id = item.idGradeItem;
    await schemes.create(
      {
        name: 'Item reference',
        details: [{ gradeItem: { idGradeItem: id }, percentage: 100, order: 1 }],
      },
      actorId,
    );
    await items.update(id, { name: 'Synthetic item' }, actorId);
    await items.update(id, { name: 'Synthetic item revised' }, actorId);
    await items.delete(id, actorId);
    await items.reactivate(id, actorId);
    expect(
      await evidence().find({
        where: { entityType: 'GRADE_ITEM', entityId: String(id) },
        order: { occurredAt: 'ASC' },
      }),
    ).toMatchObject([
      { actorId, action: 'CREATE', before: null, after: { name: 'Synthetic item' } },
      { before: { name: 'Synthetic item' }, after: { name: 'Synthetic item revised' } },
      { before: { isActive: true }, after: { isActive: false } },
      { before: { isActive: false }, after: { isActive: true } },
    ]);
  });

  it('captures a single logical rule transition without mutating existing grades', async () => {
    const { schemes } = services();
    const start = performance.now();
    const scheme = await schemes.create(dto('Synthetic weights'), actorId);
    const createMs = performance.now() - start;
    const id = scheme.idGradeScheme;
    const detailId = scheme.details[0].idGradeSchemeDetail;
    await database.source.query(
      'INSERT INTO grades(id_enrollment, id_grade_scheme_detail, score) VALUES (2, $1, 82)',
      [detailId],
    );
    const notes = database.source.getRepository(Grade);
    const beforeGrades = await notes.find();
    await schemes.update(id, dto('Synthetic weights'), actorId);
    const updateStart = performance.now();
    const updated = await schemes.update(id, dto('Synthetic weights', 70), actorId);
    const updateMs = performance.now() - updateStart;
    expect(updated?.details.map(({ idGradeSchemeDetail }) => idGradeSchemeDetail).sort()).toEqual(
      scheme.details.map(({ idGradeSchemeDetail }) => idGradeSchemeDetail).sort(),
    );
    const events = await evidence().find({
      where: { entityType: 'GRADE_SCHEME', entityId: String(id) },
      order: { occurredAt: 'ASC' },
    });
    expect(events).toMatchObject([
      { action: 'CREATE', before: null },
      {
        action: 'UPDATE',
        before: { criteria: [{ percentage: 60 }, { percentage: 40 }] },
        after: { criteria: [{ percentage: 70 }, { percentage: 30 }] },
      },
    ]);
    expect(await notes.find()).toEqual(beforeGrades);
    expect(await evidence().countBy({ entityType: 'GRADE' })).toBe(0);
    expect(JSON.stringify(events)).not.toContain('Private description fixture');
    const removed = {
      ...dto('Synthetic weights'),
      details: [{ gradeItem: { idGradeItem: attendanceGradeItemId }, percentage: 100, order: 1 }],
    };
    await expect(schemes.update(id, removed, actorId)).rejects.toMatchObject({ status: 409 });
    expect(await notes.find()).toEqual(beforeGrades);
    const keptDetailId = updated!.details.find(
      (detail) => detail.idGradeSchemeDetail !== detailId,
    )!.idGradeSchemeDetail;
    const removeSecond = {
      ...removed,
      details: [
        { ...removed.details[0], gradeItem: { idGradeItem: database.practicalGradeItemId } },
      ],
    };
    const activities = database.source.getRepository(Activity);
    const activity = await activities.save({
      name: 'Referenced audit criterion',
      dueDate: '2026-12-02',
      gradeSchemeDetail: { idGradeSchemeDetail: keptDetailId },
    });
    await activities.softDelete(activity.idActivity);
    await expect(schemes.update(id, removeSecond, actorId)).rejects.toMatchObject({ status: 409 });
    expect(
      await activities.findOne({ where: { idActivity: activity.idActivity }, withDeleted: true }),
    ).toMatchObject({ idActivity: activity.idActivity });
    const schemeEvents = { entityType: 'GRADE_SCHEME', entityId: String(id) } as const;
    expect(await evidence().countBy(schemeEvents)).toBe(events.length);
    await activities.delete(activity.idActivity);
    const withoutUnreferenced = await schemes.update(id, removeSecond, actorId);
    expect(withoutUnreferenced?.details).toMatchObject([
      { idGradeSchemeDetail: detailId, percentage: 100 },
    ]);
    expect(await evidence().countBy(schemeEvents)).toBe(events.length + 1);
    expect(await notes.find()).toEqual(beforeGrades);
    process.stdout.write(
      `AUDIT evaluation measurement ${JSON.stringify({ createMs, updateMs, criteria: 2 })}\n`,
    );
  });

  it('captures assistant context and archived criteria using one event per change', async () => {
    const { assistant, activities } = services();
    await activities.create(1, actorId, {
      name: 'Fixture to archive',
      gradeSchemeDetailId: 1,
      dueDate: '2026-10-20',
    });
    await assistant.update(actorId, 1, { ...dto('Assistant weights'), assistantPercentage: 20 });
    await assistant.update(actorId, 1, {
      ...dto('Assistant weights'),
      assistantPercentage: 25,
      details: [{ gradeItem: { idGradeItem: attendanceGradeItemId }, percentage: 100, order: 1 }],
      deactivateDetailIds: [1],
    });
    await assistant.delete(actorId, 1);
    await assistant.reactivate(actorId, 1);
    const events = await evidence().find({
      where: { entityType: 'GRADE_SCHEME', entityId: '1' },
      order: { occurredAt: 'ASC' },
    });
    expect(events).toHaveLength(4);
    expect(events[1]).toMatchObject({
      actorId,
      courseId: 1,
      semesterId: 1,
      enrollmentId: 1,
      before: { assistantPercentage: '20' },
      after: { assistantPercentage: '25' },
    });
    expect(events[1].after?.criteria).toContainEqual(
      expect.objectContaining({ detailId: 1, isActive: false }),
    );
    expect(events[2]).toMatchObject({ before: { isActive: true }, after: { isActive: false } });
    expect(events[3]).toMatchObject({ before: { isActive: false }, after: { isActive: true } });
  });

  async function rejectAudit<T>(
    entityType: 'ACTIVITY' | 'GRADE_ITEM' | 'GRADE_SCHEME' | 'COURSE_GRADE_SCHEME',
    write: () => Promise<T>,
  ) {
    await database.source.query(`ALTER TABLE audit_logs ADD CONSTRAINT evaluation_failure
      CHECK (entity_type <> '${entityType}') NOT VALID`);
    try {
      await expect(write()).rejects.toMatchObject({
        code: '23514',
        constraint: 'evaluation_failure',
      });
    } finally {
      await database.source.query('ALTER TABLE audit_logs DROP CONSTRAINT evaluation_failure');
    }
  }

  it('rolls back activity, catalogue, schema and assignment on a SQL audit failure', async () => {
    const { activities, items, schemes } = services();
    const source = database.source;
    const assistantScheme = await services().assistant.getMyScheme(actorId, 1, 1);
    const activeDetailId = assistantScheme!.details[0].idGradeSchemeDetail;
    await rejectAudit('ACTIVITY', () =>
      activities.create(1, actorId, {
        name: 'Rejected activity',
        gradeSchemeDetailId: activeDetailId,
        dueDate: '2026-10-20',
      }),
    );
    expect(await source.getRepository(Activity).existsBy({ name: 'Rejected activity' })).toBe(
      false,
    );
    await rejectAudit('GRADE_ITEM', () =>
      items.update(database.practicalGradeItemId, { name: 'Rejected item' }, actorId),
    );
    expect(
      await source
        .getRepository(GradeItem)
        .findOneByOrFail({ idGradeItem: database.practicalGradeItemId }),
    ).toMatchObject({ name: 'Prácticas' });
    const scheme = await schemes.create(dto('Rollback weights'), actorId);
    await rejectAudit('GRADE_SCHEME', () =>
      schemes.update(scheme.idGradeScheme, dto('Rejected weights', 70), actorId),
    );
    expect(await schemes.getOneById(scheme.idGradeScheme)).toMatchObject({
      name: 'Rollback weights',
    });
    await rejectAudit('COURSE_GRADE_SCHEME', () =>
      schemes.createForAssistant(1, actorId, dto('Rejected assignment')),
    );
    const course = await source
      .getRepository(Course)
      .findOneOrFail({ where: { idCourse: 1 }, relations: { gradeScheme: true } });
    expect(course.gradeScheme).toBeNull();
    expect(await source.getRepository(GradeScheme).existsBy({ name: 'Rejected assignment' })).toBe(
      false,
    );
    expect(await evidence().countBy({ entityType: 'COURSE_GRADE_SCHEME' })).toBe(0);
  });

  it('serializes competing course assignments and correlates the distinct facts', async () => {
    const { schemes } = services();
    const results = await Promise.allSettled([
      schemes.createForAssistant(1, actorId, dto('Concurrent assignment A')),
      schemes.createForAssistant(1, actorId, dto('Concurrent assignment B')),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual(['fulfilled', 'rejected']);
    const link = await evidence().findOneByOrFail({ entityType: 'COURSE_GRADE_SCHEME' });
    const scheme = await evidence().findOneByOrFail({
      entityType: 'GRADE_SCHEME',
      correlationId: link.correlationId!,
    });
    expect(link).toMatchObject({
      actorId,
      courseId: 1,
      before: { gradeSchemeId: null },
      after: { gradeSchemeId: Number(scheme.entityId) },
    });
  });

  it.each(['update', 'delete', 'reactivate/delete'] as const)(
    'uses the committed prior scheme state under concurrent %s',
    async (scenario) => {
      const { schemes } = services();
      const name = `Concurrent weights ${scenario}`;
      const { idGradeScheme } = await schemes.create(dto(name), actorId);
      const runner = database.source.createQueryRunner();
      try {
        if (scenario === 'reactivate/delete') await schemes.delete(idGradeScheme, actorId);
        await runner.startTransaction();
        const source = {
          transaction: (work: (manager: EntityManager) => Promise<unknown>) =>
            runner.manager.transaction(work),
        } as unknown as DataSource;
        const locked = services(runner.manager, source).schemes;
        if (scenario === 'reactivate/delete') {
          await locked.reactivate(idGradeScheme, actorId);
        } else {
          await locked.update(idGradeScheme, dto(name, 70), actorId);
        }
        const pending = (
          scenario === 'update'
            ? schemes.update(idGradeScheme, dto(name, 80), 2)
            : schemes.delete(idGradeScheme, 2)
        ).then(
          () => ({ success: true }),
          (error: unknown) => ({ error }),
        );
        try {
          const [{ pid }] = await runner.manager.query<{ pid: number }[]>(
            'SELECT pg_backend_pid() AS pid',
          );
          const deadline = performance.now() + 3000;
          let blocked = false;
          do {
            const [state] = await database.source.query<{ blocked: boolean }[]>(
              'SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))) AS blocked',
              [pid],
            );
            blocked = state.blocked;
            if (!blocked) await delay(15);
          } while (!blocked && performance.now() < deadline);
          expect(blocked).toBe(true);
          await runner.commitTransaction();
        } finally {
          if (runner.isTransactionActive) await runner.rollbackTransaction();
          await pending;
        }
        expect(await pending).not.toHaveProperty('error');
        const event = await evidence().findOneByOrFail({
          entityType: 'GRADE_SCHEME',
          entityId: String(idGradeScheme),
          actorId: 2,
        });
        const first = scenario === 'reactivate/delete' ? 60 : 70;
        const second = scenario === 'update' ? 80 : first;
        expect(event).toMatchObject({
          before: {
            isActive: true,
            criteria: [{ percentage: first }, { percentage: 100 - first }],
          },
          after: {
            isActive: scenario === 'update',
            criteria: [{ percentage: second }, { percentage: 100 - second }],
          },
        });
      } finally {
        if (runner.isTransactionActive) await runner.rollbackTransaction();
        await runner.release();
      }
    },
  );

  it('makes grading wait for a locked rule or activity and keeps both histories distinct', async () => {
    const { assistant, activities, grades } = services();
    const [{ id_enrollment: enrollmentId }] = await database.source.query<
      { id_enrollment: number }[]
    >(
      "INSERT INTO enrollments(id_user,id_course,id_semester,role) VALUES (1,2,1,'ASSISTANT') RETURNING id_enrollment",
    );
    const scheme = await assistant.create(
      actorId,
      2,
      { ...dto('Second assistant'), assistantPercentage: 20 },
      enrollmentId,
    );
    const detailId = scheme!.details.find(
      (detail) => detail.gradeItem.idGradeItem === database.practicalGradeItemId,
    )!.idGradeSchemeDetail;
    const activity = await activities.create(2, actorId, {
      name: 'Grade and rule race',
      gradeSchemeDetailId: detailId,
      dueDate: '2026-10-20',
    });
    const input = {
      enrollmentId: 4,
      gradeSchemeDetailId: detailId,
      activityId: activity.idActivity,
      score: 75,
    };
    for (const mutation of ['weights', 'activity'] as const) {
      const runner = database.source.createQueryRunner();
      try {
        await runner.startTransaction();
        const [{ pid }] = await runner.manager.query<{ pid: number }[]>(
          'SELECT pg_backend_pid() AS pid',
        );
        const source = {
          transaction: (work: (manager: EntityManager) => Promise<unknown>) =>
            runner.manager.transaction(work),
        } as unknown as DataSource;
        const writer = services(runner.manager, source);
        if (mutation === 'weights') {
          await writer.assistant.update(actorId, scheme!.idGradeScheme, {
            ...dto('Second assistant', 70),
            assistantPercentage: 20,
          });
        } else {
          await writer.activities.update(activity.idActivity, actorId, { dueDate: '2026-10-25' });
        }
        const manage = {
          idUser: actorId,
          roles: ['ASSISTANT'],
          permissions: ['grade.create', 'grade.update'],
        };
        const pending = (
          mutation === 'weights'
            ? grades.create(actorId, input)
            : grades.saveBulk(manage, enrollmentId, {
                grades: [{ ...input, score: 85 }],
              })
        ).then(
          () => ({ success: true }),
          (error: unknown) => ({ error }),
        );
        try {
          const end = performance.now() + 3000;
          let blocked = false;
          do {
            const [state] = await database.source.query<{ blocked: boolean }[]>(
              'SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE $1 = ANY(pg_blocking_pids(pid))) AS blocked',
              [pid],
            );
            blocked = state.blocked;
            if (!blocked) await delay(15);
          } while (!blocked && performance.now() < end);
          expect(blocked).toBe(true);
          await runner.commitTransaction();
        } finally {
          if (runner.isTransactionActive) await runner.rollbackTransaction();
          await pending;
        }
        expect(await pending).not.toHaveProperty('error');
      } finally {
        if (runner.isTransactionActive) await runner.rollbackTransaction();
        await runner.release();
      }
    }
    expect(
      await evidence().find({
        where: { entityType: 'GRADE', courseId: 2 },
        order: { occurredAt: 'ASC' },
      }),
    ).toMatchObject([
      { action: 'CREATE', before: null, after: { score: '75' } },
      { action: 'UPDATE', before: { score: '75' }, after: { score: '85' } },
    ]);
  });
});
