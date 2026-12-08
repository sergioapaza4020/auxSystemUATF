import { ConfigService } from '@nestjs/config';
import type { INestApplication } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import type { Server } from 'node:http';
import request from 'supertest';
import type { JsonObject } from 'src/dtos/bulk-operations/bulk-operation.dto';
import {
  BulkOperationStatus as Status,
  BulkOperationType as Type,
} from '@common/enums/bulk-operation';
import { PermissionsGuard } from '@core/guards/permissions/permissions.guard';
import { createValidationPipe } from '@core/pipes/validation.pipe';
import { CareerStudentImportController } from 'src/controllers/careers/career-student-import.controller';
import { EnrollmentImportController } from 'src/controllers/enrollments/enrollment-import.controller';
import { AuditLog } from 'src/entities/audit/audit-log.entity';
import { BulkOperation } from 'src/entities/bulk-operations/bulk-operation.entity';
import { BulkOperationRow } from 'src/entities/bulk-operations/bulk-operation-row.entity';
import { Career } from 'src/entities/careers/careers.entity';
import { Enrollment } from 'src/entities/enrollments/enrollments.entity';
import { User } from 'src/entities/users/users.entity';
import { createAcademicTestDatabase } from '../../../test/academic-postgres';
import { BulkOperationsService } from '../bulk-operations/bulk-operations.service';
import { CareerStudentImportService } from '../careers/career-student-import.service';
import { EnrollmentImportService } from '../enrollments/enrollment-import.service';
import { UserImportProcessor } from '../users/user-import-processor';

const pgBin = process.env.ATTENDANCE_TEST_PG_BIN;
(pgBin ? describe : describe.skip)('Administrative imports on disposable PostgreSQL', () => {
  let database: Awaited<ReturnType<typeof createAcademicTestDatabase>>;
  let bulk: BulkOperationsService;
  let worker: UserImportProcessor;
  let app: INestApplication;
  const actorId = 1;
  const client = () => request(app.getHttpServer() as Server);

  beforeAll(async () => {
    database = await createAcademicTestDatabase(pgBin!);
    const { source } = database;
    const target: { db: string; host: string; port: number }[] = await source.query(
      'SELECT current_database() AS db, host(inet_server_addr()) AS host, inet_server_port() AS port',
    );
    expect(target).toMatchObject([{ db: 'postgres', host: '127.0.0.1' }]);
    expect(target[0].port).toBeGreaterThan(0);
    await source.query("INSERT INTO roles(name) VALUES ('STUDENT')");
    await source.query(
      'INSERT INTO user_role ("usersIdUser","rolesIdRole") SELECT id_user,1 FROM users',
    );
    await source.query("UPDATE users SET ru = '10' || id_user");
    await source.query("INSERT INTO faculties(name) VALUES ('Synthetic import faculty')");
    await source.query("INSERT INTO careers(name,id_faculty) VALUES ('Synthetic import career',1)");
    bulk = new BulkOperationsService(
      source.getRepository(BulkOperation),
      source.getRepository(BulkOperationRow),
    );
    worker = new UserImportProcessor(
      source,
      new ConfigService({
        BULK_USER_IMPORT_BATCH_SIZE: '1',
        BULK_USER_IMPORT_BCRYPT_CONCURRENCY: '1',
      }),
    );
    const module = await Test.createTestingModule({
      controllers: [CareerStudentImportController, EnrollmentImportController],
      providers: [
        {
          provide: CareerStudentImportService,
          useValue: new CareerStudentImportService(source.getRepository(Career), bulk),
        },
        {
          provide: EnrollmentImportService,
          useValue: new EnrollmentImportService(source.getRepository(Enrollment), bulk),
        },
      ],
    }).compile();
    app = module.createNestApplication();
    app.use((req: Request, _res: Response, next: NextFunction) => {
      Object.assign(req, {
        user: {
          idUser: actorId,
          roles: req.headers['x-deny'] ? ['ADMIN'] : ['SUPERADMIN'],
          permissions: ['career.update', 'enrollment.create'],
        },
      });
      next();
    });
    app.useGlobalGuards(new PermissionsGuard(new Reflector()));
    app.useGlobalPipes(createValidationPipe());
    app.setGlobalPrefix('api');
    await app.init();
  }, 120000);

  afterAll(async () => {
    await app?.close();
    await database?.close();
  }, 45000);

  async function stage(type: Type, metadata: JsonObject, data: JsonObject[]) {
    const op = await bulk.create(
      { type, metadata },
      actorId,
      data.map((row, index) => ({
        rowNumber: index + 2,
        valid: true,
        data: row,
      })),
    );
    await bulk.update(op.idBulkOperation, actorId, { status: Status.READY });
    return op.idBulkOperation;
  }

  it('confirms a new enrollment over HTTP and cannot duplicate the evidence on replay', async () => {
    const op = await stage(Type.ENROLLMENT_IMPORT, { courseId: 2, semesterId: 1 }, [
      { studentId: 2, ru: '102', fullName: null, username: null, email: null, input: {} },
    ]);
    await client()
      .post('/api/enrollments/import')
      .set('x-deny', 'yes')
      .send({ operationId: op })
      .expect(403);
    const { source } = database;
    await source.query(
      "ALTER TABLE audit_logs ADD CONSTRAINT import_audit_failure CHECK (entity_type <> 'ENROLLMENT') NOT VALID",
    );
    try {
      await client().post('/api/enrollments/import').send({ operationId: op }).expect(500);
      expect((await bulk.getById(op, actorId)).status).toBe(Status.READY);
      expect(
        await source
          .getRepository(Enrollment)
          .countBy({ user: { idUser: 2 }, course: { idCourse: 2 } }),
      ).toBe(0);
    } finally {
      await source.query('ALTER TABLE audit_logs DROP CONSTRAINT import_audit_failure');
    }
    await client().post('/api/enrollments/import').send({ operationId: op }).expect(201);
    await client().post('/api/enrollments/import').send({ operationId: op }).expect(201);
    const events = await database.source.getRepository(AuditLog).findBy({ operationId: op });
    expect(events).toHaveLength(2);
    expect(events.find((event) => event.entityType === 'ENROLLMENT')).toMatchObject({
      actorId,
      courseId: 2,
      semesterId: 1,
      before: null,
      after: { userId: 2, academicRole: 'STUDENT' },
    });
  });

  it('rolls back career assignment on evidence failure and then commits the effective move over HTTP', async () => {
    const op = await stage(Type.CAREER_STUDENT_IMPORT, { careerId: 1 }, [
      { studentId: 3, ru: '103', fullName: null, username: null, email: null, currentCareer: null },
    ]);
    const { source } = database;
    await source.query(
      "ALTER TABLE audit_logs ADD CONSTRAINT import_audit_failure CHECK (entity_type <> 'USER' OR action <> 'UPDATE') NOT VALID",
    );
    try {
      await client().post('/api/careers/1/students/import').send({ operationId: op }).expect(500);
      expect((await bulk.getById(op, actorId)).status).toBe(Status.READY);
      const student = await source
        .getRepository(User)
        .findOneOrFail({ where: { idUser: 3 }, relations: { careers: true } });
      expect(student.careers).toBeNull();
    } finally {
      await source.query('ALTER TABLE audit_logs DROP CONSTRAINT import_audit_failure');
    }
    await client().post('/api/careers/1/students/import').send({ operationId: op }).expect(201);
    const events = await source.getRepository(AuditLog).findBy({ operationId: op });
    expect(events).toHaveLength(2);
    expect(events.find((event) => event.entityType === 'USER')).toMatchObject({
      actorId,
      before: { careerId: null },
      after: { careerId: 1 },
    });
  });

  it('retains the first worker commit and resumes the second batch without duplicating evidence', async () => {
    const started = performance.now();
    const op = await stage(
      Type.USER_IMPORT,
      { roleName: 'STUDENT' },
      [1, 2].map((index) => ({
        name: 'Synthetic',
        lastname: 'Import',
        ci: `fixture-ci-${index}`,
        ru: `fixture-ru-${index}`,
        email: `worker-${index}@example.test`,
        username: `fixture-ru-${index}`,
      })),
    );
    await bulk.update(op, actorId, { status: Status.IMPORTING });
    const { source } = database;
    const audit = source.getRepository(AuditLog);
    await source.query(
      "ALTER TABLE audit_logs ADD CONSTRAINT import_audit_failure CHECK (metadata->>'batchFirstRow' IS DISTINCT FROM '3') NOT VALID",
    );
    try {
      await expect(worker.process(op)).rejects.toThrow('import_audit_failure');
      expect(await audit.countBy({ operationId: op })).toBe(2);
      expect(await bulk.getById(op, actorId)).toMatchObject({
        status: Status.IMPORTING,
        processedRows: 1,
      });
      expect(await source.getRepository(User).countBy({ username: 'fixture-ru-2' })).toBe(0);
    } finally {
      await source.query('ALTER TABLE audit_logs DROP CONSTRAINT import_audit_failure');
    }
    await Promise.all([worker.process(op), worker.process(op)]);
    await worker.process(op);
    const events = await audit.findBy({ operationId: op });
    expect(events).toHaveLength(5);
    for (const event of events)
      expect(event).toMatchObject({ actorId, executorId: 'USER_IMPORT_WORKER', correlationId: op });
    expect(events.find((event) => event.after?.status === 'COMPLETED')?.after).toEqual({
      status: Status.COMPLETED,
      total: 2,
      processed: 2,
      failed: 0,
    });
    expect(JSON.stringify(events)).not.toContain('fixture-ci-');
    process.stdout.write(`AUDIT import partial retry ms ${Math.round(performance.now() - started)}
`);
  });
  it('summarizes a failed durable operation without inventing changes for pending rows', async () => {
    const op = await stage(Type.USER_IMPORT, { roleName: 'STUDENT' }, [
      {
        name: 'Synthetic',
        lastname: 'Pending',
        ci: 'pending-ci',
        ru: 'pending-ru',
        email: 'pending@example.test',
        username: 'pending-ru',
      },
    ]);
    await bulk.update(op, actorId, { status: Status.IMPORTING });
    await worker.markFailed(op);
    await worker.markFailed(op);
    const events = await database.source.getRepository(AuditLog).findBy({ operationId: op });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      entityType: 'BULK_IMPORT',
      actorId,
      after: { status: 'FAILED', total: 1, processed: 0, failed: 0 },
    });
  });
});
