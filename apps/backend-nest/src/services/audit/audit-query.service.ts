import { Course } from 'src/entities/courses/courses.entity';
import { Semester } from 'src/entities/semesters/semester.entity';
import { Career } from 'src/entities/careers/careers.entity';
import { Faculty } from 'src/entities/faculties/faculties.entity';
import { Enrollment } from 'src/entities/enrollments/enrollments.entity';
import type { AuditLookupKind } from 'src/dtos/audit/audit-lookup.dto';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { In, Repository } from 'typeorm';
import type { JwtPayload } from '@common/types/jwt-payload.type';
import { AuditQueryDto } from 'src/dtos/audit/audit-query.dto';
import { AuditLog } from 'src/entities/audit/audit-log.entity';
import { User } from 'src/entities/users/users.entity';
import { publicAuditState } from './audit-event';

const listColumns = [
  'eventId',
  'schemaVersion',
  'occurredAt',
  'module',
  'action',
  'entityType',
  'entityId',
  'outcome',
  'actorId',
  'actorType',
  'actorRole',
  'executorId',
  'facultyId',
  'careerId',
  'courseId',
  'semesterId',
  'group',
  'enrollmentId',
  'attendanceSessionId',
  'operationId',
  'correlationId',
] as const;
const filters = [
  'module',
  'action',
  'entityType',
  'entityId',
  'outcome',
  'actorId',
  'facultyId',
  'careerId',
  'courseId',
  'semesterId',
  'enrollmentId',
  'operationId',
  'correlationId',
] as const;
type AuditListRow = Pick<AuditLog, (typeof listColumns)[number]>;
type Cursor = { at: string; id: string; key: string };

const day = 86400000;
function time(value: string) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== value)
    throw new BadRequestException('Fecha de auditoría inválida.');
  return date;
}

function signature(payload: string) {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret) throw new Error('JWT_ACCESS_SECRET is required for audit pagination');
  return createHmac('sha256', secret).update('audit-cursor:v1:').update(payload).digest();
}

function unpack(value: string, key: string): Cursor {
  try {
    const [payload, mac] = value.split('.');
    const supplied = Buffer.from(mac, 'base64url');
    const expected = signature(payload);
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected))
      throw new Error();
    const parsed: unknown = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (
      typeof parsed !== 'object' ||
      parsed === null ||
      !('key' in parsed) ||
      parsed.key !== key ||
      !('at' in parsed) ||
      typeof parsed.at !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(parsed.at) ||
      !('id' in parsed) ||
      typeof parsed.id !== 'string' ||
      !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(parsed.id)
    )
      throw new Error();
    return { at: parsed.at, id: parsed.id, key };
  } catch {
    throw new BadRequestException('El cursor de auditoría no corresponde a esta consulta.');
  }
}

function pack(cursor: Cursor) {
  const payload = Buffer.from(JSON.stringify(cursor)).toString('base64url');
  return `${payload}.${signature(payload).toString('base64url')}`;
}

function listRow(row: AuditListRow): AuditListRow {
  return Object.fromEntries(listColumns.map((field) => [field, row[field]])) as AuditListRow;
}

@Injectable()
export class AuditQueryService {
  constructor(@InjectRepository(AuditLog) private readonly logs: Repository<AuditLog>) {}

  private currentGlobalRole(actor: JwtPayload) {
    return this.logs.manager
      .getRepository(User)
      .createQueryBuilder('account')
      .innerJoin('account.roles', 'role')
      .where('account.idUser = :auditActor AND account.isActive = true', {
        auditActor: actor.idUser,
      })
      .andWhere('role.name = :auditRole AND role.isActive = true AND role.deletedAt IS NULL', {
        auditRole: 'SUPERADMIN',
      });
  }

  private async assertGlobal(actor: JwtPayload) {
    if (!actor?.roles?.includes('SUPERADMIN') || !(await this.currentGlobalRole(actor).getExists()))
      throw new ForbiddenException('No tienes acceso al registro de auditoría.');
  }

  private async authorizedQuery(actor: JwtPayload) {
    await this.assertGlobal(actor);
    const role = this.currentGlobalRole(actor).select('1');
    return this.logs
      .createQueryBuilder('audit')
      .select(listColumns.map((field) => `audit.${field}`))
      .andWhere(`EXISTS (${role.getQuery()})`, role.getParameters());
  }

  private async responsibleUsers(rows: readonly AuditListRow[]) {
    const ids = [
      ...new Set(
        rows.flatMap((row) =>
          row.actorType === 'USER' && row.actorId !== null ? [row.actorId] : [],
        ),
      ),
    ];
    if (!ids.length) return new Map<number, { id: number; name: string }>();
    const users = await this.logs.manager.getRepository(User).find({
      where: { idUser: In(ids) },
      select: { idUser: true, name: true, lastname: true },
    });
    return new Map(
      users.flatMap((user) => {
        const name = [user.name, user.lastname].filter(Boolean).join(' ').trim();
        return name ? [[user.idUser, { id: user.idUser, name }] as const] : [];
      }),
    );
  }

  async list(actor: JwtPayload, input: AuditQueryDto) {
    const query = await this.authorizedQuery(actor);
    const today = Math.floor(Date.now() / day) * day;
    const to = input.to
      ? time(input.to)
      : input.from
        ? new Date(time(input.from).getTime() + 30 * day)
        : new Date(today + day);
    const from = input.from ? time(input.from) : new Date(to.getTime() - 30 * day);
    if (to <= from || to.getTime() - from.getTime() > 93 * day)
      throw new BadRequestException('Selecciona un rango de auditoría de hasta 93 días.');
    const limit = input.limit ?? 50;
    const values = filters.map((field) => [field, input[field]] as const);
    const key = createHash('sha256')
      .update(JSON.stringify([actor.idUser, from, to, limit, values]))
      .digest('hex');
    query.andWhere('audit.occurredAt >= :from AND audit.occurredAt < :to', { from, to });
    for (const [field, value] of values)
      if (value !== undefined) query.andWhere(`audit.${field} = :${field}`, { [field]: value });
    if (input.cursor) {
      const { at, id } = unpack(input.cursor, key);
      query.andWhere(
        '(audit.occurredAt, audit.eventId) < (CAST(:at AS timestamptz), CAST(:id AS uuid))',
        { at, id },
      );
    }
    const { entities, raw } = await query
      .addSelect(
        `to_char(audit.occurred_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
        'cursor_at',
      )
      .orderBy('audit.occurredAt', 'DESC')
      .addOrderBy('audit.eventId', 'DESC')
      .limit(limit + 1)
      .getRawAndEntities<{ cursor_at: string }>();
    const hasNextPage = entities.length > limit;
    const visible = entities.slice(0, limit);
    const responsible = await this.responsibleUsers(visible);
    return {
      data: visible.map((row) => ({
        ...listRow(row),
        responsibleUser: row.actorId === null ? null : (responsible.get(row.actorId) ?? null),
      })),
      meta: {
        hasNextPage,
        nextCursor: hasNextPage
          ? pack({ key, at: raw[limit - 1].cursor_at, id: entities[limit - 1].eventId })
          : null,
      },
    };
  }

  async options(actor: JwtPayload, kind: AuditLookupKind, term = '') {
    await this.assertGlobal(actor);
    const manager = this.logs.manager;
    const catalog = {
      users: [
        User,
        'idUser',
        "concat_ws(' ', item.name, item.lastname)",
        "concat('#', item.idUser)",
      ],
      courses: [Course, 'idCourse', 'item.name', 'item.code'],
      faculties: [Faculty, 'idFaculty', 'item.name', null],
      careers: [Career, 'idCareer', 'item.name', null],
      semesters: [Semester, 'idSemester', "concat(item.period, '-', item.year)", null],
    } as const;
    const [entity, id, label, hint] = catalog[kind];
    const role = this.currentGlobalRole(actor).select('1');
    return manager
      .createQueryBuilder(entity, 'item')
      .select(`item.${id}`, 'id')
      .addSelect(label, 'label')
      .addSelect(hint ?? 'NULL', 'hint')
      .where(`EXISTS (${role.getQuery()})`, role.getParameters())
      .andWhere(`strpos(lower(concat_ws(' ', ${label}, ${hint ?? 'NULL'})), lower(:term)) > 0`, {
        term: term.trim(),
      })
      .orderBy(label, 'ASC')
      .addOrderBy(`item.${id}`, 'ASC')
      .limit(20)
      .getRawMany<{ id: number; label: string; hint: string | null }>();
  }

  async academicContext(actor: JwtPayload, eventId: string) {
    const query = await this.authorizedQuery(actor);
    const event = await query
      .addSelect(['audit.before', 'audit.after'])
      .andWhere('audit.eventId = :eventId', { eventId })
      .getOne();
    if (!event) throw new NotFoundException('Evento de auditoría no encontrado.');

    const manager = this.logs.manager;
    const number = (value: unknown) =>
      typeof value === 'number' && Number.isSafeInteger(value) ? value : null;
    const snapshot = (state: AuditLog['before'], historical = false) => ({
      courseId: number(state?.courseId) ?? (historical ? null : event.courseId),
      semesterId: number(state?.semesterId) ?? (historical ? null : event.semesterId),
      group: number(state?.group) ?? (historical ? null : event.group),
      careerId: number(state?.careerId) ?? (historical ? null : event.careerId),
      facultyId: historical ? null : event.facultyId,
      userId: event.entityType === 'ENROLLMENT' ? number(state?.userId) : null,
      academicRole: typeof state?.academicRole === 'string' ? state.academicRole : null,
    });
    const contextual = ['ENROLLMENT', 'USER'].includes(event.entityType);
    const previous = contextual
      ? publicAuditState(event.schemaVersion, event.entityType, event.before)
      : null;
    const next = contextual
      ? publicAuditState(event.schemaVersion, event.entityType, event.after)
      : null;
    const prior = snapshot(previous, true);
    const current = snapshot(next ?? previous);
    const changed =
      !!previous &&
      !!next &&
      Object.keys(prior).some((key) => {
        const field = key as keyof typeof prior;
        return field !== 'facultyId' && previous[field] !== next[field];
      });

    const resolve = async (values: typeof current, enrollmentId: number | null) => {
      const [course, semester, career, faculty, enrollment] = await Promise.all([
        values.courseId
          ? manager.getRepository(Course).findOne({
              where: { idCourse: values.courseId },
              select: { idCourse: true, name: true, code: true },
            })
          : null,
        values.semesterId
          ? manager.getRepository(Semester).findOne({
              where: { idSemester: values.semesterId },
              select: { idSemester: true, period: true, year: true },
            })
          : null,
        values.careerId
          ? manager.getRepository(Career).findOne({
              where: { idCareer: values.careerId },
              select: { idCareer: true, name: true },
            })
          : null,
        values.facultyId
          ? manager.getRepository(Faculty).findOne({
              where: { idFaculty: values.facultyId },
              select: { idFaculty: true, name: true },
            })
          : null,
        enrollmentId
          ? manager.getRepository(Enrollment).findOne({
              where: { idEnrollment: enrollmentId },
              relations: { user: true, course: true, semester: true },
              select: {
                idEnrollment: true,
                role: true,
                user: { idUser: true, name: true, lastname: true },
                course: { idCourse: true },
                semester: { idSemester: true },
              },
            })
          : null,
      ]);
      const matches =
        enrollment &&
        (!values.courseId || enrollment.course?.idCourse === values.courseId) &&
        (!values.semesterId || enrollment.semester?.idSemester === values.semesterId) &&
        (!values.userId || enrollment.user?.idUser === values.userId);
      const user = matches
        ? enrollment.user
        : values.userId
          ? await manager.getRepository(User).findOne({
              where: { idUser: values.userId },
              select: { idUser: true, name: true, lastname: true },
            })
          : null;
      return {
        course: values.courseId
          ? { id: values.courseId, label: course?.name ?? null, code: course?.code ?? null }
          : null,
        semester: values.semesterId
          ? {
              id: values.semesterId,
              label: semester ? `${semester.period}-${semester.year}` : null,
            }
          : null,
        career: values.careerId ? { id: values.careerId, label: career?.name ?? null } : null,
        faculty: values.facultyId ? { id: values.facultyId, label: faculty?.name ?? null } : null,
        group: values.group,
        enrollmentId,
        user: user
          ? { id: user.idUser, label: [user.name, user.lastname].filter(Boolean).join(' ') }
          : values.userId
            ? { id: values.userId, label: null }
            : null,
        enrollmentAvailable: enrollmentId == null ? null : !!matches,
        academicRole: values.academicRole ?? (matches ? enrollment.role : null),
      };
    };
    return {
      current: await resolve(current, event.enrollmentId),
      previous: changed ? await resolve(prior, null) : null,
    };
  }

  async detail(actor: JwtPayload, eventId: string) {
    const query = await this.authorizedQuery(actor);
    const row = await query
      .addSelect(['audit.before', 'audit.after', 'audit.attendanceAuditEventId', 'audit.metadata'])
      .andWhere('audit.eventId = :eventId', { eventId })
      .getOne();
    if (!row) throw new NotFoundException('Evento de auditoría no encontrado.');
    const before = publicAuditState(row.schemaVersion, row.entityType, row.before);
    const after = publicAuditState(row.schemaVersion, row.entityType, row.after);
    const ids = (value: unknown) =>
      Array.isArray(value) && value.length <= 512
        ? value.filter(
            (id): id is number => typeof id === 'number' && Number.isSafeInteger(id) && id > 0,
          )
        : [];
    const membership =
      row.schemaVersion === 1 && ['USER_ROLE', 'ROLE_PERMISSION', 'ROLE'].includes(row.entityType)
        ? { added: ids(row.metadata?.addedIds), removed: ids(row.metadata?.removedIds) }
        : null;
    const concealedChanges =
      row.schemaVersion === 1 && row.action === 'UPDATE'
        ? ['topic', 'activity', 'observation', 'description', 'name'].filter((name) => {
            const old = row.before?.[`${name}Digest`];
            const next = row.after?.[`${name}Digest`];
            const valid = (value: unknown) =>
              value === null || (typeof value === 'string' && /^[0-9a-f]{64}$/.test(value));
            return valid(old) && valid(next) && old !== next;
          })
        : [];
    const responsible = await this.responsibleUsers([row]);
    return {
      ...listRow(row),
      responsibleUser: row.actorId === null ? null : (responsible.get(row.actorId) ?? null),
      before,
      after,
      membership,
      concealedChanges,
      attendanceAuditEventId: row.attendanceAuditEventId,
    };
  }
}
