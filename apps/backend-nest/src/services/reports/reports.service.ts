import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import type { JwtPayload } from '@common/types/jwt-payload.type';
import { AttendanceSession } from 'src/entities/attendance/attendance-session.entity';
import {
  AcademicReportDraft,
  type ReportDraftData,
  type StoredReportDraftData,
} from 'src/entities/reports/academic-report-draft.entity';
import type { ReportUpdateDto } from 'src/dtos/reports/report-draft.dto';
import {
  describeReportContext,
  reportCan,
  ReportContextService,
  reportIdentity,
  REPORT_ATTENDANCE_PERMISSION,
} from './report-context.service';
import { prepareReportDocuments } from './report-review';
import { normalizeReportContactLinks } from './report-contact-links';
import { CareersService } from '../careers/careers.service';
import {
  normalizeReportSchedules,
  REPORT_DAYS,
  REPORT_SLOTS,
  REPORT_DEFAULT_CLASSES,
  reportScheduleConflict,
} from '@common/utils/report-schedule';

const blank = (): StoredReportDraftData => ({ fields: {}, classes: {} });

function reportConflict(code: string) {
  return new ConflictException({ code, message: code });
}

function mergeFields<T extends object>(original: T, changes?: T) {
  const merged = { ...original };
  if (!changes) return merged;
  for (const key of Object.keys(changes) as (keyof T)[]) {
    const value = changes[key];
    if (value === null) delete merged[key];
    else if (value !== undefined) merged[key] = value;
  }
  return merged;
}

function publicDraft(draft: AcademicReportDraft | null, canReadAttendance: boolean) {
  if (!draft) return null;
  const {
    careerId,
    teacherName,
    deliveryDate,
    recipient,
    recipientTitle,
    plannedClasses,
    schedules,
    communication,
    platform,
    planningNotes,
    suspensions,
  } = draft.data.fields;
  const communicationLinks = normalizeReportContactLinks(
    draft.data.fields.communicationMedia,
    communication,
    'medium',
  );
  const learningLinks = normalizeReportContactLinks(
    draft.data.fields.learningPlatforms,
    platform,
    'platform',
  );
  const classes = Object.fromEntries(
    Object.entries(draft.data.classes).flatMap(([id, value]) =>
      typeof value?.counted === 'boolean' ? [[id, { counted: value.counted }] as const] : [],
    ),
  );
  return {
    id: draft.id,
    schemaVersion: draft.schemaVersion,
    version: draft.version,
    createdAt: draft.createdAt,
    updatedAt: draft.updatedAt,
    data: {
      fields: {
        careerId,
        teacherName,
        deliveryDate,
        recipient,
        recipientTitle,
        plannedClasses,
        schedules: normalizeReportSchedules(schedules).schedules,
        communication,
        platform,
        ...(communicationLinks.links === undefined
          ? {}
          : { communicationMedia: communicationLinks.links }),
        ...(learningLinks.links === undefined ? {} : { learningPlatforms: learningLinks.links }),
        planningNotes,
        suspensions,
      },
      classes: canReadAttendance ? classes : {},
    } satisfies ReportDraftData,
  };
}

@Injectable()
export class ReportsService {
  constructor(
    @InjectRepository(AcademicReportDraft) private readonly drafts: Repository<AcademicReportDraft>,
    private readonly context: ReportContextService,
    private readonly careers: CareersService,
  ) {}

  list(user: JwtPayload) {
    return this.context.list(user);
  }

  async read(user: JwtPayload, id: number, includeDocumentDetails = false) {
    const enrollment = await this.context.own(user, id);
    const [academic, draft, careers] = await Promise.all([
      this.context.read(user, enrollment, includeDocumentDetails),
      this.drafts.findOneBy(reportIdentity(enrollment)),
      this.careers.getReportOptions(),
    ]);
    const current = await this.context.own(user, id);
    if (describeReportContext(current).contextKey !== academic.context.contextKey)
      throw reportConflict('REPORT_CONTEXT_CHANGED');
    return this.prepare(
      academic,
      draft,
      careers.map(({ idCareer, name }) => ({ id: idCareer, name })),
    );
  }

  async update(user: JwtPayload, id: number, dto: ReportUpdateDto) {
    if (reportScheduleConflict(dto.fields?.schedules))
      throw new BadRequestException(
        'Revisa las franjas compatibles y evita horarios duplicados o superpuestos',
      );
    if (dto.classes?.length && !reportCan(user, REPORT_ATTENDANCE_PERMISSION))
      throw new ForbiddenException('Se requiere acceso a las sesiones de asistencia');

    return this.drafts.manager.transaction(async (manager) => {
      const enrollment = await this.context.own(user, id, manager);
      const identity = reportIdentity(enrollment);
      if (describeReportContext(enrollment).contextKey !== dto.contextKey)
        throw reportConflict('REPORT_CONTEXT_CHANGED');
      const repository = manager.getRepository(AcademicReportDraft);
      const draft = await repository.findOneBy(identity);
      const version = draft?.version ?? 0;
      if (version !== dto.version) throw reportConflict('REPORT_DRAFT_VERSION_CONFLICT');
      const careerId = dto.fields?.careerId;
      if (careerId != null && !(await this.careers.getOneById(careerId)))
        throw new BadRequestException('La carrera seleccionada ya no está disponible');
      const data = draft?.data ?? blank();
      const patches = dto.classes ?? [];
      const edited = patches
        .filter(({ changes }) => changes != null)
        .map(({ sessionId }) => sessionId);
      if (edited.length) {
        const allowed = await manager.getRepository(AttendanceSession).countBy({
          idAttendanceSession: In(edited),
          assistantEnrollment: { idEnrollment: id },
        });
        if (allowed !== edited.length) throw reportConflict('REPORT_SESSION_UNAVAILABLE');
      }
      if (dto.fields?.schedules !== undefined && data.fields.schedules && !data.legacySchedules) {
        const previous = normalizeReportSchedules(data.fields.schedules);
        if (
          previous.needsReview.length ||
          previous.extraSchedules ||
          reportScheduleConflict(previous.schedules)
        ) {
          data.legacySchedules = data.fields.schedules;
        }
      }
      if (dto.fields?.communicationMedia !== undefined) delete data.fields.communication;
      if (dto.fields?.learningPlatforms !== undefined) delete data.fields.platform;
      data.fields = mergeFields(data.fields, dto.fields ?? undefined);
      data.fields.plannedClasses ??= REPORT_DEFAULT_CLASSES;
      for (const { sessionId, changes } of patches) {
        if (changes === undefined) continue;
        const fields = mergeFields(data.classes[sessionId] ?? {}, changes ?? { counted: null });
        if (Object.keys(fields).length) data.classes[sessionId] = fields;
        else delete data.classes[sessionId];
      }
      // The assignment lock serializes both initial inserts and version checks.
      if (draft) await repository.update({ id: draft.id }, { data });
      else await repository.insert(repository.create({ ...identity, data }));
      const saved = await repository.findOneByOrFail(identity);
      return publicDraft(saved, reportCan(user, REPORT_ATTENDANCE_PERMISSION));
    });
  }

  private prepare(
    academic: Awaited<ReturnType<ReportContextService['read']>>,
    draft: AcademicReportDraft | null,
    careerOptions: { id: number; name: string }[],
  ) {
    const authorizedDraft = publicDraft(draft, academic.sessions !== null);
    const data = authorizedDraft?.data ?? blank();
    const suggestedCareer = academic.careers.length === 1 ? academic.careers[0].id : null;
    const careerId = data.fields.careerId ?? suggestedCareer;
    const career = careerOptions.find(({ id }) => id === careerId);
    const teacherName = data.fields.teacherName ?? academic.teachers.filter(Boolean).join(' / ');
    const communicationLinks = normalizeReportContactLinks(
      draft?.data.fields.communicationMedia,
      draft?.data.fields.communication,
      'medium',
    );
    const learningLinks = normalizeReportContactLinks(
      draft?.data.fields.learningPlatforms,
      draft?.data.fields.platform,
      'platform',
    );
    const scheduleReview = normalizeReportSchedules(draft?.data.fields.schedules);
    const available = new Set(academic.sessions?.map(({ id }) => id));
    return {
      academic,
      draft: authorizedDraft,
      form: {
        careerOptions: careerOptions.sort(
          (a, b) => a.name.localeCompare(b.name, 'es') || a.id - b.id,
        ),
        careerId,
        careerName: career?.name ?? null,
        careerUnavailable: careerId != null && !career,
        teacherName,
        plannedClasses: data.fields.plannedClasses ?? REPORT_DEFAULT_CLASSES,
        days: REPORT_DAYS,
        slots: REPORT_SLOTS,
        scheduleReview,
        scheduleConflict: reportScheduleConflict(scheduleReview.schedules),
        legacyLinkReview: {
          communication: communicationLinks.reviewText ?? null,
          platform: learningLinks.reviewText ?? null,
        },
      },
      missingSessionIds: Object.keys(data.classes)
        .map(Number)
        .filter((id) => !available.has(id)),
      documents: prepareReportDocuments(
        academic,
        {
          ...data,
          fields: {
            ...data.fields,
            plannedClasses: data.fields.plannedClasses ?? REPORT_DEFAULT_CLASSES,
          },
        },
        {
          careerName: career?.name,
          teacherName,
          scheduleNeedsReview: !!(
            scheduleReview.needsReview.length || scheduleReview.extraSchedules
          ),
        },
      ),
    };
  }
}
