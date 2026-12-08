import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import type { NextFunction, Request, Response } from 'express';
import type { Server } from 'node:http';
import request from 'supertest';
import { AcademicScopeController } from 'src/controllers/academic-scope/academic-scope.controller';
import { createValidationPipe } from '@core/pipes/validation.pipe';
import type { JwtPayload } from '@common/types/jwt-payload.type';
import { PermissionsGuard } from '@core/guards/permissions/permissions.guard';
import { academicReadPermission } from '@common/utils/academic-role-scope';
import { createSeedTestDatabase } from '../../../test/seeders-postgres';
import { CoursesService } from '../courses/courses.service';
import { AuditService } from '../audit/audit.service';
import { SessionsService } from '../sessions/sessions.service';
import { EnrollmentsService } from '../enrollments/enrollments.service';
import type { UsersService } from '../users/users.service';
import type { SemestersService } from '../semesters/semesters.service';
import { Enrollment } from '../../entities/enrollments/enrollments.entity';
import { UserSession } from '../../entities/user-sessions/user-sessions.entity';
import { Course } from '../../entities/courses/courses.entity';
import { AcademicRecords, AcademicScopeService } from './academic-scope.service';

function actor(idUser: number, ...roles: string[]): JwtPayload {
  return {
    idUser,
    idSession: 1,
    roles,
    permissions: [academicReadPermission],
    username: '',
    email: '',
  };
}

describe('Scoped permission policy', () => {
  function can(user: JwtPayload, permission: string) {
    const reflector = new Reflector();
    jest.spyOn(reflector, 'get').mockReturnValue([permission]);
    const context = {
      getHandler: () => undefined,
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    } as unknown as ExecutionContext;
    return () => new PermissionsGuard(reflector).canActivate(context);
  }

  it.each(['ADMIN', 'TEACHER', 'DIRECTOR', 'DEAN'])(
    'rejects old global or write grants for %s',
    (role) => {
      const user = {
        ...actor(1, role),
        permissions: ['sessions.revoke-one', 'role.update', 'attendance.save'],
      };
      for (const permission of user.permissions)
        expect(can(user, permission)).toThrow(ForbiddenException);
    },
  );

  it.each(['CUSTOM', 'STUDENT', 'ASSISTANT', 'TEACHER', 'DIRECTOR', 'DEAN'])(
    'does not let %s use a scoped management grant as a global operation',
    (role) => {
      const permissions = [
        'academic-scope.manage-course',
        'academic-scope.manage-enrollment',
        'academic-scope.manage-member',
        'academic-scope.revoke-session',
        'academic-scope.assign-admin',
      ];
      const user = { ...actor(2, role), permissions };
      for (const permission of permissions)
        expect(can(user, permission)).toThrow(ForbiddenException);
    },
  );

  it('keeps SUPERADMIN and the owner flows for students and assistants', () => {
    expect(can(actor(1, 'SUPERADMIN'), 'user.assign-roles')()).toBe(true);
    expect(
      can(
        { ...actor(2, 'DEAN', 'STUDENT'), permissions: ['attendance.qr.check-in'] },
        'attendance.qr.check-in',
      )(),
    ).toBe(true);
    expect(
      can(
        { ...actor(3, 'DIRECTOR', 'ASSISTANT'), permissions: ['attendance.save'] },
        'attendance.save',
      )(),
    ).toBe(true);
    expect(
      can(
        { ...actor(4, 'ADMIN', 'ASSISTANT'), permissions: ['grade-scheme.update'] },
        'grade-scheme.update',
      ),
    ).toThrow(ForbiddenException);
    expect(can({ ...actor(5, 'TEACHER'), permissions: [] }, academicReadPermission)).toThrow(
      ForbiddenException,
    );
  });
});

const pgBin = process.env.MIGRATION_TEST_PG_BIN;
(pgBin ? describe : describe.skip)('Academic scope on disposable PostgreSQL', () => {
  let database: Awaited<ReturnType<typeof createSeedTestDatabase>>;
  let scope: AcademicScopeService;

  beforeAll(async () => {
    database = await createSeedTestDatabase(pgBin!);
    const { source } = database;
    await source.runMigrations({ transaction: 'each' });
    scope = new AcademicScopeService(
      source,
      new CoursesService(source.getRepository(Course)),
      new AuditService(),
    );
    await source.query(`
      INSERT INTO users(email,username,password,name,lastname,ci)
      SELECT 'scope-'||n||'@test.invalid','scope-'||n,'unused','Ficticio','Persona '||n,'scope-'||n
      FROM generate_series(1,12)n;
      INSERT INTO faculties(name,id_user_director) VALUES ('Facultad A',5),('Facultad B',6);
      INSERT INTO careers(name,id_faculty,id_director) VALUES ('Carrera A',1,3),('Carrera B',1,4),('Carrera C',2,NULL);
      INSERT INTO courses(name,code,"group") VALUES ('Materia A', 'A', 1),('Materia B','B',2),('Materia C','C',1),('Compartida','X',1);
      INSERT INTO career_courses("careersIdCareer","coursesIdCourse") VALUES (1,1),(2,2),(3,3),(1,4),(3,4);
      INSERT INTO user_courses(id_user,id_course,"relationType") VALUES (1,1,'TEACHER'),(2,2,'TEACHER'),(1,3,'STUDENT');
      INSERT INTO roles(name) VALUES ('ADMIN'),('STUDENT') ON CONFLICT (name) DO NOTHING;
      INSERT INTO user_role("usersIdUser","rolesIdRole")
        SELECT id_user,id_role FROM users CROSS JOIN roles WHERE id_user IN (7,8) AND roles.name='ADMIN';
      INSERT INTO user_role("usersIdUser","rolesIdRole")
        SELECT id_user,id_role FROM users CROSS JOIN roles WHERE id_user IN (9,10) AND roles.name='STUDENT';
      INSERT INTO user_sessions (id_user,refresh_token,expires_at) VALUES
        (9,'synthetic-1','2027-06-01'),(10,'synthetic-2','2027-06-01'),(7,'synthetic-3','2027-06-01');
      UPDATE users SET careers=CASE id_user WHEN 9 THEN 1 WHEN 10 THEN 3 WHEN 11 THEN 1 END WHERE id_user IN (9,10,11);
      INSERT INTO semesters(year,semester_number,start_date,end_date) VALUES(2026,'II','2026-07-01','2026-12-31');
      INSERT INTO enrollments(id_user,id_course,id_semester,role)
       VALUES (9,4,1,'STUDENT'),(10,4,1,'STUDENT'),(11,4,1,'ASSISTANT'),(2,4,1,'TEACHER');
      INSERT INTO grade_schemes (name,id_assistant_enrollment,assistant_percentage) VALUES ('Esquema ficticio',3,20);
      WITH item AS (INSERT INTO grade_items(name) VALUES ('Criterio ficticio') RETURNING id_grade_item)
      INSERT INTO grade_scheme_details(id_grade_scheme,id_grade_item,percentage,"order")
        SELECT 1,id_grade_item,100,1 FROM item;
      INSERT INTO grades(id_enrollment,id_grade_scheme_detail,score) VALUES (1,1,90),(2,1,70);
      INSERT INTO attendance_sessions (id_assistant_enrollment, date) VALUES (3,'2026-08-01');
      INSERT INTO attendances (id_attendance_session,id_enrollment,status) VALUES (1,1,'PRESENT'),(1,2,'ABSENT');
      INSERT INTO academic_report_drafts (id_enrollment,id_assistant,id_course,id_semester,course_group,data)
        VALUES (3,11,4,1,1,'{"fields":{},"classes":{}}');
    `);
    await scope.assignAdminCareer(actor(12, 'SUPERADMIN'), 7, 1);
  }, 120000);

  afterAll(async () => database?.close());

  async function codes(user: JwtPayload) {
    return (await scope.courses(user, {})).data.map(({ code }) => code);
  }

  it('keeps the migrated academic scope in sync with TypeORM metadata', async () => {
    const { upQueries } = await database.source.driver.createSchemaBuilder().log();
    expect(upQueries.map(({ query }) => query)).toEqual([]);
  });

  it('applies both permission and resource scope through the HTTP controllers', async () => {
    const module = await Test.createTestingModule({
      controllers: [AcademicScopeController],
      providers: [{ provide: AcademicScopeService, useValue: scope }],
    }).compile();
    const app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.use((req: Request, _response: Response, next: NextFunction) => {
      Object.assign(req, { user: actor(1, 'TEACHER') });
      next();
    });
    app.useGlobalPipes(createValidationPipe());
    app.useGlobalGuards(new PermissionsGuard(new Reflector()));
    try {
      await app.init();
      const api = request(app.getHttpServer() as Server);
      await api
        .get('/api/academic-scope/courses/1')
        .expect(200, { idCourse: 1, code: 'A', name: 'Materia A', group: 1 });
      await api.get('/api/academic-scope/courses/2').expect(404);
      await api.get('/api/academic-scope/courses/2/attendance').expect(404);
      await api.patch('/api/academic-scope/courses/1').send({ group: 4 }).expect(403);
    } finally {
      await app.close();
    }
  });

  it('keeps teacher assignment distinct from student assignment and respects each parallel', async () => {
    expect(await codes(actor(1, 'TEACHER'))).toEqual(['A']);
    expect(await codes(actor(2, 'TEACHER'))).toEqual(['B', 'X']);
    await expect(scope.course(actor(1, 'TEACHER'), 2)).rejects.toBeInstanceOf(NotFoundException);
    expect(await codes(actor(12, 'TEACHER'))).toEqual([]);
  });

  it('limits the director, dean and multi-role reads and keeps shared course rosters scoped', async () => {
    expect(await codes(actor(3, 'DIRECTOR'))).toEqual(['A', 'X']);
    expect(await codes(actor(5, 'DEAN'))).toEqual(['A', 'B', 'X']);
    expect(await codes(actor(6, 'DEAN'))).toEqual(['C', 'X']);
    expect(await codes(actor(1, 'TEACHER', 'DEAN'))).toEqual(['A']);
    expect(await codes(actor(5, 'TEACHER', 'DEAN'))).toEqual(['A', 'B', 'X']);
    expect(await codes(actor(6, 'SUPERADMIN'))).toEqual(['A', 'B', 'C', 'X']);
    const response = await scope.records(actor(3, 'DIRECTOR'), 4, AcademicRecords.Enrollments, {
      limit: 1,
    });
    expect(response.meta.total).toBe(2);
    expect(response.data).toEqual([
      {
        idEnrollment: 1,
        role: 'STUDENT',
        user: { idUser: 9, name: 'Ficticio', lastname: 'Persona 9' },
        semester: { idSemester: 1, year: 2026, period: 'II' },
      },
    ]);
    for (const kind of Object.values(AcademicRecords))
      await expect(scope.records(actor(3, 'DIRECTOR'), 3, kind, {})).rejects.toBeInstanceOf(
        NotFoundException,
      );
    expect(
      (await scope.courses(actor(5, 'DEAN'), { search: 'Materia', limit: 1 })).meta.total,
    ).toBe(2);
  });

  it('filters academic records separately and does not expose private fields', async () => {
    expect(
      (await scope.records(actor(3, 'DIRECTOR'), 4, AcademicRecords.Attendance, {})).data,
    ).toEqual([expect.objectContaining({ status: 'PRESENT' })]);
    const grades = await scope.records(actor(3, 'DIRECTOR'), 4, AcademicRecords.Grades, {});
    expect(grades.data).toEqual([expect.objectContaining({ score: '90.00' })]);
    const reports = await scope.records(actor(3, 'DIRECTOR'), 4, AcademicRecords.Reports, {});
    expect(reports.data).toEqual([expect.objectContaining({ enrollmentId: 3, version: 1 })]);
    expect(reports.data[0]).not.toHaveProperty('data');
    expect((await scope.records(actor(6, 'DEAN'), 4, AcademicRecords.Reports, {})).data).toEqual(
      [],
    );
    expect(
      (await scope.records(actor(2, 'TEACHER'), 4, AcademicRecords.Enrollments, {})).meta.total,
    ).toBe(3);
    await expect(scope.assignAdminCareer(actor(7, 'ADMIN'), 8, 3)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('allows administrative session revocation only for a non-privileged member in the same career', async () => {
    const repository = database.source.getRepository(UserSession);
    const sessions = new SessionsService(repository);
    const administrator = actor(7, 'ADMIN');
    await expect(
      sessions.revokeSessionById(2, administrator, administrator),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      sessions.revokeSessionById(3, administrator, administrator),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(await sessions.revokeSessionById(1, administrator, administrator)).toMatchObject({
      isActive: false,
    });
    expect(await repository.findOneByOrFail({ idSession: 2 })).toMatchObject({ isActive: true });
  });

  it('permits soft deactivation of a local enrollment and refuses a foreign one on the same shared course', async () => {
    const repository = database.source.getRepository(Enrollment);
    const service = new EnrollmentsService(
      repository,
      {} as UsersService,
      {} as SemestersService,
      new CoursesService(database.source.getRepository(Course)),
    );
    const administrator = actor(7, 'ADMIN');

    await expect(service.delete(2, 7, administrator)).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.delete(1, 7, administrator)).resolves.toMatchObject({ isActive: false });
    expect(await repository.findOneByOrFail({ idEnrollment: 2 })).toMatchObject({ isActive: true });
  });

  it('requires an explicit admin assignment and refuses writes to foreign or shared courses', async () => {
    expect(await codes(actor(7, 'ADMIN'))).toEqual(['A', 'X']);
    expect(await codes(actor(8, 'ADMIN'))).toEqual([]);
    const dto = { name: 'Materia nueva', code: 'NEW', group: 1 };
    await expect(scope.createCourse(actor(8, 'ADMIN'), dto)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(scope.createCourse(actor(5, 'DEAN'), dto)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    await expect(scope.updateCourse(actor(7, 'ADMIN'), 3, dto)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(scope.updateCourse(actor(7, 'ADMIN', 'DEAN'), 4, dto)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(await scope.updateCourse(actor(7, 'ADMIN'), 1, { group: 2 })).toMatchObject({
      group: 2,
    });
    const created = await scope.createCourse(actor(7, 'ADMIN'), dto);
    expect(await scope.course(actor(3, 'DIRECTOR'), created.idCourse)).toMatchObject({
      code: 'NEW',
    });
    await expect(scope.course(actor(6, 'DEAN'), created.idCourse)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
