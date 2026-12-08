import { AuditService } from 'src/services/audit/audit.service';
import type { Server } from 'node:http';
import { execFile } from 'node:child_process';
import fs, { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import type { INestApplication } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import type { NextFunction, Request, Response } from 'express';
import request from 'supertest';
import JSZip from 'jszip';
import { parseXml, word } from 'src/core/reports/docx-xml';
import { createSeedTestDatabase } from '../../../test/seeders-postgres';
import { PermissionsGuard } from '@core/guards/permissions/permissions.guard';
import { JwtAuthGuard } from '@core/guards/auth/auth.guard';
import { JwtStrategy } from '@core/strategies/jwt/jwt.strategy';
import { httpCorsOptions } from '@core/config/http-cors.config';
import { createValidationPipe } from '@core/pipes/validation.pipe';
import { ResponseInterceptor } from '@core/interceptors/response/response.interceptor';
import { HttpExceptionFilter } from '@core/filters/http-exception/http-exception.filter';
import { ReportsController } from 'src/controllers/reports/reports.controller';
import { DocumentTemplateError } from 'src/core/reports/document-contract';
import { DocumentTemplateService } from 'src/core/reports/document-template.service';
import { AcademicReportDrafts1796140800000 } from 'src/database/migrations/1796140800000-AcademicReportDrafts';
import { AcademicReportDraft } from 'src/entities/reports/academic-report-draft.entity';
import { Enrollment } from 'src/entities/enrollments/enrollments.entity';
import { Attendance } from 'src/entities/attendance/attendance.entity';
import { AttendanceSession } from 'src/entities/attendance/attendance-session.entity';
import { Grade } from 'src/entities/grades/grades.entity';
import { UserSession } from 'src/entities/user-sessions/user-sessions.entity';
import { EnrollmentsService } from '../enrollments/enrollments.service';
import { UsersService } from '../users/users.service';
import { SemestersService } from '../semesters/semesters.service';
import { Career } from 'src/entities/careers/careers.entity';
import { CareersService } from '../careers/careers.service';
import { CoursesService } from '../courses/courses.service';
import { AttendancesService } from '../attendances/attendances.service';
import { SessionsService } from '../sessions/sessions.service';
import {
  REPORT_ATTENDANCE_PERMISSION,
  REPORT_PERMISSION,
  ReportContextService,
} from './report-context.service';
import { ReportsService } from './reports.service';
import { ReportDocumentMapper } from './report-document-mapper';
import { ReportDocumentService } from './report-document.service';

const pgBin = process.env.REPORT_TEST_PG_BIN;
const browserOutput = process.env.REPORT3_BROWSER_OUTPUT;

(pgBin ? describe : describe.skip)('REPORT-1 in isolated PostgreSQL', () => {
  let database: Awaited<ReturnType<typeof createSeedTestDatabase>>;
  let app: INestApplication<Server>;
  const url = '/api/reports/contexts';
  const first = '1:1:1:1:1';
  const permissions = [REPORT_PERMISSION, REPORT_ATTENDANCE_PERMISSION, 'grade.get-by-enrollment'];
  const secret = 'synthetic-report-test-secret';
  const jwt = new JwtService();
  const token = (permissions: string[]) =>
    jwt.sign(
      { idUser: 1, idSession: 1, roles: ['ASSISTANT'], permissions },
      { secret, expiresIn: 600 },
    );

  beforeAll(async () => {
    jest.replaceProperty(process, 'env', { ...process.env, JWT_ACCESS_SECRET: secret });
    database = await createSeedTestDatabase(pgBin!);
    const source = database.source;
    const later = source.migrations.filter(
      ({ constructor }) => Number(constructor.name.slice(-13)) > 1796140800000,
    );
    for (const item of later) source.migrations.splice(source.migrations.indexOf(item), 1);
    const applied = await source.runMigrations({ transaction: 'each' });
    expect(applied.at(-1)?.name).toBe(AcademicReportDrafts1796140800000.name);
    await source.undoLastMigration({ transaction: 'each' });
    expect(await source.runMigrations({ transaction: 'each' })).toHaveLength(1);
    for (const item of later) source.migrations.push(item);
    await source.runMigrations({ transaction: 'each' });
    await source.query(`
      INSERT INTO users(id_user,email,username,password,name,lastname,ci)
        SELECT n,'report-'||n||'@test.invalid','report-'||n,'unused','Synthetic','Fixture','report-'||n FROM generate_series(1,4)n;
      INSERT INTO courses(id_course,name,code,"group") VALUES (1,'Materia','MAT',1),(2,'Otra','OTR',2);
      INSERT INTO faculties(id_faculty,name) VALUES (1,'Facultad sintética');
      INSERT INTO careers(id_career,name,id_faculty) VALUES (1,'Carrera sintética',1),(2,'Otra carrera',1);
      INSERT INTO career_courses("careersIdCareer","coursesIdCourse") VALUES (1,1),(1,2);
      INSERT INTO semesters(id_semester,year,semester_number,start_date,end_date)
        VALUES (1,2026,'I','2026-01-01','2026-06-30'),(2,2026,'II','2026-07-01','2026-12-31');
      INSERT INTO enrollments(id_enrollment,id_user,id_course,id_semester,role)
        VALUES (1,1,1,1,'ASSISTANT'),(2,1,1,2,'ASSISTANT'),(3,1,2,1,'ASSISTANT'),
               (4,2,1,1,'ASSISTANT'),(5,3,1,1,'STUDENT'),(6,4,1,1,'TEACHER');
      INSERT INTO attendance_sessions(id_attendance_session,id_assistant_enrollment,date,topic,activity)
        VALUES (1,1,'2026-05-01','Controlador de versiones','Introducción a Git'),
               (2,1,'2026-05-01','Álgebra',NULL),(3,4,'2026-05-01',NULL,NULL);
      INSERT INTO user_sessions(id_session,id_user,refresh_token,expires_at,is_active)
        VALUES (1,1,'synthetic-unused',now()+interval '1 day',true);
    `);
    const enrollmentRepo = source.getRepository(Enrollment);
    const module = await Test.createTestingModule({
      providers: [
        { provide: 'EnrollmentRepository', useValue: enrollmentRepo },
        {
          provide: 'AcademicReportDraftRepository',
          useValue: source.getRepository(AcademicReportDraft),
        },
        { provide: UsersService, useValue: {} },
        { provide: SemestersService, useValue: {} },
        { provide: CoursesService, useValue: {} },
        { provide: CareersService, useValue: new CareersService(source.getRepository(Career)) },
        {
          provide: AttendancesService,
          useValue: new AttendancesService(
            source.getRepository(AttendanceSession),
            source.getRepository(Attendance),
            enrollmentRepo,
          ),
        },
        AuditService,
        EnrollmentsService,
        ReportContextService,
        ReportsService,
        DocumentTemplateService,
        ReportDocumentMapper,
        ReportDocumentService,
        JwtStrategy,
        {
          provide: SessionsService,
          useValue: new SessionsService(source.getRepository(UserSession)),
        },
      ],
      controllers: [ReportsController],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.enableCors(httpCorsOptions('http://127.0.0.1:4331'));
    app.use((req: Request, res: Response, next: NextFunction) => {
      if (!req.headers.authorization && !req.headers.origin && !req.header('x-test-anonymous'))
        req.headers.authorization =
          'Bearer ' + token(req.header('x-test-no-permission') ? [] : permissions);
      // Exercise a valid media-type variation in Edge while the HTTP tests use the default headers.
      if (
        req.headers.origin &&
        req.method === 'GET' &&
        /\/documents\/(?:rotulado|carta|dsa|final)$/.test(req.path)
      )
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document; charset=binary',
        );
      next();
    });
    app.useGlobalGuards(new JwtAuthGuard(new Reflector()), new PermissionsGuard(new Reflector()));
    app.useGlobalPipes(createValidationPipe());
    app.useGlobalInterceptors(new ResponseInterceptor());
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  }, 120000);

  afterAll(async () => {
    await app?.close();
    await database?.close();
    jest.restoreAllMocks();
  });

  it('generates an official label only from an authorized enrollment without writing a draft', async () => {
    const service = app.get(ReportDocumentService);
    const user = {
      idUser: 1,
      idSession: 1,
      username: 'synthetic',
      email: 'synthetic@test.invalid',
      roles: ['ASSISTANT'],
      permissions,
    };
    await expect(service.generate({ ...user, permissions: [] }, 1, 'label')).rejects.toMatchObject({
      status: 403,
    });
    await expect(service.generate(user, 4, 'label')).rejects.toMatchObject({ status: 403 });
    const result = await service.generate(user, 1, 'label');
    expect(result.buffer.subarray(0, 2).toString()).toBe('PK');
    expect(result.notices).toEqual([]);
    expect(await database.source.getRepository(AcademicReportDraft).count()).toBe(0);
  });

  it('streams both official downloads for the saved version and preserves the draft', async () => {
    const api = request(app.getHttpServer());
    const path = `${url}/1/documents`;
    const current = (await api.get(`${url}/1`).expect(200)).body as {
      data: { draft: { version: number } | null };
    };
    const initial = { contextKey: first, version: current.data.draft?.version ?? 0 };
    for (const document of ['rotulado', 'carta', 'dsa', 'final', 'all']) {
      await api.get(`${path}/${document}`).query(initial).set('x-test-anonymous', '1').expect(401);
      await api
        .get(`${path}/${document}`)
        .query(initial)
        .set('x-test-no-permission', '1')
        .expect(403);
      await api.get(`${url}/4/documents/${document}`).query(initial).expect(403);
    }
    await api.get(`${url}/99/documents/rotulado`).query(initial).expect(404);
    await api.get(`${url}/99/documents/all`).query(initial).expect(404);
    const templateMissing = jest
      .spyOn(fs, 'stat')
      .mockRejectedValueOnce(
        Object.assign(new Error('Synthetic missing asset'), { code: 'ENOENT' }),
      );
    try {
      const unavailable = await api.get(`${path}/rotulado`).query(initial).expect(503);
      expect(unavailable.body).toMatchObject({ code: 'REPORT_TEMPLATE_UNAVAILABLE' });
      expect(templateMissing).toHaveBeenCalledWith(expect.stringMatching(/rotulado\.docx$/));
    } finally {
      templateMissing.mockRestore();
    }
    const incompleteDsa = await api.get(`${path}/dsa`).query(initial).expect(422);
    expect(incompleteDsa.body).toMatchObject({ code: 'REPORT_DOCUMENT_MISSING_FIELDS' });
    const absent = await api.get(`${path}/carta`).query(initial).expect(422);
    expect(absent.body).toMatchObject({ code: 'REPORT_DOCUMENT_MISSING_FIELDS' });
    const incompleteArchive = await api.get(`${path}/all`).query(initial).expect(422);
    expect(incompleteArchive.body).toMatchObject({ code: 'REPORT_ARCHIVE_DOCUMENT_FAILED' });
    expect((incompleteArchive.body as { message?: unknown }).message).toEqual(
      expect.stringContaining('carta de presentación'),
    );

    const templates = app.get(DocumentTemplateService);
    const invalidSize = new DocumentTemplateError([
      { kind: 'INVALID_FORMAT', location: 'tamaño del contrato' },
    ]);
    const oversized = jest.spyOn(templates, 'generate').mockRejectedValueOnce(invalidSize);
    try {
      const invalid = await api.get(`${path}/rotulado`).query(initial).expect(422);
      expect(invalid.body).toMatchObject({
        code: 'REPORT_DOCUMENT_INVALID',
        message: 'El volumen de datos del informe excede el límite de generación.',
      });
      oversized.mockRejectedValueOnce(invalidSize);
      const archive = await api.get(`${path}/all`).query(initial).expect(422);
      const archiveError = archive.body as { code?: string; message?: string };
      expect(archiveError.code).toBe('REPORT_ARCHIVE_DOCUMENT_FAILED');
      expect(archiveError.message).toEqual(expect.stringMatching(/rotulado.*volumen de datos/i));
    } finally {
      oversized.mockRestore();
    }

    // Use a separate enrollment so the REPORT-1 lifecycle tests retain their initial draft state.
    const letterPath = `${url}/2/documents/carta`;
    await database.source.query("UPDATE users SET ru='0007' WHERE id_user=1");
    const letterContext = { contextKey: '2:1:1:2:1', version: 0 };
    await api
      .patch(`${url}/2/draft`)
      .send({
        ...letterContext,
        fields: {
          recipient: 'Dra. Ana Prueba',
          recipientTitle: 'Dirección institucional',
          deliveryDate: '2026-11-27',
        },
      })
      .expect(200);
    await api.get(letterPath).query(letterContext).expect(409);
    const before = await database.source
      .getRepository(AcademicReportDraft)
      .findOneByOrFail({ enrollmentId: 2 });
    const readDoc = (route: string, query: { contextKey: string; version: number }) =>
      api
        .get(route)
        .query(query)
        .buffer(true)
        .parse((response, callback) => {
          const chunks: Buffer[] = [];
          response.on('data', (chunk: Buffer) => chunks.push(chunk));
          response.on('end', () => callback(null, Buffer.concat(chunks)));
          response.on('error', callback);
        })
        .expect(200)
        .expect(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        )
        .expect('Cache-Control', 'no-store');
    const letter = await readDoc(letterPath, { ...letterContext, version: 1 });
    const label = await readDoc(`${path}/rotulado`, initial);
    expect(letter.headers['content-disposition']).toBe(
      'attachment; filename="Carta_Presentacion_MAT_G1_II-2026.docx"',
    );
    expect(label.headers['content-disposition']).toBe(
      'attachment; filename="Rotulado_MAT_G1_I-2026.docx"',
    );
    const letterBody = letter.body as Buffer;
    expect(letter.headers['content-length']).toBe(String(letterBody.length));
    const pkg = await JSZip.loadAsync(letterBody, { checkCRC32: true });
    const xml = await pkg.file('word/document.xml')!.async('string');
    expect(xml).toContain('Dra. Ana Prueba');
    expect(xml).toContain('viernes 27 de noviembre de 2026');
    expect(xml).toContain('0007');
    await readDoc(letterPath, { ...letterContext, version: 1 });
    expect(
      await database.source.getRepository(AcademicReportDraft).findOneByOrFail({ enrollmentId: 2 }),
    ).toEqual(before);

    await api
      .patch(`${url}/2/draft`)
      .send({
        ...letterContext,
        version: 1,
        fields: { recipient: null, recipientTitle: null },
      })
      .expect(200);
    await database.source.query('UPDATE careers SET id_director=4 WHERE id_career=1');
    const directory = await readDoc(letterPath, { ...letterContext, version: 2 });
    const directoryZip = await JSZip.loadAsync(directory.body as Buffer);
    expect(await directoryZip.file('word/document.xml')!.async('string')).toContain(
      'Dirección de Carrera sintética',
    );
    await database.source.query("UPDATE users SET ci='', ru=NULL WHERE id_user=1");
    const identifiers = await api
      .get(letterPath)
      .query({ ...letterContext, version: 2 })
      .expect(422);
    expect(identifiers.body).toMatchObject({
      code: 'REPORT_DOCUMENT_MISSING_FIELDS',
      message: ['[CI]', '[RU]'],
    });
    await database.source.query("UPDATE users SET ci='report-1' WHERE id_user=1");
    await database.source.query('UPDATE careers SET id_director=NULL WHERE id_career=1');
    await database.source.getRepository(AcademicReportDraft).delete(before.id);
    await database.source.query('UPDATE users SET ru=NULL WHERE id_user=1');
  });

  it('scopes contexts to owned assistant assignments and keeps academic data live', async () => {
    const api = request(app.getHttpServer());
    await api.get(url).set('x-test-no-permission', '1').expect(403);
    await api.get(`${url}/4`).expect(403);
    await api.patch(`${url}/4/draft`).send({ contextKey: '4:2:1:1:1', version: 0 }).expect(403);
    const { data: contexts } = (await api.get(url).expect(200)).body as {
      data: { enrollmentId: number }[];
    };
    expect(contexts.map(({ enrollmentId }) => enrollmentId).sort()).toEqual([1, 2, 3]);
    const response = await api.get(`${url}/1`).expect(200);
    expect(response.body).toMatchObject({
      data: {
        draft: null,
        form: { careerId: 1, teacherName: 'Synthetic Fixture', plannedClasses: 40 },
        documents: [
          { type: 'label', ready: true },
          { type: 'letter', ready: false },
          { type: 'dsa', ready: false },
          { type: 'final', ready: false },
        ],
        academic: {
          context: { contextKey: first },
          sessions: [
            {
              id: 1,
              topic: 'Controlador de versiones',
              activity: 'Introducción a Git',
            },
            { id: 2, topic: 'Álgebra' },
          ],
          grades: { students: [{ totalRaw: null }] },
        },
      },
    });
    await database.source.query(`UPDATE courses SET name='Materia actualizada' WHERE id_course=1`);
    expect((await api.get(`${url}/1`).expect(200)).body).toMatchObject({
      data: { academic: { context: { subject: 'Materia actualizada' } } },
    });
  });

  it('creates, merges, rejects stale writes and preserves separate semester drafts', async () => {
    const api = request(app.getHttpServer());
    const patch = (version: number, changes: object) =>
      api.patch(`${url}/1/draft`).send({ contextKey: first, version, ...changes });
    await patch(0, { fields: { recipient: 'X', unexpected: true } }).expect(400);
    await patch(0, {
      fields: {
        communicationMedia: [{ id: 'bad-link', name: 'Unsafe', url: 'javascript:alert(1)' }],
      },
    }).expect(400);
    await patch(0, { unexpected: true }).expect(400);
    await patch(0, { classes: [{ sessionId: 3, changes: { counted: true } }] }).expect(409);
    const initial = await patch(0, {
      fields: {
        plannedClasses: 10,
        recipient: '',
        schedules: [{ day: 'MON' }],
        communicationMedia: [
          { id: 'media-1', name: 'WhatsApp', url: 'https://chat.example.test/group' },
          { id: 'media-2', name: 'Discord', url: 'https://discord.example.test/server' },
        ],
        learningPlatforms: [
          { id: 'platform-1', name: 'Moodle', url: 'https://campus.example.test' },
        ],
      },
      classes: [
        { sessionId: 1, changes: { counted: true } },
        { sessionId: 2, changes: { counted: true } },
      ],
    }).expect(200);
    expect(initial.body).toMatchObject({
      data: {
        version: 1,
        data: {
          fields: {
            recipient: '',
            plannedClasses: 10,
            communicationMedia: [
              { id: 'media-1', name: 'WhatsApp', url: 'https://chat.example.test/group' },
              { id: 'media-2', name: 'Discord', url: 'https://discord.example.test/server' },
            ],
            learningPlatforms: [
              { id: 'platform-1', name: 'Moodle', url: 'https://campus.example.test' },
            ],
          },
        },
      },
    });
    const results = await Promise.all([
      patch(1, { fields: { recipient: 'Dirección' } }),
      patch(1, { fields: { communication: 'Avisos' } }),
    ]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(results.find(({ status }) => status === 409)?.body).toMatchObject({
      code: 'REPORT_DRAFT_VERSION_CONFLICT',
    });
    await patch(2, {
      fields: { recipient: null },
      classes: [{ sessionId: 1, changes: { counted: false } }],
    }).expect(200);
    await api
      .patch(`${url}/2/draft`)
      .send({ contextKey: '2:1:1:2:1', version: 0, fields: { plannedClasses: 4 } })
      .expect(200);
    await database.source.query(`
      DELETE FROM attendance_sessions WHERE id_attendance_session=2;
      INSERT INTO attendance_sessions(id_attendance_session,id_assistant_enrollment,date) VALUES (4,1,'2026-05-02');
    `);
    const latest = await api.get(`${url}/1`).expect(200);
    expect(latest.body).toMatchObject({
      data: {
        draft: {
          version: 3,
          data: {
            fields: { plannedClasses: 10 },
            classes: {
              '1': { counted: false },
              '2': { counted: true },
            },
          },
        },
        missingSessionIds: [2],
        academic: { sessions: [{ id: 1 }, { id: 4 }] },
      },
    });
    await patch(3, { classes: [{ sessionId: 2, changes: null }] }).expect(200);
    expect((await api.get(`${url}/1`).expect(200)).body).toMatchObject({
      data: { missingSessionIds: [] },
    });
    const draft = await database.source
      .getRepository(AcademicReportDraft)
      .findOneByOrFail({ enrollmentId: 1 });
    await expect(
      database.source.getRepository(AcademicReportDraft).insert({
        enrollmentId: draft.enrollmentId,
        assistantId: draft.assistantId,
        courseId: draft.courseId,
        semesterId: draft.semesterId,
        group: draft.group,
        data: draft.data,
      }),
    ).rejects.toMatchObject({ code: '23505' });
    const runner = database.source.createQueryRunner();
    await runner.connect();
    await runner.startTransaction();
    try {
      await expect(new AcademicReportDrafts1796140800000().down(runner)).rejects.toThrow(
        'drafts exist',
      );
    } finally {
      await runner.rollbackTransaction();
      await runner.release();
    }
  });

  it('matches the shared grade calculation for partial activities and registered zero', async () => {
    const api = request(app.getHttpServer());
    await database.source.query(`
      INSERT INTO grade_schemes(id_grade_scheme,name,id_assistant_enrollment,assistant_percentage)
        VALUES (1,'Evaluación del auxiliar',1,20);
      WITH item AS (INSERT INTO grade_items(name) VALUES ('Prácticas') RETURNING id_grade_item)
      INSERT INTO grade_scheme_details(id_grade_scheme_detail,id_grade_scheme,id_grade_item,percentage,"order")
        SELECT 1,1,id_grade_item,100,1 FROM item;
      INSERT INTO activities(id_activity,id_grade_scheme_detail,name,due_date)
        VALUES (1,1,'Práctica 1','2026-05-05'),(2,1,'Práctica 2','2026-05-10');
      INSERT INTO grades(id_enrollment,id_grade_scheme_detail,id_activity,score) VALUES (5,1,1,0);
    `);
    const pending = await api.get(`${url}/1`).expect(200);
    const pendingData = pending.body as {
      data: {
        academic: { grades: unknown };
        documents: { type: string; checks: { label: string; status: string }[] }[];
      };
    };
    const officialPartial = await app.get(EnrollmentsService).getStudentGradeSummary(1, 1);
    expect(pendingData.data.academic.grades).toEqual(officialPartial);
    expect(pendingData.data.academic.grades).toMatchObject({
      students: [
        {
          idEnrollment: 5,
          totalRaw: 0,
          assistantContribution: 0,
          details: [{ rawScore: 0, weightedScore: 0 }],
        },
      ],
    });
    const dsaReview = pendingData.data.documents.find(
      ({ type }: { type: string }) => type === 'dsa',
    );
    expect(dsaReview?.checks).toEqual(
      expect.arrayContaining([
        { label: 'Nota ponderada de prácticas', status: 'complete' },
        { label: 'Nota final de auxiliatura', status: 'complete' },
      ]),
    );
    await database.source.query(`
      INSERT INTO grades(id_enrollment,id_grade_scheme_detail,id_activity,score) VALUES (5,1,2,0);
    `);
    const complete = await api.get(`${url}/1`).expect(200);
    const completeData = complete.body as { data: { academic: { grades: unknown } } };
    const officialComplete = await app.get(EnrollmentsService).getStudentGradeSummary(1, 1);
    expect(completeData.data.academic.grades).toEqual(officialComplete);
    expect(completeData.data.academic.grades).toMatchObject({
      students: [{ idEnrollment: 5, totalRaw: 0, details: [{ rawScore: 0 }] }],
    });
    const review = JSON.stringify(complete.body);
    expect(review).toContain('Prácticas emitidas clasificadas: 2');
    expect(review).toContain('Nota ponderada de prácticas');
    expect(review).toContain('Nota final de auxiliatura');
    await database.source.query(
      "INSERT INTO attendances(id_attendance_session,id_enrollment,status) VALUES (1,5,'PRESENT')",
    );
    const workspace = (await api.get(`${url}/1`).expect(200)).body as {
      data: { draft: { version: number } };
    };
    await api
      .patch(`${url}/1/draft`)
      .send({
        contextKey: first,
        version: workspace.data.draft.version,
        classes: [{ sessionId: 1, changes: { counted: true } }],
      })
      .expect(200);
    // Exercise all four options against the same existing draft.
    await database.source.query(`
      INSERT INTO activities(id_activity,id_grade_scheme_detail,name,due_date,counts_toward_grade,include_in_report)
        VALUES (20,1,'Solo promedio','2026-05-11',true,false),
               (21,1,'Solo informe','2026-05-12',false,true),
               (22,1,'Solo registro','2026-05-13',false,false);
      INSERT INTO grades(id_enrollment,id_grade_scheme_detail,id_activity,score)
        VALUES (5,1,20,90),(5,1,21,85),(5,1,22,100);
    `);
    try {
      const response = await api.get(`${url}/1`).expect(200);
      const { data } = response.body as { data: Awaited<ReturnType<ReportsService['read']>> };
      expect(data.academic.activities.map(({ name }: { name: string }) => name)).toEqual([
        'Práctica 1',
        'Práctica 2',
        'Solo informe',
      ]);
      expect(data.academic.grades?.students[0]).toMatchObject({
        totalRaw: 30,
        assistantContribution: 6,
      });
      expect(data.draft?.version).toBe(workspace.data.draft.version + 1);
      const details = data.academic.grades?.scheme?.details;
      details?.push({
        idGradeSchemeDetail: 22,
        name: 'Laboratorio informativo',
        percentage: 0,
        maximumScore: 0,
        permissionWeight: 1,
      });
      const mapped = new ReportDocumentMapper().fromWorkspace(data, 'final');
      if (mapped.type !== 'final') throw new Error('Informe final esperado');
      expect(mapped.grades?.criteria.map(({ id }) => id)).toEqual([1]);
      expect(mapped).toMatchObject({
        practices: {
          activities: [
            { activity: 'Práctica 1' },
            { activity: 'Práctica 2' },
            { activity: 'Solo informe' },
          ],
        },
      });
    } finally {
      await database.source.query(`
        DELETE FROM grades WHERE id_activity IN (20,21,22);
        DELETE FROM activities WHERE id_activity IN (20,21,22);
      `);
    }
    const current = (await api.get(`${url}/1`).expect(200)).body as {
      data: { draft: { version: number } };
    };
    const dsaBefore = await database.source
      .getRepository(AcademicReportDraft)
      .findOneByOrFail({ enrollmentId: 1 });
    const dsa = await api
      .get(`${url}/1/documents/dsa`)
      .query({ contextKey: first, version: current.data.draft.version })
      .buffer(true)
      .parse((response, callback) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
        response.on('error', callback);
      })
      .expect(200)
      .expect(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      )
      .expect('Cache-Control', 'no-store');
    expect((dsa.body as Buffer).subarray(0, 2).toString()).toBe('PK');
    const generated = await JSZip.loadAsync(dsa.body as Buffer, { checkCRC32: true });
    const generatedXml = await generated.file('word/document.xml')!.async('string');
    expect(generatedXml).toContain('Prácticas');
    expect(generatedXml).toContain('Synthetic');
    expect(generatedXml).toContain('Controlador de versiones');
    expect(generatedXml).toContain('Introducción a Git');
    expect(generatedXml).toContain('TOTAL AUXILIATURA (100 PTS.)');
    expect(generatedXml).toContain('TOTAL AUXILIATURA PONDERADO (20 PTS.)');
    await api
      .get(`${url}/1/documents/dsa`)
      .set('x-test-no-permission', '1')
      .query({ contextKey: first, version: current.data.draft.version })
      .expect(403);
    expect(
      await database.source.getRepository(AcademicReportDraft).findOneByOrFail({ enrollmentId: 1 }),
    ).toEqual(dsaBefore);
    expect(await database.source.getRepository(Grade).count()).toBe(2);
    expect(await database.source.getRepository(Attendance).count()).toBe(1);

    await database.source.query(`
      UPDATE grade_scheme_details SET percentage=60 WHERE id_grade_scheme_detail=1;
      WITH item AS (INSERT INTO grade_items(name) VALUES ('Asistencia') RETURNING id_grade_item)
      INSERT INTO grade_scheme_details(id_grade_scheme_detail,id_grade_scheme,id_grade_item,percentage,"order")
        SELECT 2,1,id_grade_item,40,2 FROM item;
      DELETE FROM grades WHERE id_enrollment=5 AND id_activity=2;
    `);

    const finalSaved = await api
      .patch(`${url}/1/draft`)
      .send({
        contextKey: first,
        version: current.data.draft.version,
        fields: {
          plannedClasses: 16,
          deliveryDate: '2026-11-27',
          recipient: 'Dra. Ana Prueba',
          recipientTitle: 'Dirección institucional',
          schedules: [
            { day: 'TUE', start: '07:45', end: '10:00', room: 'Aula sintética 1' },
            { day: 'TUE', start: '10:00', end: '12:15', room: 'Aula sintética 2' },
          ],
          communicationMedia: [
            { id: 'media-1', name: 'WhatsApp', url: 'https://chat.example.test/group' },
            { id: 'media-2', name: 'Discord', url: 'https://discord.example.test/server' },
          ],
          learningPlatforms: [
            { id: 'platform-1', name: 'Moodle', url: 'https://campus.example.test' },
            { id: 'platform-2', name: 'GitLab', url: 'https://gitlab.example.test/group' },
          ],
        },
      })
      .expect(200);
    const finalVersion = (finalSaved.body as { data: { version: number } }).data.version;
    const finalBefore = await database.source
      .getRepository(AcademicReportDraft)
      .findOneByOrFail({ enrollmentId: 1 });
    const finalGradesBefore = await database.source.getRepository(Grade).find();
    const finalAttendanceBefore = await database.source.getRepository(Attendance).find();
    const readFinalDoc = (query: { contextKey: string; version: number }) =>
      api
        .get(`${url}/1/documents/final`)
        .query(query)
        .buffer(true)
        .parse((response, callback) => {
          const chunks: Buffer[] = [];
          response.on('data', (chunk: Buffer) => chunks.push(chunk));
          response.on('end', () => callback(null, Buffer.concat(chunks)));
          response.on('error', callback);
        })
        .expect(200)
        .expect(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        )
        .expect('Cache-Control', 'no-store');
    const final = await readFinalDoc({ contextKey: first, version: finalVersion });
    expect(final.headers['content-disposition']).toBe(
      'attachment; filename="Informe_Final_Auxiliatura_MAT_G1_I-2026.docx"',
    );
    const finalZip = await JSZip.loadAsync(final.body as Buffer, { checkCRC32: true });
    const finalXml = await finalZip.file('word/document.xml')!.async('string');
    const finalNodes = parseXml(finalXml);
    const tableText = (marker: string) => {
      const table = finalNodes.find(
        (node) => word(node, 'tbl') && finalXml.slice(node.start, node.end).includes(marker),
      );
      return table
        ? finalNodes
            .filter((node) => word(node, 't') && node.start >= table.start && node.end <= table.end)
            .map(({ text }) => text)
            .join(' ')
        : '';
    };
    const practicesTableText = tableText('Práctica 1');
    const attendanceTableText = tableText('ASISTENCIAS');
    expect(finalXml).toContain('CARRERA SINTÉTICA');
    expect(finalXml).toContain('WhatsApp: https://chat.example.test/group');
    expect(finalXml).toContain('Discord: https://discord.example.test/server');
    expect(finalXml).toContain('Moodle: https://campus.example.test');
    expect(finalXml).toContain('GitLab: https://gitlab.example.test/group');
    expect(finalXml).toContain('Práctica 1');
    expect(finalXml).toContain('Práctica 2');
    expect(finalXml).toContain('C.I.');
    expect(finalXml).toContain('R.U.');
    expect(finalXml).toContain('Entrega: 05/05/2026');
    expect(finalXml).toContain('ASISTENCIAS');
    expect(practicesTableText).toContain('0');
    expect(practicesTableText).not.toContain('Pendiente');
    expect(practicesTableText).toContain('PRÁCTICAS PONDERADO (12 PTS.)');
    expect(practicesTableText).toContain('PRÁCTICAS (100 PTS.)');
    expect(attendanceTableText).toContain('ASISTENCIAS PONDERADO (8 PTS.)');
    expect(attendanceTableText).toContain('ASISTENCIAS (100 PTS.)');
    expect(attendanceTableText).toContain('50');
    expect(attendanceTableText).toContain('4');
    expect(finalXml).toContain('✓');
    expect(finalXml).toContain('—');
    expect(finalXml).not.toContain('<w:textDirection');
    expect(finalXml).toContain('Controlador de versiones');
    expect(finalXml).toContain('Introducción a Git');
    expect(finalXml).toContain('Presente');
    expect(finalXml).not.toMatch(/\[[A-ZÁÉÍÓÚÑ][^\]]*\]/);

    await database.source.query("UPDATE users SET ru='0007' WHERE id_user=1");
    const archiveResponse = await api
      .get(`${url}/1/documents/all`)
      .query({ contextKey: first, version: finalVersion })
      .buffer(true)
      .parse((response, callback) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
        response.on('error', callback);
      })
      .expect(200)
      .expect('Content-Type', 'application/zip')
      .expect('Cache-Control', 'no-store');
    expect(archiveResponse.headers['content-disposition']).toBe(
      'attachment; filename="Informes_Auxiliatura_MAT_G1_I-2026.zip"',
    );
    const archive = await JSZip.loadAsync(archiveResponse.body as Buffer, { checkCRC32: true });
    const archiveNames = Object.keys(archive.files).sort();
    expect(archiveNames).toEqual([
      '01_Rotulado.docx',
      '02_Carta_Presentacion.docx',
      '03_Informe_DSA.docx',
      '04_Informe_Final_Auxiliatura.docx',
    ]);
    for (const name of archiveNames) {
      const docxBytes = await archive.file(name)!.async('nodebuffer');
      const docx = await JSZip.loadAsync(docxBytes, { checkCRC32: true });
      expect(docx.file('[Content_Types].xml')).toBeTruthy();
      expect(docx.file('word/document.xml')).toBeTruthy();
    }
    await api
      .get(`${url}/1/documents/final`)
      .set('x-test-no-permission', '1')
      .query({ contextKey: first, version: finalVersion })
      .expect(403);
    expect(
      await database.source.getRepository(AcademicReportDraft).findOneByOrFail({ enrollmentId: 1 }),
    ).toEqual(finalBefore);
    expect(await database.source.getRepository(Grade).find()).toEqual(finalGradesBefore);
    expect(await database.source.getRepository(Attendance).find()).toEqual(finalAttendanceBefore);
    expect(
      await database.source.getRepository(AcademicReportDraft).findOneByOrFail({ enrollmentId: 1 }),
    ).toEqual(finalBefore);
    await api
      .get(`${url}/1/documents/all`)
      .set('x-test-no-permission', '1')
      .query({ contextKey: first, version: finalVersion })
      .expect(403);
  });

  it('keeps a report tied to its original group when the catalogue changes', async () => {
    const api = request(app.getHttpServer());
    const previous = '3:1:2:1:2';
    const current = '3:1:2:1:4';
    await api
      .patch(`${url}/3/draft`)
      .send({
        contextKey: previous,
        version: 0,
        fields: { planningNotes: 'Grupo original' },
      })
      .expect(200);
    const careers = app.get<CareersService>(CareersService);
    const unmockedCareers = new CareersService(database.source.getRepository(Career));
    let catalogWrite: string | undefined;
    const pauseDuringSave = jest.spyOn(careers, 'getOneById').mockImplementationOnce(async (id) => {
      try {
        await database.source.transaction(async (manager) => {
          await manager.query("SET LOCAL lock_timeout = '250ms'");
          await manager.query('UPDATE courses SET "group"=4 WHERE id_course=2');
        });
        catalogWrite = 'committed';
      } catch (error) {
        catalogWrite = (error as { code?: string }).code;
      }
      return unmockedCareers.getOneById(id);
    });
    try {
      await api
        .patch(`${url}/3/draft`)
        .send({ contextKey: previous, version: 1, fields: { careerId: 1 } })
        .expect(200);
      expect(catalogWrite).toBe('55P03');
    } finally {
      pauseDuringSave.mockRestore();
    }
    await database.source.query('UPDATE courses SET "group"=4 WHERE id_course=2');
    expect((await api.get(`${url}/3`).expect(200)).body).toMatchObject({
      data: { draft: null, academic: { context: { contextKey: current } } },
    });
    expect(
      (
        await api
          .patch(`${url}/3/draft`)
          .send({
            contextKey: previous,
            version: 2,
            fields: { planningNotes: 'Edición obsoleta' },
          })
          .expect(409)
      ).body,
    ).toMatchObject({ code: 'REPORT_CONTEXT_CHANGED' });
    await api
      .patch(`${url}/3/draft`)
      .send({
        contextKey: current,
        version: 0,
        fields: { planningNotes: 'Otro grupo' },
      })
      .expect(200);
    expect(
      await database.source.getRepository(AcademicReportDraft).countBy({ enrollmentId: 3 }),
    ).toBe(2);
  });

  it('projects legacy schedules without rewriting them and validates presentation edits', async () => {
    const api = request(app.getHttpServer());
    const id = 2;
    const contextKey = '2:1:1:2:1';
    const repository = database.source.getRepository(AcademicReportDraft);
    if (!(await repository.findOneBy({ enrollmentId: id })))
      await api.patch(`${url}/${id}/draft`).send({ contextKey, version: 0 }).expect(200);
    const draft = await repository.findOneByOrFail({ enrollmentId: id });
    const legacy = {
      fields: {
        plannedClasses: 0,
        observations: 'Histórico',
        schedules: [
          { day: ' Lunes ', start: '7:45', end: '10:00:00' },
          { day: 'Domingo', start: '14:00', end: '16:00', modality: 'Virtual' },
          { day: 'Jueves', start: '14:00', end: '16:15' },
        ],
      },
      classes: {},
    };
    await database.source.query(
      'UPDATE academic_report_drafts SET data=$1 WHERE id_academic_report_draft=$2',
      [JSON.stringify(legacy), draft.id],
    );
    const seeded = await api.get(`${url}/${id}`).expect(200);
    expect(seeded.body).toMatchObject({
      data: {
        form: {
          careerId: 1,
          teacherName: '',
          plannedClasses: 0,
          careerOptions: [
            { id: 1, name: 'Carrera sintética' },
            { id: 2, name: 'Otra carrera' },
          ],
          scheduleReview: {
            schedules: [{ day: 'MON', start: '07:45', end: '10:00' }, { start: '14:00' }],
            needsReview: [2],
            extraSchedules: 1,
          },
        },
        draft: { version: draft.version },
      },
    });
    expect(await repository.findOneByOrFail({ enrollmentId: id })).toMatchObject({ data: legacy });
    const patch = (fields: object, version = draft.version) =>
      api.patch(`${url}/${id}/draft`).send({ contextKey, version, fields });
    for (const schedules of [
      [{ day: 'SUN' }],
      [{ start: '08:00' }],
      [{ start: '07:45', end: '12:15' }],
      [{ modality: 'VIRTUAL' }],
      [{}, {}, {}],
      [
        { day: 'MON', start: '07:45' },
        { day: 'MON', end: '10:00' },
      ],
    ])
      await patch({ schedules }).expect(400);
    await patch({ observations: 'Retirado' }).expect(400);
    await patch({ careerId: 999 }).expect(400);
    await patch({
      careerId: 2,
      teacherName: '  Ing. Lidia Quiñones  ',
      suspensions: '',
      schedules: [
        { day: 'MON', start: '07:45', end: '10:00' },
        { day: 'MON', start: '10:00', end: '12:15' },
      ],
    }).expect(200);
    expect(await repository.findOneByOrFail({ enrollmentId: id })).toMatchObject({
      data: { legacySchedules: legacy.fields.schedules },
    });
    expect((await api.get(`${url}/${id}`).expect(200)).body).toMatchObject({
      data: {
        academic: { careers: [{ id: 1 }] },
        form: {
          careerId: 2,
          careerName: 'Otra carrera',
          teacherName: 'Ing. Lidia Quiñones',
          plannedClasses: 0,
          scheduleReview: { needsReview: [], extraSchedules: 0 },
        },
        draft: { version: draft.version + 1, data: { fields: { suspensions: '' } } },
      },
    });
    await database.source.query('UPDATE careers SET is_active=false WHERE id_career=2');
    expect((await api.get(`${url}/${id}`).expect(200)).body).toMatchObject({
      data: {
        form: {
          careerId: 2,
          careerName: null,
          careerUnavailable: true,
        },
      },
    });
    await patch({ careerId: 2 }, draft.version + 1).expect(400);
  });

  (browserOutput ? it : it.skip)(
    'downloads all four documents in Edge from the real reports API',
    async () => {
      await database.source.query("UPDATE users SET ru='0007' WHERE id_user=1");
      await database.source.query(`
        INSERT INTO grades(id_enrollment,id_grade_scheme_detail,id_activity,score)
        SELECT 5,1,2,0
        WHERE NOT EXISTS (
          SELECT 1 FROM grades WHERE id_enrollment=5 AND id_grade_scheme_detail=1 AND id_activity=2
        );
      `);
      const context = (await request(app.getHttpServer()).get(`${url}/1`).expect(200)).body as {
        data: { draft: { version: number } | null };
      };
      await request(app.getHttpServer())
        .patch(`${url}/1/draft`)
        .send({
          contextKey: first,
          version: context.data.draft?.version ?? 0,
          fields: {
            careerId: 1,
            teacherName: 'Docente Sintético',
            plannedClasses: 16,
            schedules: [
              { day: 'TUE', start: '07:45', end: '10:00', room: 'Aula sintética 1' },
              { day: 'TUE', start: '10:00', end: '12:15', room: 'Aula sintética 2' },
            ],
          },
          classes: [{ sessionId: 1, changes: { counted: true } }],
        })
        .expect(200);
      await app.listen(0, '127.0.0.1');
      const address = app.getHttpServer().address();
      if (!address || typeof address === 'string') throw new Error('No isolated HTTP address');
      const runner = resolve('../materio-dashboard/test/report-presentation-browser.cjs');
      const { stdout } = await promisify(execFile)(
        process.execPath,
        [runner, `http://127.0.0.1:${address.port}`, resolve(browserOutput!)],
        {
          timeout: 120000,
          windowsHide: true,
          env: { ...process.env, REPORT3_BROWSER_TOKEN: token(permissions) },
        },
      );
      expect(stdout).toContain('REPORT-ZIP browser: four DOCX plus ZIP downloaded');

      const draft = await database.source
        .getRepository(AcademicReportDraft)
        .findOneByOrFail({ enrollmentId: 1 });
      expect(draft.data.fields).toMatchObject({
        teacherName: 'Docente Sintético actualizado',
        plannedClasses: 16,
        deliveryDate: '2026-11-27',
        recipient: 'Dra. Ana Prueba',
      });
      const archive = await JSZip.loadAsync(
        await readFile(resolve(browserOutput!, 'Informes_Auxiliatura_MAT_G1_I-2026.zip')),
        { checkCRC32: true },
      );
      for (const [filename, entry] of [
        ['Rotulado', '01_Rotulado'],
        ['Carta_Presentacion', '02_Carta_Presentacion'],
        ['Informe_DSA', '03_Informe_DSA'],
        ['Informe_Final_Auxiliatura', '04_Informe_Final_Auxiliatura'],
      ]) {
        const individual = await JSZip.loadAsync(
          await readFile(resolve(browserOutput!, `${filename}_MAT_G1_I-2026.docx`)),
          { checkCRC32: true },
        );
        const archived = await JSZip.loadAsync(
          await archive.file(`${entry}.docx`)!.async('nodebuffer'),
          {
            checkCRC32: true,
          },
        );
        expect(individual.file('[Content_Types].xml')).toBeTruthy();
        const xml = await individual.file('word/document.xml')!.async('string');
        expect(parseXml(xml)).toBeTruthy();
        expect(xml).toBe(await archived.file('word/document.xml')!.async('string'));
      }
    },
    150000,
  );
});
