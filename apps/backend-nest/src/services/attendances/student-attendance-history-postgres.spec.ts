import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Reflector } from '@nestjs/core';
import type { Server } from 'node:http';
import type { Request, Response, NextFunction } from 'express';
import request from 'supertest';
import { createAcademicTestDatabase } from '../../../test/academic-postgres';
import { AttendancesService } from './attendances.service';
import { AttendancesController } from 'src/controllers/attendances/attendances.controller';
import { Attendance } from 'src/entities/attendance/attendance.entity';
import { AttendanceSession } from 'src/entities/attendance/attendance-session.entity';
import { Enrollment } from 'src/entities/enrollments/enrollments.entity';
import { AttendanceSessionMode as Mode } from '@common/enums/attendanceSessionMode';
import { AttendanceRegistrationMethod as Method } from '@common/enums/attendanceRegistrationMethod';
import { AttendanceStatus as Status } from '@common/enums/attendanceStatus';
import { attendanceAcademicDate } from '@common/utils/attendance-session-policy';
import { PermissionsGuard } from '@core/guards/permissions/permissions.guard';
import { createValidationPipe } from '@core/pipes/validation.pipe';
import { ResponseInterceptor } from '@core/interceptors/response/response.interceptor';

const pgBin = process.env.ATTENDANCE_TEST_PG_BIN;
(pgBin ? describe : describe.skip)(
  'Student history and existing combined manual policy on isolated PostgreSQL',
  () => {
    let database: Awaited<ReturnType<typeof createAcademicTestDatabase>>;
    let api: AttendancesService;
    let app: INestApplication<Server>;
    let combined: number;
    let missing: number;
    let who = 2;
    let permissions = ['enrollment.get-my-enrollment'];
    const today = () => attendanceAcademicDate(new Date());
    beforeAll(async () => {
      database = await createAcademicTestDatabase(pgBin!);
      const source = database.source;
      api = new AttendancesService(
        source.getRepository(AttendanceSession),
        source.getRepository(Attendance),
        source.getRepository(Enrollment),
      );
      for (const mode of [Mode.MANUAL, Mode.GEOLOCATION, Mode.QR, Mode.GEOLOCATION_QR]) {
        const created = await api.createSession(1, { enrollmentId: 1, date: today(), mode });
        const id = created.idAttendanceSession;
        if (mode !== Mode.MANUAL) {
          const window = {
            startsAt: new Date(Date.now() - 60000).toISOString(),
            endsAt: new Date(Date.now() + 600000).toISOString(),
          };
          if (mode === Mode.QR) await api.configureQr(1, id, window);
          else
            await api.configureGeolocation(1, id, {
              ...window,
              latitude: -19.57,
              longitude: -65.75,
              radiusMeters: 100,
              maximumAcceptedAccuracy: 50,
            });
          await api.activateSession(1, id, true);
        }
        if (mode === Mode.GEOLOCATION_QR) {
          combined = id;
          await api.saveAttendances(1, id, {
            attendances: [
              {
                enrollmentId: 2,
                status: Status.PRESENT,
                observation: 'Teléfono incompatible verificado en aula',
              },
            ],
          });
        } else {
          await source.getRepository(Attendance).save({
            attendanceSession: { idAttendanceSession: id },
            enrollment: { idEnrollment: 2 },
            status: Status.PRESENT,
            registrationMethod: mode as unknown as Method,
            markedAt: new Date(),
            markedBy: { idUser: 2 },
            accuracy: mode === Mode.GEOLOCATION ? '10.00' : null,
            distanceMeters: mode === Mode.GEOLOCATION ? '0.00' : null,
            observation: 'Reserved instructor note',
          });
        }
        if (mode !== Mode.MANUAL) await api.closeSession(1, id);
      }
      missing = (await api.createSession(1, { enrollmentId: 1, date: today() }))
        .idAttendanceSession;
      const fixture = await Test.createTestingModule({
        controllers: [AttendancesController],
        providers: [{ provide: AttendancesService, useValue: api }],
      }).compile();
      app = fixture.createNestApplication();
      app.setGlobalPrefix('api');
      app.use((req: Request, _res: Response, next: NextFunction) => {
        Object.assign(req, { user: { idUser: who, roles: ['STUDENT'], permissions } });
        next();
      });
      app.useGlobalGuards(new PermissionsGuard(new Reflector()));
      app.useGlobalPipes(createValidationPipe());
      app.useGlobalInterceptors(new ResponseInterceptor());
      await app.init();
    }, 120000);
    afterAll(async () => {
      await app?.close();
      await database?.close();
    }, 45000);
    beforeEach(() => {
      who = 2;
      permissions = ['enrollment.get-my-enrollment'];
    });
    it('reads all modes and a manual mark in a combined session without exposing its justification', async () => {
      const result = await api.getMyAttendanceHistory(2, 2);
      expect(new Set(result.data.map((row) => row.mode))).toEqual(new Set(Object.values(Mode)));
      expect(result.data.find((row) => row.idAttendanceSession === combined)).toMatchObject({
        mode: Mode.GEOLOCATION_QR,
        registrationMethod: Method.MANUAL,
        status: Status.PRESENT,
        hasRecord: true,
      });
      expect(JSON.stringify(result)).not.toMatch(
        /latitude|longitude|accuracy|distanceMeters|observation|markedBy|token|Reserved/,
      );
      await request(app.getHttpServer())
        .get('/api/attendances/student/my/2/history')
        .expect(200)
        .expect((response) => {
          expect(response.body).toMatchObject({
            status: true,
            meta: { page: 1, total: 5 },
          });
          expect(Array.isArray((response.body as { data: unknown }).data)).toBe(true);
        });
    });
    it('distinguishes a missing record from an explicit ABSENT and preserves read-only data', async () => {
      const before: unknown = await database.source.query(
        'SELECT * FROM attendances ORDER BY id_attendance',
      );
      const history = await api.getMyAttendanceHistory(2, 2, { status: Status.ABSENT });
      expect(history.data.find((row) => row.idAttendanceSession === missing)).toMatchObject({
        status: null,
        hasRecord: false,
        isImplicitAbsence: true,
        registrationMethod: null,
      });
      expect(
        await database.source.query('SELECT * FROM attendances ORDER BY id_attendance'),
      ).toEqual(before);
      // Legacy MANUAL save represents absence by removing the mark; explicit persisted
      // ABSENT rows also exist (imports/combined contingencies). Model that persisted case.
      await database.source.getRepository(Attendance).save({
        attendanceSession: { idAttendanceSession: missing },
        enrollment: { idEnrollment: 2 },
        status: Status.ABSENT,
        registrationMethod: Method.MANUAL,
        markedAt: new Date(),
      });
      expect(
        (await api.getMyAttendanceHistory(2, 2)).data.find(
          (row) => row.idAttendanceSession === missing,
        ),
      ).toMatchObject({
        status: Status.ABSENT,
        hasRecord: true,
        isImplicitAbsence: false,
        registrationMethod: Method.MANUAL,
      });
    });
    it('supports stable pagination, date, status, mode and method filters', async () => {
      const first = await api.getMyAttendanceHistory(2, 2, { page: 1, limit: 2 });
      const second = await api.getMyAttendanceHistory(2, 2, { page: 2, limit: 2 });
      expect(first.meta).toMatchObject({ total: 5, totalPages: 3 });
      expect(
        second.data.every(
          (row) => !first.data.some((item) => item.idAttendanceSession === row.idAttendanceSession),
        ),
      ).toBe(true);
      expect(
        (
          await api.getMyAttendanceHistory(2, 2, {
            mode: Mode.GEOLOCATION_QR,
            method: Method.MANUAL,
            status: Status.PRESENT,
            from: today(),
            to: today(),
          })
        ).data,
      ).toHaveLength(1);
      await expect(api.getMyAttendanceHistory(2, 2, { from: '2026-02-30' })).rejects.toThrow();
      await request(app.getHttpServer())
        .get('/api/attendances/student/my/2/history?page=0')
        .expect(400);
      await request(app.getHttpServer())
        .get('/api/attendances/student/my/2/history?from=2026-02-30')
        .expect(400);
    });
    it('rejects foreign enrollment and missing permission while isolating other courses and students', async () => {
      await request(app.getHttpServer()).get('/api/attendances/student/my/3/history').expect(403);
      permissions = [];
      await request(app.getHttpServer()).get('/api/attendances/student/my/2/history').expect(403);
      expect((await api.getMyAttendanceHistory(4, 4)).data).toEqual([]);
      expect(
        (await api.getMyAttendanceHistory(3, 3)).data.every((row) => row.status === null),
      ).toBe(true);
    });
    it('keeps manual overrides authorized, audited, unique and unavailable to a student', async () => {
      permissions = ['attendance.save'];
      await request(app.getHttpServer())
        .post(`/api/attendances/sessions/${combined}`)
        .send({
          attendances: [
            {
              enrollmentId: 3,
              status: 'PRESENT',
              observation: 'Dispositivo no disponible en aula',
            },
          ],
        })
        .expect(403);
      await expect(
        api.saveAttendances(2, combined, {
          attendances: [
            {
              enrollmentId: 3,
              status: Status.PRESENT,
              observation: 'Dispositivo no disponible en aula',
            },
          ],
        }),
      ).rejects.toThrow();
      await api.saveAttendances(1, combined, {
        attendances: [
          {
            enrollmentId: 2,
            status: Status.EXCUSED,
            observation: 'Permiso académico presencial confirmado',
          },
        ],
      });
      const history = await api.getMyAttendanceHistory(2, 2);
      expect(history.data.find((row) => row.idAttendanceSession === combined)).toMatchObject({
        mode: Mode.GEOLOCATION_QR,
        registrationMethod: Method.MANUAL,
        status: Status.EXCUSED,
      });
      expect(
        await database.source.getRepository(Attendance).countBy({
          attendanceSession: { idAttendanceSession: combined },
          enrollment: { idEnrollment: 2 },
        }),
      ).toBe(1);
      expect((await api.getAttendanceAudit(1, combined, {})).meta.total).toBe(2);
    });
    it('includes multiple responsible assistants without crossing the student semester', async () => {
      const source = database.source;
      await source.query(
        "INSERT INTO users(id_user,email,username,password,name,lastname,ci) VALUES(1000,'history@test.invalid','history-fixture','unused','Synthetic','Fixture','history-fixture')",
      );
      await source.query(
        "INSERT INTO semesters(id_semester,year,semester_number,start_date,end_date) VALUES(1000,2025,'I','2025-01-01','2025-06-30')",
      );
      await source.query(
        "INSERT INTO enrollments(id_enrollment,id_user,id_course,id_semester,role) VALUES(1000,1000,1,1,'ASSISTANT'),(1001,1000,1,1000,'ASSISTANT')",
      );
      const repository = source.getRepository(AttendanceSession);
      const included = await repository.save({
        assistantEnrollment: { idEnrollment: 1000 },
        date: today() as unknown as Date,
        mode: Mode.MANUAL,
      });
      const excluded = await repository.save({
        assistantEnrollment: { idEnrollment: 1001 },
        date: today() as unknown as Date,
        mode: Mode.MANUAL,
      });
      const history = await api.getMyAttendanceHistory(2, 2);
      expect(
        history.data.some((row) => row.idAttendanceSession === included.idAttendanceSession),
      ).toBe(true);
      expect(
        history.data.some((row) => row.idAttendanceSession === excluded.idAttendanceSession),
      ).toBe(false);
    });
  },
);
