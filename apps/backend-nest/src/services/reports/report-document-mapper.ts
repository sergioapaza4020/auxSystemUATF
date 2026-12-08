import { Injectable } from '@nestjs/common';
import { REPORT_TEMPLATE_VERSION } from 'src/core/reports/document-contract';
import type {
  DocumentGrades,
  ReportDocument,
  ReportDocumentType,
} from 'src/core/reports/document-contract';
import type { ReportsService } from './reports.service';
import { reportClassHasEvidence, resolvePresentationRecipient } from './report-review';
import { assistantGradeItemLabel } from '@repo/grade-calculations/assistant-grade-items';
import { formatReportContactLinks } from './report-contact-links';
import { weightedScore } from '@repo/grade-calculations';
import { attendanceSummary } from '@common/utils/attendance-summary';
import { AttendanceStatus } from '@common/enums/attendanceStatus';
import {
  reportDayLabel,
  REPORT_CLASS_MINUTES,
  reportSchedulesComplete,
} from '@common/utils/report-schedule';

type Workspace = Awaited<ReturnType<ReportsService['read']>>;

@Injectable()
export class ReportDocumentMapper {
  fromWorkspace(workspace: Workspace, type: ReportDocumentType): ReportDocument {
    const { academic, draft } = workspace;
    const orderedStudents = [...academic.students].sort(
      (left, right) =>
        left.name.localeCompare(right.name, 'es', { sensitivity: 'base' }) ||
        left.idEnrollment - right.idEnrollment,
    );
    const report = {
      version: REPORT_TEMPLATE_VERSION,
      identity: {
        subject: academic.context.subject,
        code: academic.context.code,
        group: academic.context.group,
        period: academic.context.period,
        year: academic.context.year,
        assistant: academic.assistant.name,
        teacher: workspace.form.teacherName || null,
      },
    } as const;
    const career = workspace.form.careerName;
    if (type === 'label') return { ...report, type, career };
    const fields = draft?.data.fields;
    if (type === 'letter') {
      const recipient = resolvePresentationRecipient(fields, academic.presentationRecipient);
      return {
        ...report,
        type,
        deliveryDate: fields?.deliveryDate ?? null,
        ci: academic.assistant.ci,
        ru: academic.assistant.ru,
        career,
        recipient: recipient.name,
        recipientTitle: recipient.title,
      };
    }

    const details = draft?.data.classes;
    const classes = (academic.sessions ?? [])
      .filter((session) => reportClassHasEvidence(session, details?.[session.id]?.counted))
      .map((session) => {
        const manual = details?.[session.id];
        return {
          sessionId: session.id,
          date: session.date,
          topic: session.topic ?? null,
          activity: session.activity?.trim() || null,
          durationMinutes: REPORT_CLASS_MINUTES,
          excluded: manual?.counted === false,
          observation: null,
        };
      });
    const summary = academic.grades;
    const weightedCriteria =
      summary?.scheme?.details.filter(({ percentage }) => percentage > 0) ?? [];
    const weightedCriterionIds = new Set(
      weightedCriteria.map(({ idGradeSchemeDetail }) => idGradeSchemeDetail),
    );
    const grades: DocumentGrades | null = summary?.scheme
      ? {
          assistantPercentage: summary.scheme.assistantPercentage,
          criteria: weightedCriteria.map((detail) => ({
            id: detail.idGradeSchemeDetail,
            name: detail.name,
            percentage: detail.percentage,
            maximumScore: detail.maximumScore,
            permissionWeight: detail.permissionWeight,
          })),
          students: orderedStudents.map(({ idEnrollment, name, ci, ru }) => {
            const student = summary.students.find((item) => item.idEnrollment === idEnrollment);
            return {
              enrollmentId: idEnrollment,
              name,
              ci: ci ?? null,
              ru: ru ?? null,
              criteria:
                student?.details
                  .filter(({ idGradeSchemeDetail }) =>
                    weightedCriterionIds.has(idGradeSchemeDetail),
                  )
                  .map(({ idGradeSchemeDetail, rawScore, weightedScore }) => ({
                    id: idGradeSchemeDetail,
                    rawScore,
                    weightedScore,
                  })) ?? [],
              final: student?.assistantContribution ?? null,
            };
          }),
        }
      : null;
    if (type === 'dsa') {
      const countedSessions = (academic.sessions ?? []).filter(
        (session) => session.isComputable && details?.[session.id]?.counted !== false,
      );
      const sessionsWithMarks = countedSessions.filter((session) => session.recordCount > 0);
      const attendanceAverage = sessionsWithMarks.length
        ? sessionsWithMarks.reduce((sum, session) => sum + session.present, 0) /
          sessionsWithMarks.length
        : null;
      return {
        ...report,
        type,
        classes: classes.filter(({ sessionId }) =>
          academic.sessions?.some((session) => session.id === sessionId && session.isComputable),
        ),
        grades,
        studentCount: orderedStudents.length,
        attendanceAverage,
        plannedClasses: workspace.form.plannedClasses,
        career,
      };
    }
    const schedules = fields?.schedules ?? [];
    const validSchedules =
      !workspace.form.scheduleReview.needsReview.length &&
      !workspace.form.scheduleReview.extraSchedules &&
      reportSchedulesComplete(schedules);
    const practiceCriterion = summary?.scheme?.details.find(
      ({ name }) => assistantGradeItemLabel(name) === 'Prácticas',
    );
    const practiceActivities = practiceCriterion
      ? academic.activities.filter(
          ({ criterionId }) => criterionId === practiceCriterion.idGradeSchemeDetail,
        )
      : null;
    const practiceScores = new Map<string, number>(
      academic.practiceScores.map(
        ({ enrollmentId, activityId, score }) => [`${enrollmentId}:${activityId}`, score] as const,
      ),
    );
    const practiceMultiplier = Number(summary?.scheme?.assistantPercentage ?? 100) / 100;
    const practices =
      practiceActivities && summary?.scheme
        ? {
            activities: practiceActivities.map(({ idActivity, name, dueDate }) => ({
              activityId: idActivity,
              activity: name,
              date: dueDate ?? null,
            })),
            students: orderedStudents.map((student) => {
              const summaryStudent = summary.students.find(
                (item) => item.idEnrollment === student.idEnrollment,
              );
              const practiceResult = summaryStudent?.details.find(
                (item) => item.idGradeSchemeDetail === practiceCriterion?.idGradeSchemeDetail,
              );
              const scores = practiceActivities.map(
                ({ idActivity }) =>
                  practiceScores.get(`${student.idEnrollment}:${idActivity}`) ?? null,
              );
              const percentage = practiceResult?.rawScore ?? null;
              return {
                enrollmentId: student.idEnrollment,
                student: student.name,
                ci: student.ci ?? null,
                ru: student.ru ?? null,
                scores,
                percentage,
                weightedScore:
                  practiceResult?.weightedScore ??
                  weightedScore(percentage, practiceCriterion!.percentage, practiceMultiplier),
              };
            }),
          }
        : null;
    const attendanceDetails = academic.attendanceDetails;
    const attendanceSessions = attendanceDetails
      ? [
          ...new Map(
            attendanceDetails.map((item) => [
              item.sessionId,
              {
                sessionId: item.sessionId,
                date: item.date,
                counted: details?.[item.sessionId]?.counted !== false,
              },
            ]),
          ).values(),
        ].sort(
          (left, right) => left.date.localeCompare(right.date) || left.sessionId - right.sessionId,
        )
      : null;
    const statusByPair = new Map(
      (attendanceDetails ?? []).map((item) => [
        `${item.sessionId}:${item.enrollmentId}`,
        item.status,
      ]),
    );
    const attendanceCriterion = summary?.scheme?.details.find(
      ({ name }) => assistantGradeItemLabel(name) === 'Asistencia',
    );
    const attendance =
      attendanceSessions === null
        ? null
        : {
            sessions: attendanceSessions,
            students: orderedStudents.map((student) => {
              const statuses = attendanceSessions.map(
                ({ sessionId }) => statusByPair.get(`${sessionId}:${student.idEnrollment}`) ?? null,
              );
              const selectedStatuses = attendanceSessions.flatMap(({ counted }, index) =>
                counted ? [statuses[index]] : [],
              );
              const counts = attendanceSummary(
                selectedStatuses.filter((status) => status === AttendanceStatus.PRESENT).length,
                selectedStatuses.filter((status) => status === AttendanceStatus.EXCUSED).length,
                selectedStatuses.length,
                attendanceCriterion?.permissionWeight ?? 1,
              );
              // The academic grade calculation includes every computable session in the
              // denominator; an unrecorded mark contributes no present/excused count.
              const percentage = selectedStatuses.length ? counts.percentage : null;
              return {
                enrollmentId: student.idEnrollment,
                student: student.name,
                ci: student.ci ?? null,
                ru: student.ru ?? null,
                statuses,
                percentage,
                weightedScore:
                  percentage === null || !attendanceCriterion || !summary?.scheme
                    ? null
                    : weightedScore(
                        percentage,
                        attendanceCriterion.percentage,
                        summary.scheme.assistantPercentage / 100,
                      ),
              };
            }),
          };
    return {
      ...report,
      type,
      classes,
      grades,
      career,
      suspensions: fields?.suspensions?.trim() || null,
      communication:
        fields?.communicationMedia === undefined
          ? fields?.communication?.trim() || null
          : formatReportContactLinks(fields.communicationMedia),
      platform:
        fields?.learningPlatforms === undefined
          ? fields?.platform?.trim() || null
          : formatReportContactLinks(fields.learningPlatforms),
      schedules: (validSchedules ? schedules : []).map((schedule) => ({
        day: reportDayLabel(schedule.day),
        start: schedule.start ?? null,
        end: schedule.end ?? null,
        room: schedule.room ?? null,
        modality: 'PRESENCIAL',
      })),
      practices,
      attendance,
    };
  }
}
