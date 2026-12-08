import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { EntityManager } from 'typeorm';
import type { JwtPayload } from '@common/types/jwt-payload.type';
import { CourseRelations } from '@common/enums/courseRelations';
import { User } from 'src/entities/users/users.entity';
import { Course } from 'src/entities/courses/courses.entity';

export async function requireAdministrativeCareer(manager: EntityManager, actor: JwtPayload) {
  if (!actor.roles.includes('ADMIN')) throw new ForbiddenException();
  const repository = manager.getRepository(User);
  const admin = await repository.findOne({
    where: { idUser: actor.idUser, isActive: true },
    lock: { mode: 'pessimistic_write' },
  });
  if (!admin) throw new ForbiddenException();
  const assigned = await repository.findOne({
    where: { idUser: actor.idUser, roles: { name: 'ADMIN', isActive: true } },
    relations: { adminCareer: true },
  });
  if (!assigned?.adminCareer?.isActive)
    throw new ForbiddenException('Falta una carrera administrativa activa.');
  return assigned.adminCareer.idCareer;
}

export async function assertManagedMember(
  manager: EntityManager,
  idCareer: number,
  idUser: number,
) {
  const account = await manager.getRepository(User).findOne({
    where: { idUser, careers: { idCareer } },
    relations: { roles: true },
  });
  const managedRoles = new Set(['STUDENT', 'ASSISTANT', 'TEACHER']);
  if (!account?.roles.length || account.roles.some(({ name }) => !managedRoles.has(name)))
    throw new NotFoundException('Usuario no encontrado en la carrera administrativa.');
}

export async function assertManagedEnrollment(
  manager: EntityManager,
  idCareer: number,
  data: { role: CourseRelations; user: Pick<User, 'idUser'>; course: Pick<Course, 'idCourse'> },
) {
  if (
    ![CourseRelations.STUDENT, CourseRelations.ASSISTANT, CourseRelations.TEACHER].includes(
      data.role,
    )
  )
    throw new ForbiddenException('La asignación institucional no se administra como matrícula.');
  const [member, course] = await Promise.all([
    manager.getRepository(User).existsBy({ idUser: data.user.idUser, careers: { idCareer } }),
    manager
      .getRepository(Course)
      .existsBy({ idCourse: data.course.idCourse, career: { idCareer } }),
  ]);
  if (!member || !course) throw new NotFoundException('Recurso académico no encontrado.');
}
