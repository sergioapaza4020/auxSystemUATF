import { createAcademicTestDatabase } from '../../../test/academic-postgres';
import { CourseRelations } from '@common/enums/courseRelations';
import { AuditLog } from 'src/entities/audit/audit-log.entity';
import { BulkOperation } from 'src/entities/bulk-operations/bulk-operation.entity';
import { BulkOperationRow } from 'src/entities/bulk-operations/bulk-operation-row.entity';
import { Course } from 'src/entities/courses/courses.entity';
import { Enrollment } from 'src/entities/enrollments/enrollments.entity';
import { Permission } from 'src/entities/permissions/permissions.entity';
import { Role } from 'src/entities/roles/roles.entity';
import { Semester } from 'src/entities/semesters/semester.entity';
import { User } from 'src/entities/users/users.entity';
import { UserSession } from 'src/entities/user-sessions/user-sessions.entity';
import { BulkOperationsService } from '../bulk-operations/bulk-operations.service';
import { CoursesService } from '../courses/courses.service';
import { EnrollmentsService } from '../enrollments/enrollments.service';
import { PermissionsService } from '../permissions/permissions.service';
import { RolesService } from '../roles/roles.service';
import { SemestersService } from '../semesters/semesters.service';
import { SessionsService } from '../sessions/sessions.service';
import { UsersService } from '../users/users.service';

const pgBin = process.env.ATTENDANCE_TEST_PG_BIN;
(pgBin ? describe : describe.skip)('Administrative evidence on disposable PostgreSQL', () => {
  let database: Awaited<ReturnType<typeof createAcademicTestDatabase>>;
  let permissions: PermissionsService;
  let roles: RolesService;
  let users: UsersService;
  let sessions: SessionsService;
  let enrollments: EnrollmentsService;
  const actorId = 1;

  beforeAll(async () => {
    database = await createAcademicTestDatabase(pgBin!);
    const { source } = database;
    const identity: unknown = await source.query(
      'SELECT current_database() AS db, host(inet_server_addr()) AS host',
    );
    expect(identity).toEqual([{ db: 'postgres', host: '127.0.0.1' }]);
    permissions = new PermissionsService(source.getRepository(Permission));
    roles = new RolesService(source.getRepository(Role), permissions);
    users = new UsersService(
      source.getRepository(User),
      roles,
      new BulkOperationsService(
        source.getRepository(BulkOperation),
        source.getRepository(BulkOperationRow),
      ),
    );
    sessions = new SessionsService(source.getRepository(UserSession));
    enrollments = new EnrollmentsService(
      source.getRepository(Enrollment),
      users,
      new SemestersService(source.getRepository(Semester)),
      new CoursesService(source.getRepository(Course)),
    );
  }, 120000);

  afterAll(async () => database?.close(), 45000);

  it('serializes role assignments and captures only effective private account changes', async () => {
    const started = performance.now();
    const student = await roles.create({ name: 'STUDENT', permissionNames: [] }, actorId);
    const director = await roles.create({ name: 'DIRECTOR', permissionNames: [] }, actorId);
    const assistant = await roles.create({ name: 'ASSISTANT', permissionNames: [] }, actorId);
    const user = await users.create(
      {
        name: 'Fixture',
        lastname: 'Private',
        username: 'synthetic-audit-user',
        ci: 'private-ci',
        ru: 'private-ru',
        email: 'sensitive-account@example.test',
        password: 'Invented-secret-123!',
        roleNames: [student.name],
      },
      actorId,
    );
    const target = user.idUser;
    await Promise.all([
      users.assignRoles(target, [director.name], 1),
      users.assignRoles(target, [assistant.name], 2),
    ]);
    await users.update(target, { email: 'changed-private@example.test' }, actorId);
    await users.update(target, { email: 'changed-private@example.test' }, actorId);
    const evidence = database.source.getRepository(AuditLog);
    const changes = await evidence.findBy({ entityType: 'USER_ROLE', entityId: String(target) });
    const first = changes.find(
      (event) => event.before?.roleIds instanceof Array && event.before.roleIds.length === 1,
    );
    const second = changes.find((event) => event.eventId !== first?.eventId);
    expect(changes).toHaveLength(2);
    expect(second?.before).toEqual(first?.after);
    expect(second?.after).toEqual({
      roleIds: [student.idRole, director.idRole, assistant.idRole].sort((a, b) => a - b),
    });
    const account = await evidence.findBy({ entityType: 'USER', entityId: String(target) });
    expect(account).toHaveLength(2);
    expect(account.find((event) => event.action === 'UPDATE')?.after).toMatchObject({
      emailChanged: true,
    });
    for (const privateValue of [
      'Invented-secret',
      'sensitive-account',
      'changed-private',
      'private-ci',
      'private-ru',
    ])
      expect(JSON.stringify(account)).not.toContain(privateValue);
    process.stdout
      .write(`AUDIT administrative account scenario ms ${Math.round(performance.now() - started)}
`);
  });

  it('serializes permission additions and rolls back a failed role permission replacement', async () => {
    const one = await permissions.create(
      { name: 'synthetic.one', description: 'Synthetic' },
      actorId,
    );
    const two = await permissions.create(
      { name: 'synthetic.two', description: 'Synthetic' },
      actorId,
    );
    const role = await roles.create({ name: 'AUDIT TEST ROLE', permissionNames: [] }, actorId);
    const idRole = role.idRole;
    await Promise.all([
      roles.assignPermissions(idRole, [one.name], 1),
      roles.assignPermissions(idRole, [two.name], 2),
    ]);
    const { source } = database;
    const owned = source.getRepository(Role);
    const audit = source.getRepository(AuditLog);
    const changes = await audit.findBy({ entityType: 'ROLE_PERMISSION', entityId: String(idRole) });
    const first = changes.find(
      (event) =>
        Array.isArray(event.before?.permissionIds) && event.before.permissionIds.length === 0,
    );
    expect(changes).toHaveLength(2);
    expect(changes.find((event) => event !== first)?.before).toEqual(first?.after);
    await source.query(
      "ALTER TABLE audit_logs ADD CONSTRAINT admin_audit_test CHECK (entity_type <> 'ROLE' OR action <> 'UPDATE')",
    );
    try {
      await expect(
        roles.update(idRole, { name: role.name, permissionNames: [] }, actorId),
      ).rejects.toThrow('admin_audit_test');
    } finally {
      await source.query('ALTER TABLE audit_logs DROP CONSTRAINT admin_audit_test');
    }
    const persisted = await owned.findOneOrFail({
      where: { idRole },
      relations: { permissions: true },
    });
    expect(persisted.permissions.map((permission) => permission.idPermission).sort()).toEqual(
      [one.idPermission, two.idPermission].sort(),
    );
  });

  it('audits one effective concurrent revocation and keeps both academic contexts', async () => {
    const { source } = database;
    const [session]: { id_session: number }[] = await source.query(
      "INSERT INTO user_sessions(id_user, refresh_token, expires_at, is_active) VALUES(2,'hidden-refresh-value',now() + interval '1 day',true) RETURNING id_session",
    );
    await Promise.all([
      sessions.revokeSessionById(session.id_session, { idUser: 1 }),
      sessions.revokeSessionById(session.id_session, { idUser: 3 }),
    ]);
    const audit = source.getRepository(AuditLog);
    const related = await audit.findBy({ entityType: 'USER_SESSION', entityId: '2' });
    expect(related).toHaveLength(1);
    expect(related[0]).toMatchObject({ after: { single: true, revokedCount: 1 } });
    expect(JSON.stringify(related)).not.toContain('hidden-refresh-value');

    const student =
      (await roles.getOneByName('STUDENT')) ??
      (await roles.create({ name: 'STUDENT', permissionNames: [] }, actorId));
    await users.assignRoles(2, [student.name], actorId);
    const year = new Date().getUTCFullYear();
    const changed = await enrollments.update(
      2,
      { courseCode: 'FOREIGN', role: CourseRelations.STUDENT, semester: `II-${year}` },
      actorId,
    );
    expect(changed.course.idCourse).toBe(2);
    const events = await audit.findBy({ entityType: 'ENROLLMENT', entityId: '2' });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      courseId: 2,
      semesterId: 1,
      before: { courseId: 1 },
      after: { courseId: 2 },
    });
  });

  it('rolls back user, sessions and enrollment when their audit write fails', async () => {
    const { source } = database;
    const [session]: { id_session: number }[] = await source.query(
      "INSERT INTO user_sessions(id_user, refresh_token, expires_at, is_active) VALUES(4,'synthetic-rollback',now() + interval '1 day',true) RETURNING id_session",
    );
    await source.query(
      "ALTER TABLE audit_logs ADD CONSTRAINT admin_audit_test CHECK (entity_type NOT IN ('USER','USER_SESSION','ENROLLMENT')) NOT VALID",
    );
    try {
      await expect(users.delete(4, actorId)).rejects.toThrow('admin_audit_test');
      await expect(
        sessions.revokeSessionById(session.id_session, { idUser: actorId }),
      ).rejects.toThrow('admin_audit_test');
      await expect(sessions.revokeAllSessions(4, undefined, actorId)).rejects.toThrow(
        'admin_audit_test',
      );
      await expect(enrollments.delete(4, actorId)).rejects.toThrow('admin_audit_test');
    } finally {
      await source.query('ALTER TABLE audit_logs DROP CONSTRAINT admin_audit_test');
    }
    const owner = await source.getRepository(User).findOneByOrFail({ idUser: 4 });
    const mark = await source.getRepository(Enrollment).findOneByOrFail({ idEnrollment: 4 });
    const device = await source
      .getRepository(UserSession)
      .findOneByOrFail({ idSession: session.id_session });
    expect([owner.isActive, mark.isActive, device.isActive]).toEqual([true, true, true]);
  });

  it('preserves authorization catalog lifecycle and soft enrollment state changes', async () => {
    const permission = await permissions.create(
      { name: 'Lifecycle Permission', description: 'reserved catalog description' },
      actorId,
    );
    const role = await roles.create(
      { name: 'Lifecycle Test Role', permissionNames: [permission.name] },
      actorId,
    );
    await permissions.update(permission.idPermission, { name: permission.name }, actorId);
    await permissions.delete(permission.idPermission, actorId);
    await permissions.reactivate(permission.idPermission, actorId);
    await roles.delete(role.idRole, actorId);
    await roles.reactivate(role.idRole, actorId);
    await users.delete(4, actorId);
    await users.reactivate(4, actorId);
    const student = await roles.getOneByName('STUDENT');
    if (!student) throw new Error('The synthetic student role is missing');
    await users.assignRoles(4, [student.name], actorId);
    await enrollments.delete(4, actorId);
    await enrollments.reactivate(4, actorId);
    const audit = database.source.getRepository(AuditLog);
    const permissionEvents = await audit.findBy({
      entityType: 'PERMISSION',
      entityId: String(permission.idPermission),
    });
    expect(permissionEvents).toHaveLength(3);
    expect(JSON.stringify(permissionEvents)).not.toContain('reserved catalog description');
    for (const [entityType, id] of [
      ['PERMISSION', permission.idPermission],
      ['ROLE', role.idRole],
      ['USER', 4],
      ['ENROLLMENT', 4],
    ] as const) {
      const events = await audit.findBy({ entityType, entityId: String(id), action: 'UPDATE' });
      expect(
        events.some((event) => event.before?.isActive === true && event.after?.isActive === false),
      ).toBe(true);
      expect(
        events.some((event) => event.before?.isActive === false && event.after?.isActive === true),
      ).toBe(true);
    }
  });
});
