'use client';

import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';

import { useRouter } from 'next/navigation';

import { Alert, Box, Button, Grid, Stack } from '@mui/material';

import Link from '@/components/Link';
import SectionNavigation from '@/components/SectionNavigation';
import { TourLauncher } from '@/components/tours/TourLauncher';

import type { IEnrollment } from '@/interfaces/enrollments/enrollment.interface';
import type { IEnrollmentStudent } from '@/interfaces/enrollments/enrollment-student.interface';
import type { IGrade } from '@/interfaces/grades/grade.interface';
import { REPORT_PERMISSION } from '@/interfaces/reports/report.interface';
import type {
  IAssistantGradeScheme,
  IAssistantGradeSchemeCreate,
} from '@/interfaces/grade-schemes/assistant-grade-scheme.interface';

import { UserRole } from '@/enums/userRole';

import { createEvaluationType } from '@/api/assistant-grade-schemes.service';
import { useGradeItems } from '@/hooks/grade-items';
import { useActivities } from '@/hooks/activities/useActivities';
import { useEnrollmentStudentsPage } from '@/hooks/enrollments/useEnrollmentStudentsPage';
import { hasPermission } from '@/utils/hasPermission';
import { useAuth } from '@/hooks/useAuth';
import { canImportEnrollmentStudents } from '@/utils/enrollmentImportAccess';

import { EnrollmentHeader } from './EnrollmentHeader';
import { GradeSchemeCard } from './GradeSchemeCard';
import { GradesCard } from './grades-card/GradesCard';
import { EnrollmentStudentsCard } from './EnrollmentStudentsCard';
import { AssistantGradeSchemeCard } from './AssistantGradeSchemeCard';
import { AssistantGradeSchemeDialog } from './AssistantGradeSchemeDialog';
import { ActivityManagementDialog } from './ActivityManagementDialog';
import { StudentEnrollmentView } from './grades-card/StudentEnrollmentView';

const assistantSections = [
  {
    id: 'assistant-enrollment-overview',
    label: 'Datos generales',
    icon: <i className='ri-file-list-3-line' aria-hidden />,
  },
  { id: 'assistant-enrollment-students', label: 'Estudiantes', icon: <i className='ri-group-line' aria-hidden /> },
] as const;

interface EnrollmentDetailProps {
  enrollment: IEnrollment;
  grades: IGrade[];
  students: IEnrollmentStudent[];
  loadingGrades: boolean;
  loadingStudents: boolean;
  gradesFeedback?: ReactNode;
  tourBlocked?: boolean;

  assistantGradeScheme: IAssistantGradeScheme | null;
  loadingAssistantGradeScheme: boolean;
  savingAssistantGradeScheme: boolean;
  assistantGradeSchemeError?: string;

  onActivitiesChanged: () => Promise<void>;
  onCreateAssistantGradeScheme: (data: IAssistantGradeSchemeCreate) => Promise<IAssistantGradeScheme>;

  onUpdateAssistantGradeScheme: (
    idAssistantGradeScheme: number,
    data: IAssistantGradeSchemeCreate,
  ) => Promise<IAssistantGradeScheme>;
}

export function EnrollmentDetail(props: EnrollmentDetailProps) {
  if (props.enrollment.role === UserRole.STUDENT) {
    return (
      <StudentEnrollmentView
        enrollment={props.enrollment}
        grades={props.grades}
        loading={props.loadingGrades}
        gradesFeedback={props.gradesFeedback}
        tourBlocked={props.tourBlocked}
      />
    );
  }

  return <ManagedEnrollmentDetail {...props} />;
}

function ManagedEnrollmentDetail(props: EnrollmentDetailProps) {
  const {
    enrollment,
    grades,
    loadingGrades,
    assistantGradeScheme,
    loadingAssistantGradeScheme,
    savingAssistantGradeScheme,
    assistantGradeSchemeError,
    onActivitiesChanged,
    onCreateAssistantGradeScheme,
    onUpdateAssistantGradeScheme,
  } = props;

  const router = useRouter();
  const { user } = useAuth();

  const [assistantDialogOpen, setAssistantDialogOpen] = useState(false);

  const [activityDialogOpen, setActivityDialogOpen] = useState(false);

  const [selectedGradeSchemeDetailId, setSelectedGradeSchemeDetailId] = useState<number | null>(null);

  const [selectedGradeItemName, setSelectedGradeItemName] = useState('');

  const {
    gradeItems,
    loading: loadingGradeItems,
    error: gradeItemsError,
    load: loadGradeItems,
  } = useGradeItems(assistantDialogOpen, enrollment.course.idCourse, enrollment.idEnrollment);

  const initialScheme = useMemo<IAssistantGradeSchemeCreate | undefined>(
    () =>
      assistantGradeScheme
        ? {
            assistantPercentage: assistantGradeScheme.assistantPercentage,
            attendanceEnabled: assistantGradeScheme.attendanceEnabled,
            practicesEnabled: assistantGradeScheme.practicesEnabled,
            expectedUpdatedAt: assistantGradeScheme.updatedAt,

            name: assistantGradeScheme.name,

            description: assistantGradeScheme.description ?? '',

            details: assistantGradeScheme.details.map((detail) => ({
              idGradeSchemeDetail: detail.idGradeSchemeDetail,
              hasAcademicData: detail.hasAcademicData,
              percentage: detail.percentage,
              permissionWeight: detail.permissionWeight ?? 1,

              order: detail.order,

              gradeItem: {
                idGradeItem: detail.gradeItem.idGradeItem,
              },
            })),
          }
        : undefined,
    [assistantGradeScheme],
  );

  const isAssistant = enrollment.role === UserRole.ASSISTANT;
  const canReadScheme = hasPermission(user, 'assistant-grade-scheme.get-one');

  const canGuideConfiguration =
    canReadScheme &&
    hasPermission(user, 'grade-item.get-all') &&
    hasPermission(user, assistantGradeScheme ? 'assistant-grade-scheme.update' : 'assistant-grade-scheme.create');

  const canReadAttendance = hasPermission(user, 'attendance.session.get-by-enrollment');
  const canReadGrades = hasPermission(user, 'grade.get-by-enrollment');
  const studentGrades = useEnrollmentStudentsPage(isAssistant ? enrollment.idEnrollment : null, canReadGrades);

  const canReadRoster = canReadGrades || hasPermission(user, 'enrollment.get-students-by-enrollment');

  const {
    activities,
    loading: loadingActivities,
    saving: savingActivity,
    create: createActivityHandler,
    update: updateActivityHandler,
    remove: removeActivityHandler,
  } = useActivities(selectedGradeSchemeDetailId, enrollment.course.idCourse, async () => {
    studentGrades.reload();
    await onActivitiesChanged();
  });

  return (
    <Stack spacing={3}>
      {isAssistant && !assistantDialogOpen && !activityDialogOpen && <TourLauncher id='assistant-course' />}
      <EnrollmentHeader enrollment={enrollment} tourTarget={isAssistant ? 'assistant-course-heading' : undefined} />
      {isAssistant && hasPermission(user, REPORT_PERMISSION) && (
        <Button
          component={Link}
          href={`/dashboard/enrollments/${enrollment.idEnrollment}/reports`}
          variant='outlined'
          sx={{ alignSelf: 'flex-start' }}
        >
          Preparar informe semestral
        </Button>
      )}
      {isAssistant && <SectionNavigation label='Secciones de la matrícula' items={assistantSections} responsive />}

      <Grid container spacing={isAssistant ? 0 : 3}>
        {!isAssistant && (
          <Grid item xs={12} lg={5}>
            <GradeSchemeCard enrollment={enrollment} />
          </Grid>
        )}

        <Grid item xs={12} lg={isAssistant ? 12 : 7}>
          {isAssistant ? (
            <Box
              component='section'
              id={assistantSections[0].id}
              data-tour-pending={canReadScheme && loadingAssistantGradeScheme ? '' : undefined}
              aria-label='Mi evaluación como auxiliar'
              tabIndex={-1}
            >
              {assistantGradeSchemeError ? (
                <Alert severity='error' action={<Button onClick={() => void onActivitiesChanged()}>Reintentar</Button>}>
                  {assistantGradeSchemeError}
                </Alert>
              ) : (
                <AssistantGradeSchemeCard
                  scheme={assistantGradeScheme}
                  loading={loadingAssistantGradeScheme}
                  guideConfiguration={canGuideConfiguration}
                  onConfigure={() => setAssistantDialogOpen(true)}
                  onManageActivities={(idGradeSchemeDetail, gradeItemName) => {
                    setSelectedGradeSchemeDetailId(idGradeSchemeDetail);

                    setSelectedGradeItemName(gradeItemName);

                    setActivityDialogOpen(true);
                  }}
                  onManageAttendance={() => {
                    router.push(`/dashboard/enrollments/${enrollment.idEnrollment}/attendance`);
                  }}
                />
              )}
            </Box>
          ) : (
            <GradesCard enrollment={enrollment} grades={grades} loading={loadingGrades} />
          )}
        </Grid>
      </Grid>

      {isAssistant && (
        <Box
          component='section'
          id={assistantSections[1].id}
          aria-label='Estudiantes'
          tabIndex={-1}
          data-tour-pending={canReadRoster && studentGrades.loading ? '' : undefined}
        >
          <EnrollmentStudentsCard
            onManageGrades={
              canReadGrades && hasPermission(user, 'grade.create') && hasPermission(user, 'grade.update')
                ? () => router.push(`/dashboard/enrollments/${enrollment.idEnrollment}/grades`)
                : undefined
            }
            onImportStudents={
              canImportEnrollmentStudents(user, enrollment)
                ? () => router.push(`/dashboard/enrollments/${enrollment.idEnrollment}/students/import`)
                : undefined
            }
            pagination={studentGrades}
            onRefresh={studentGrades.reload}
            summary={studentGrades.summary}
            summaryLoading={studentGrades.loading}
            summaryError={studentGrades.error}
            onRetrySummary={studentGrades.reload}
            showGrades={canReadGrades}
            guideAttendance={canReadAttendance}
            attendanceDisabled={(assistantGradeScheme?.attendanceEnabled ?? enrollment.attendanceEnabled) === false}
            canReadAttendanceHistory={canReadAttendance}
            guideRoster={canReadRoster}
            students={studentGrades.students}
            loading={studentGrades.loading}
            onSelectStudent={(student) => {
              router.push(`/dashboard/enrollments/${enrollment.idEnrollment}/students/${student.idEnrollment}`);
            }}
            onManageAttendance={() => {
              router.push(`/dashboard/enrollments/${enrollment.idEnrollment}/attendance`);
            }}
          />
        </Box>
      )}

      {isAssistant && (
        <AssistantGradeSchemeDialog
          open={assistantDialogOpen}
          guideConfiguration={canGuideConfiguration}
          loading={savingAssistantGradeScheme}
          gradeItems={gradeItems}
          loadingGradeItems={loadingGradeItems}
          gradeItemsError={gradeItemsError}
          onRetryGradeItems={() => void loadGradeItems()}
          onReloadScheme={onActivitiesChanged}
          onCreateType={
            hasPermission(user, 'assistant-grade-scheme.create') || hasPermission(user, 'assistant-grade-scheme.update')
              ? async (name) => {
                  const item = await createEvaluationType(enrollment.course.idCourse, enrollment.idEnrollment, name);

                  await loadGradeItems();

                  return item;
                }
              : undefined
          }
          existingItems={assistantGradeScheme?.details.map(({ gradeItem }) => gradeItem)}
          archivedDetails={assistantGradeScheme?.archivedDetails}
          initialValue={initialScheme}
          onClose={() => setAssistantDialogOpen(false)}
          onSubmit={async (data) => {
            if (assistantGradeScheme) {
              await onUpdateAssistantGradeScheme(assistantGradeScheme.idGradeScheme, data);
            } else {
              await onCreateAssistantGradeScheme(data);
            }

            studentGrades.reload();
            setAssistantDialogOpen(false);
          }}
        />
      )}

      {isAssistant && selectedGradeSchemeDetailId !== null && (
        <ActivityManagementDialog
          open={activityDialogOpen}
          loading={loadingActivities}
          saving={savingActivity}
          activities={activities}
          gradeItemName={selectedGradeItemName}
          readOnly={
            assistantGradeScheme?.practicesEnabled === false &&
            assistantGradeScheme.details.some(
              (detail) =>
                detail.idGradeSchemeDetail === selectedGradeSchemeDetailId &&
                detail.gradeItem.scopeCourseId == null &&
                detail.gradeItem.name === 'Prácticas',
            )
          }
          idGradeSchemeDetail={selectedGradeSchemeDetailId}
          participationLocked={assistantGradeScheme?.details.some(
            (detail) => detail.idGradeSchemeDetail === selectedGradeSchemeDetailId && (detail.gradeCount ?? 0) > 0,
          )}
          onClose={() => {
            setActivityDialogOpen(false);
            setSelectedGradeSchemeDetailId(null);
            setSelectedGradeItemName('');
          }}
          onCreate={createActivityHandler}
          onUpdate={updateActivityHandler}
          onDelete={removeActivityHandler}
        />
      )}
    </Stack>
  );
}
