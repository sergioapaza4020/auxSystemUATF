import { createSeedTestDatabase } from '../../test/seeders-postgres';
import { writeFileSync } from 'node:fs';
import { MigrationInterface, QueryRunner } from 'typeorm';
import { execFileSync } from 'node:child_process';
import { revertReviewedMigration } from './utils/safe-migration-revert';
import { assertSafeMigrationPath } from './utils/migration-preflight';
import { Enrollment } from '../entities/enrollments/enrollments.entity';
import { EnrollmentsService } from '../services/enrollments/enrollments.service';
import { CoursesService } from '../services/courses/courses.service';
import { SemestersService } from '../services/semesters/semesters.service';
import { UsersService } from '../services/users/users.service';

class AuditFailure1900000000000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query('CREATE TABLE audit_failure_probe (id integer)');
    throw new Error('Intentional isolated migration failure');
  }
  down(): Promise<void> {
    return Promise.reject(new Error('Test-only migration'));
  }
}

const pgBin = process.env.MIGRATION_TEST_PG_BIN;
const describePostgres = pgBin ? describe : describe.skip;

describePostgres('Complete migration history on isolated PostgreSQL', () => {
  it('preserves historical grades through migration and safe rollback', async () => {
    const database = await createSeedTestDatabase(pgBin!);
    try {
      const { source } = database;
      const toolsIndex = source.migrations.findIndex(
        (entry) => entry.constructor.name === 'AssistantAcademicTools1796601800000',
      );
      const [academicTools] = source.migrations.splice(toolsIndex, 1);
      const migrationIndex = source.migrations.findIndex(
        (entry) => entry.constructor.name === 'GradeConfiguration1796601600000',
      );
      expect(migrationIndex).toBeGreaterThanOrEqual(0);
      const [migration] = source.migrations.splice(migrationIndex, 1);
      const retireIndex = source.migrations.findIndex(
        (entry) => entry.constructor.name === 'RetireLegacyGradeItems1796601700000',
      );
      const [retirement] = source.migrations.splice(retireIndex, 1);
      await source.runMigrations({ transaction: 'each' });
      await source.query(`
        INSERT INTO users(email,username,password,name,lastname,ci)
          VALUES ('history@test.invalid','history','unused','History','Fixture','synthetic');
        INSERT INTO courses(name,code,"group") VALUES ('History','HIST',1);
        INSERT INTO semesters(year,semester_number,start_date,end_date)
          VALUES (2026,'I','2026-01-01','2026-06-01');
        INSERT INTO enrollments(id_user,id_course,id_semester,role) VALUES (1,1,1,'STUDENT');
        INSERT INTO grade_items(name) VALUES ('Prácticas');
        INSERT INTO grade_schemes(name) VALUES ('History');
        INSERT INTO grade_scheme_details(id_grade_scheme,id_grade_item,percentage,"order") VALUES (1,1,100,1);
        INSERT INTO activities(id_grade_scheme_detail,name,due_date) VALUES (1,'Práctica 1','2026-04-15');
        INSERT INTO grades(id_enrollment,id_grade_scheme_detail,id_activity,score) VALUES (1,1,1,92.5);
      `);
      source.migrations.push(migration);
      await source.runMigrations({ transaction: 'each' });
      expect(
        await source.query('SELECT counts_toward_grade,include_in_report FROM activities'),
      ).toEqual([{ counts_toward_grade: true, include_in_report: true }]);
      expect(await source.query('SELECT score::text FROM grades')).toEqual([{ score: '92.50' }]);
      await source.undoLastMigration({ transaction: 'each' });
      expect(await source.query('SELECT score::text FROM grades')).toEqual([{ score: '92.50' }]);
      await source.runMigrations({ transaction: 'each' });
      await source.query('UPDATE activities SET include_in_report = false');
      await expect(source.undoLastMigration({ transaction: 'each' })).rejects.toThrow('perdería');
      expect(await source.query('SELECT include_in_report FROM activities')).toEqual([
        { include_in_report: false },
      ]);
      await source.query(`
        INSERT INTO grade_items(name) VALUES ('Parciales'), ('Examen final'), ('Segundo turno');
        UPDATE grade_scheme_details SET id_grade_item =
          (SELECT id_grade_item FROM grade_items WHERE name = 'Parciales');
      `);
      source.migrations.push(retirement);
      await source.runMigrations({ transaction: 'each' });
      expect(
        await source.query(`
        SELECT item.name, item.is_active, detail.percentage, grade.score::text
        FROM grades grade JOIN grade_scheme_details detail USING(id_grade_scheme_detail)
        JOIN grade_items item USING(id_grade_item)
      `),
      ).toEqual([{ name: 'Parciales', is_active: false, percentage: 100, score: '92.50' }]);
      expect(
        await source.query(`SELECT name FROM grade_items WHERE is_active=false ORDER BY name`),
      ).toEqual([{ name: 'Examen final' }, { name: 'Parciales' }, { name: 'Segundo turno' }]);
      await expect(
        source.query(`
        INSERT INTO grade_scheme_details(id_grade_scheme,id_grade_item,percentage,"order")
        SELECT 1,id_grade_item,0,2 FROM grade_items WHERE name = 'Examen final'
      `),
      ).rejects.toThrow('está retirado');

      await source.query(`
        INSERT INTO users(email,username,password,name,lastname,ci)
          VALUES ('assistant@test.invalid','assistant','unused','Assistant','Fixture','synthetic-2');
        INSERT INTO enrollments(id_user,id_course,id_semester,role) VALUES (2,1,1,'ASSISTANT');
        UPDATE grade_schemes SET id_assistant_enrollment = 2 WHERE id_grade_scheme = 1;
        INSERT INTO grade_schemes(name) VALUES ('Esquema institucional');
        UPDATE courses SET id_grade_scheme = 2 WHERE id_course = 1;
        INSERT INTO grade_scheme_details(id_grade_scheme,id_grade_item,percentage,"order")
          SELECT 1,id_grade_item,0,3 FROM grade_items WHERE name = 'Prácticas';
        INSERT INTO grade_items(name, scope_course_id, scope_semester_id, normalized_name)
          VALUES ('Defensa',1,1,'defensa');
        INSERT INTO grade_scheme_details(id_grade_scheme,id_grade_item,percentage,"order")
          SELECT 1,id_grade_item,0,4 FROM grade_items WHERE name = 'Defensa';
        INSERT INTO attendance_sessions(id_assistant_enrollment,date) VALUES (2,'2026-04-15');
        INSERT INTO attendances(id_attendance_session,id_enrollment,status) VALUES (1,1,'PRESENT');
      `);
      const enrollments = new EnrollmentsService(
        source.getRepository(Enrollment),
        {} as UsersService,
        {} as SemestersService,
        {} as CoursesService,
      );
      for (const id of [1, 2]) {
        await expect(enrollments.getMyEnrollment(id, id)).rejects.toMatchObject({ code: '42703' });
      }
      source.migrations.push(academicTools);
      await source.runMigrations({ transaction: 'each' });
      await expect(enrollments.getMyEnrollment(1, 1)).resolves.toMatchObject({
        role: 'STUDENT',
        course: { gradeScheme: { name: 'Esquema institucional', details: [] } },
      });
      await expect(enrollments.getMyEnrollment(2, 2)).resolves.toMatchObject({
        role: 'ASSISTANT',
        attendanceEnabled: true,
        course: { gradeScheme: { name: 'Esquema institucional' } },
      });
      await expect(enrollments.getMyEnrollment(1, 2)).rejects.toMatchObject({ status: 404 });
      await source.query('UPDATE courses SET id_grade_scheme = NULL WHERE id_course = 1');
      await source.query(
        'UPDATE grade_schemes SET id_assistant_enrollment = NULL WHERE id_grade_scheme = 1',
      );
      await expect(enrollments.getMyEnrollment(1, 1)).resolves.toMatchObject({
        course: { gradeScheme: null },
      });
      await expect(enrollments.getMyEnrollment(2, 2)).resolves.toMatchObject({
        attendanceEnabled: true,
        course: { gradeScheme: null },
      });
      await source.query('UPDATE courses SET id_grade_scheme = 2 WHERE id_course = 1');
      await source.query(
        'UPDATE grade_schemes SET id_assistant_enrollment = 2 WHERE id_grade_scheme = 1',
      );
      const settings =
        'SELECT attendance_enabled, practices_enabled FROM grade_schemes WHERE id_assistant_enrollment = 2';
      expect(await source.query(settings)).toEqual([
        { attendance_enabled: true, practices_enabled: true },
      ]);

      const createSession =
        "INSERT INTO attendance_sessions(id_assistant_enrollment,date) VALUES (2,'2026-04-16')";
      const createActivity = `INSERT INTO activities(id_grade_scheme_detail,name,due_date,counts_toward_grade)
        SELECT id_grade_scheme_detail,'Informativa','2026-04-16',false FROM grade_scheme_details
        JOIN grade_items USING(id_grade_item) WHERE name = $1`;

      await source.query(`
        INSERT INTO attendance_sessions(
          id_assistant_enrollment, date, mode, starts_at, ends_at, opened_at,
          latitude, longitude, radius_meters, maximum_accepted_accuracy
        ) VALUES (2,'2026-04-17','GEOLOCATION',now() - interval '1 minute',
          now() + interval '4 minutes',now() - interval '1 minute',-19.5,-65.7,50,25)
      `);
      const disableAttendance = 'UPDATE grade_schemes SET attendance_enabled = false';
      await expect(source.query(disableAttendance)).rejects.toMatchObject({
        constraint: 'academic_tool_attendance_open',
      });
      await source.query(
        "UPDATE attendance_sessions SET closed_at = now() WHERE mode = 'GEOLOCATION'",
      );
      await source.query(disableAttendance);
      await expect(source.query(createSession)).rejects.toMatchObject({
        constraint: 'academic_tool_attendance',
      });
      await expect(source.query("UPDATE attendances SET status = 'ABSENT'")).rejects.toMatchObject({
        constraint: 'academic_tool_attendance',
      });
      await source.query(createActivity, ['Prácticas']);
      await source.query(`
        INSERT INTO grades(id_enrollment,id_grade_scheme_detail,id_activity,score)
        SELECT 1,id_grade_scheme_detail,id_activity,78.25 FROM activities WHERE name = 'Informativa'
      `);
      await source.query(
        'UPDATE grade_schemes SET attendance_enabled = true, practices_enabled = false',
      );
      await source.query(createSession);
      await expect(source.query(createActivity, ['Prácticas'])).rejects.toMatchObject({
        constraint: 'academic_tool_practices',
      });
      await expect(
        source.query('UPDATE grades SET score = 0 WHERE score = 78.25'),
      ).rejects.toMatchObject({
        constraint: 'academic_tool_practices',
      });
      await source.query('UPDATE grade_schemes SET attendance_enabled = false');
      await source.query(createActivity, ['Defensa']);
      await expect(source.undoLastMigration({ transaction: 'each' })).rejects.toThrow('perdería');
      expect(await source.query('SELECT status FROM attendances')).toEqual([{ status: 'PRESENT' }]);
      expect(await source.query('SELECT score::text FROM grades ORDER BY id_grade')).toEqual([
        { score: '92.50' },
        { score: '78.25' },
      ]);
      await source.query(
        'UPDATE grade_schemes SET attendance_enabled = true, practices_enabled = true',
      );
      await source.undoLastMigration({ transaction: 'each' });
      expect(await source.query('SELECT status FROM attendances')).toEqual([{ status: 'PRESENT' }]);
    } finally {
      await database.close();
    }
  }, 120000);

  it('migrates an empty database, repeats safely and matches all entity metadata', async () => {
    const database = await createSeedTestDatabase(pgBin!);
    try {
      const { source } = database;
      const environment = {
        ...process.env,
        DATABASE_URL: `postgresql://seeders_test@127.0.0.1:${database.port}/postgres`,
      };
      const cli = require.resolve('typeorm/cli-ts-node-commonjs.js');
      const cliOptions = { env: environment, windowsHide: true, timeout: 60000 };
      const shown = execFileSync(
        process.execPath,
        [cli, 'migration:show', '-d', 'src/database/datasource.ts'],
        cliOptions,
      ).toString();
      expect(shown.match(/\[ \]/g)).toHaveLength(source.migrations.length);
      await assertSafeMigrationPath(source);
      const applied = [...source.migrations];
      expect(
        execFileSync(
          process.execPath,
          [
            require.resolve('ts-node/dist/bin.js'),
            '-r',
            'tsconfig-paths/register',
            'src/database/run-migrations.ts',
          ],
          cliOptions,
        ).toString(),
      ).toContain(`Applied migrations: ${applied.length}`);
      expect(await source.runMigrations({ transaction: 'each' })).toEqual([]);
      expect(
        execFileSync(
          process.execPath,
          [cli, 'migration:run', '-d', 'src/database/datasource.ts', '--transaction', 'each'],
          cliOptions,
        ).toString(),
      ).toContain('No migrations are pending');
      if (process.env.MIGRATION_AUDIT_COMPILED === 'true') {
        expect(
          execFileSync(
            process.execPath,
            ['dist/database/run-migrations.js'],
            cliOptions,
          ).toString(),
        ).toContain('Applied migrations: 0');
        expect(
          execFileSync(
            process.execPath,
            [
              require.resolve('typeorm/cli.js'),
              'migration:show',
              '-d',
              'dist/database/datasource.js',
            ],
            cliOptions,
          )
            .toString()
            .match(/\[X\]/g),
        ).toHaveLength(source.migrations.length);
      }
      // Inspection only: never execute the generated synchronization SQL.
      const difference = await source.driver.createSchemaBuilder().log();
      expect(difference.upQueries.map((query) => query.query)).toEqual([]);
      // Exact final catalog, reviewable without access to an application database.
      const catalog: Record<string, unknown> = {};
      for (const [name, sql] of Object.entries({
        columns: `SELECT table_name, column_name, data_type, udt_name, is_nullable,
          column_default, character_maximum_length, numeric_precision, numeric_scale,
          datetime_precision FROM information_schema.columns WHERE table_schema = 'public'
          ORDER BY table_name, ordinal_position`,
        constraints: `SELECT conrelid::regclass::text AS table_name, conname, contype,
          pg_get_constraintdef(oid) AS definition FROM pg_constraint
          WHERE connamespace = 'public'::regnamespace ORDER BY table_name, conname`,
        indexes: `SELECT tablename, indexname, indexdef FROM pg_indexes
          WHERE schemaname = 'public' ORDER BY tablename, indexname`,
        enums: `SELECT t.typname, e.enumlabel, e.enumsortorder FROM pg_type t
          JOIN pg_enum e ON e.enumtypid = t.oid JOIN pg_namespace n ON n.oid = t.typnamespace
          WHERE n.nspname = 'public' ORDER BY t.typname, e.enumsortorder`,
        migrations: 'SELECT timestamp, name FROM migrations ORDER BY timestamp',
      })) {
        catalog[name] = await source.query(sql);
      }
      if (process.env.MIGRATION_AUDIT_EXPORT === 'true')
        writeFileSync('docs/migrations-schema.json', JSON.stringify(catalog, null, 2) + '\n');

      source.migrations.push(new AuditFailure1900000000000());
      await expect(source.runMigrations({ transaction: 'each' })).rejects.toThrow(
        'Intentional isolated migration failure',
      );
      expect(await source.query("SELECT to_regclass('audit_failure_probe') AS name")).toEqual([
        { name: null },
      ]);
      expect(await source.query('SELECT name FROM migrations')).toHaveLength(applied.length);
      source.migrations.pop();
      expect(await source.runMigrations({ transaction: 'each' })).toEqual([]);
      await expect(revertReviewedMigration(source)).rejects.toThrow(
        'ROLLBACK_BLOCKED: AcademicRoleScope1796688000000',
      );
      expect(await source.query("SELECT to_regclass('audit_logs') AS name")).toEqual([
        { name: 'audit_logs' },
      ]);
      expect(
        await source.query(
          `SELECT column_name FROM information_schema.columns
           WHERE table_schema = 'public' AND table_name = 'attendance_sessions'
             AND column_name = 'activity'`,
        ),
      ).toEqual([{ column_name: 'activity' }]);
      expect(await source.query('SELECT name FROM migrations')).toHaveLength(applied.length);
    } finally {
      await database.close();
    }
  }, 120000);

  it('demonstrates that the historical ASSITANT cast fails atomically with existing rows', async () => {
    const database = await createSeedTestDatabase(pgBin!);
    try {
      const { source } = database;
      const migrations = [...source.migrations].sort((a, b) =>
        a.constructor.name.slice(-13).localeCompare(b.constructor.name.slice(-13)),
      );
      source.migrations.splice(0, source.migrations.length, ...migrations);
      source.migrations.splice(4);
      await source.runMigrations({ transaction: 'each' });
      await source.query(`INSERT INTO user_courses ("relationType") VALUES ('ASSITANT')`);
      source.migrations.push(migrations[4]);
      await expect(assertSafeMigrationPath(source)).rejects.toThrow('MIGRATION_BLOCKED:');
      await expect(source.runMigrations({ transaction: 'each' })).rejects.toThrow(/ASSITANT/);
      expect(await source.query('SELECT "relationType" FROM user_courses')).toEqual([
        { relationType: 'ASSITANT' },
      ]);
      expect(await source.query('SELECT name FROM migrations')).toHaveLength(4);
    } finally {
      await database.close();
    }
  }, 120000);

  it('demonstrates publication data loss in the unchanged historical migration', async () => {
    const database = await createSeedTestDatabase(pgBin!);
    try {
      const { source } = database;
      const migrations = [...source.migrations].sort((a, b) =>
        a.constructor.name.slice(-13).localeCompare(b.constructor.name.slice(-13)),
      );
      source.migrations.splice(0, source.migrations.length, ...migrations);
      source.migrations.splice(13);
      await source.runMigrations({ transaction: 'each' });
      await source.query(`INSERT INTO activities (name, due_date, published_at)
        VALUES ('Historical publication', '2026-10-01', '2026-09-01T14:00:00Z')`);
      source.migrations.push(migrations[13]);
      await expect(assertSafeMigrationPath(source)).rejects.toThrow('MIGRATION_BLOCKED:');
      await source.runMigrations({ transaction: 'each' });
      expect(await source.query('SELECT publication_date FROM activities')).toEqual([
        { publication_date: null },
      ]);
    } finally {
      await database.close();
    }
  }, 120000);
});
