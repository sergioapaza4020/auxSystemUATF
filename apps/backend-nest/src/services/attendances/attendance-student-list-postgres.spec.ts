import { createAcademicTestDatabase } from '../../../test/academic-postgres';
import { AttendancesService } from './attendances.service';
import { AttendanceSession } from 'src/entities/attendance/attendance-session.entity';
import { Attendance } from 'src/entities/attendance/attendance.entity';
import { Enrollment } from 'src/entities/enrollments/enrollments.entity';
import { AttendanceSessionMode as Mode } from '@common/enums/attendanceSessionMode';
import { attendanceAcademicDate } from '@common/utils/attendance-session-policy';

const pgBin = process.env.ATTENDANCE_TEST_PG_BIN;
(pgBin ? describe : describe.skip)('Student discovery across modes, isolated PostgreSQL', () => {
  let database: Awaited<ReturnType<typeof createAcademicTestDatabase>>;
  let service: AttendancesService;
  beforeAll(async () => {
    database = await createAcademicTestDatabase(pgBin!);
    service = new AttendancesService(
      database.source.getRepository(AttendanceSession),
      database.source.getRepository(Attendance),
      database.source.getRepository(Enrollment),
    );
  }, 120000);
  afterAll(async () => {
    await database?.close();
  }, 45000);

  async function session(mode: Mode, offset = -1000, duration = 3600000) {
    const start = new Date(Date.now() + offset);
    const geo = mode !== Mode.QR;
    return database.source.getRepository(AttendanceSession).save({
      assistantEnrollment: { idEnrollment: 1 },
      mode,
      date: attendanceAcademicDate(start) as unknown as Date,
      startsAt: start,
      endsAt: new Date(start.getTime() + duration),
      openedAt: new Date(Math.min(Date.now(), start.getTime())),
      latitude: geo ? '-19.57' : null,
      longitude: geo ? '-65.75' : null,
      radiusMeters: geo ? 100 : null,
      maximumAcceptedAccuracy: geo ? 50 : null,
    });
  }

  it.each([Mode.GEOLOCATION, Mode.QR, Mode.GEOLOCATION_QR])(
    'lists open and scheduled %s only for the student academic scope',
    async (mode) => {
      const open = await session(mode);
      const scheduled = await session(mode, 3600000);
      const list = await service.getOwnEligibleSessions(2, 2);
      expect(
        list.data.find((item) => item.idAttendanceSession === open.idAttendanceSession),
      ).toMatchObject({ mode, state: 'OPEN' });
      expect(
        list.data.find((item) => item.idAttendanceSession === scheduled.idAttendanceSession),
      ).toMatchObject({ mode, state: 'SCHEDULED' });
      expect((await service.getOwnEligibleSessions(4, 4)).data).toEqual([]);
      await expect(service.getOwnEligibleSessions(3, 2)).rejects.toMatchObject({
        response: { code: 'NOT_ENROLLED' },
      });
      if (mode !== Mode.GEOLOCATION) {
        await expect(
          service.checkIn(2, open.idAttendanceSession, {
            latitude: -19.57,
            longitude: -65.75,
            accuracy: 10,
          }),
        ).rejects.toMatchObject({ response: { code: 'SESSION_NOT_GEOLOCATION' } });
      }
    },
  );
  it('retains own previous mark and excludes drafts, ended windows and cancelled sessions', async () => {
    const marked = await session(Mode.GEOLOCATION_QR);
    await database.source.query(
      "INSERT INTO attendances(id_attendance_session,id_enrollment,status) VALUES($1,2,'PRESENT')",
      [marked.idAttendanceSession],
    );
    const expired = await session(Mode.QR, -7200000);
    // An activated expired session must have an opening time inside its original window.
    await database.source.query(
      'UPDATE attendance_sessions SET opened_at=starts_at WHERE id_attendance_session=$1',
      [expired.idAttendanceSession],
    );
    const draft = await service.createSession(1, {
      enrollmentId: 1,
      date: attendanceAcademicDate(new Date()),
      mode: Mode.QR,
    });
    const cancelled = await session(Mode.QR, 3600000);
    await database.source.query(
      'UPDATE attendance_sessions SET cancelled_at=opened_at WHERE id_attendance_session=$1',
      [cancelled.idAttendanceSession],
    );
    const list = await service.getOwnEligibleSessions(2, 2);
    expect(
      list.data.find((item) => item.idAttendanceSession === marked.idAttendanceSession),
    ).toMatchObject({ alreadyRegistered: true, ownStatus: 'PRESENT' });
    expect(list.data.map((item) => item.idAttendanceSession)).not.toEqual(
      expect.arrayContaining([
        expired.idAttendanceSession,
        draft.idAttendanceSession,
        cancelled.idAttendanceSession,
      ]),
    );
    for (const id of [
      expired.idAttendanceSession,
      draft.idAttendanceSession,
      cancelled.idAttendanceSession,
    ])
      expect(list.data.some((item) => item.idAttendanceSession === id)).toBe(false);
    expect(JSON.stringify(list)).not.toMatch(/latitude|longitude|radiusMeters|token/);
  });
});
