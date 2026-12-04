import { AuditService } from '../audit/audit.service';
import { ForbiddenException } from '@nestjs/common';
import { EntityManager, FindManyOptions, Repository } from 'typeorm';
import { Grade } from 'src/entities/grades/grades.entity';
import { Enrollment } from 'src/entities/enrollments/enrollments.entity';

import { EnrollmentsService } from '../enrollments/enrollments.service';
import { GradesService } from './grades.service';

function fixture() {
  const allGrades = Array.from({ length: 150 }, (_, idGrade) => ({ idGrade, score: 75 }));
  const grades = {
    find: jest
      .fn<Promise<typeof allGrades>, [FindManyOptions<Grade>]>()
      .mockResolvedValue(allGrades),
  };
  const students = {
    findOne: jest.fn().mockResolvedValue({ idEnrollment: 10, user: { idUser: 5 } }),
  };
  const access = { getManagedEnrollment: jest.fn().mockResolvedValue({ idEnrollment: 10 }) };
  const service = new GradesService(
    grades as unknown as Repository<Grade>,
    students as unknown as Repository<Enrollment>,
    access as unknown as EnrollmentsService,
    new AuditService(),
  );
  return { service, grades, access, allGrades };
}

describe('Individual grades read', () => {
  it('returns all individual grades while checking access without the unused course scheme', async () => {
    const f = fixture();
    expect(await f.service.getByEnrollment(2, 10)).toEqual(f.allGrades);
    expect(f.access.getManagedEnrollment).toHaveBeenCalledWith(2, 10, false);
    expect(f.grades.find.mock.calls[0][0].where).toContainEqual(
      expect.objectContaining({ enrollment: { idEnrollment: 10 } }),
    );
    expect(f.grades.find.mock.calls[0][0]).not.toHaveProperty('take');
  });
  it('does not read grades after a failed ownership check', async () => {
    const f = fixture();
    f.access.getManagedEnrollment.mockRejectedValue(new ForbiddenException());
    await expect(f.service.getByEnrollment(99, 10)).rejects.toBeInstanceOf(ForbiddenException);
    expect(f.grades.find).not.toHaveBeenCalled();
  });
  it('preserves the student own-enrollment path', async () => {
    const f = fixture();
    expect(await f.service.getByEnrollment(5, 10)).toEqual(f.allGrades);
    expect(f.access.getManagedEnrollment).not.toHaveBeenCalled();
  });
});

describe('Individual grade audit write contract', () => {
  function writeFixture() {
    const grade = {
      idGrade: 6,
      score: 65,
      enrollment: { idEnrollment: 10, user: { idUser: 7 } },
      activity: null,
      gradeSchemeDetail: { idGradeSchemeDetail: 4, isActive: true },
    };
    const snapshot = {
      score: '85.00',
      enrollmentId: 10,
      activityId: null,
      criterionId: 4,
      courseId: 2,
      semesterId: 3,
      group: 0,
      assistantEnrollmentId: null,
    };
    const builder = {
      innerJoin: jest.fn().mockReturnThis(),
      leftJoin: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getRawOne: jest.fn().mockResolvedValue(snapshot),
    };
    const repository = {
      findOne: jest.fn().mockResolvedValue(grade),
      save: jest.fn().mockResolvedValue(grade),
      remove: jest.fn().mockImplementation(() => {
        delete (grade as Partial<typeof grade>).idGrade;
        return Promise.resolve(grade);
      }),
      createQueryBuilder: jest.fn().mockReturnValue(builder),
    };
    const manager = {
      query: jest.fn(),
      getRepository: jest.fn().mockReturnValue(repository),
      transaction: (write: (manager: EntityManager) => Promise<unknown>) =>
        write(manager as unknown as EntityManager),
    };
    const audit = {
      record: jest.fn().mockResolvedValue({ status: 'INSERTED' }),
      recordMany: jest.fn(),
    };
    const access = { getManagedEnrollment: jest.fn() };
    const service = new GradesService(
      { manager } as unknown as Repository<Grade>,
      {} as Repository<Enrollment>,
      access as unknown as EnrollmentsService,
      audit,
    );
    return { service, repository, manager, grade, snapshot, audit, access };
  }

  it('uses the locked prior value and the persisted score for an update', async () => {
    const f = writeFixture();
    await expect(f.service.update(7, 6, { score: 85.001 })).resolves.toBe(f.grade);
    expect(f.repository.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ lock: { mode: 'pessimistic_write', tables: ['grades'] } }),
    );
    expect(f.audit.record).toHaveBeenCalledWith(
      f.manager,
      expect.objectContaining({
        entityId: 6,
        actor: { type: 'USER', id: 7 },
        action: 'UPDATE',
        before: { score: 65, enrollmentId: 10, activityId: null, criterionId: 4 },
        after: { score: '85.00', enrollmentId: 10, activityId: null, criterionId: 4 },
      }),
    );
  });

  it('keeps the grade ID and previous snapshot after physical removal', async () => {
    const f = writeFixture();
    f.snapshot.score = '0.00';
    await expect(f.service.remove(7, 6)).resolves.toEqual({
      message: 'La calificación se eliminó correctamente.',
    });
    expect(f.grade.idGrade).toBeUndefined();
    expect(f.audit.record).toHaveBeenCalledWith(
      f.manager,
      expect.objectContaining({
        entityId: 6,
        action: 'DELETE',
        before: { score: '0.00', enrollmentId: 10, activityId: null, criterionId: 4 },
        after: null,
      }),
    );
  });

  it('propagates an audit write failure to the transaction owner', async () => {
    const f = writeFixture();
    f.audit.record.mockRejectedValueOnce(new Error('audit unavailable'));
    await expect(f.service.remove(7, 6)).rejects.toThrow('audit unavailable');
  });
});
