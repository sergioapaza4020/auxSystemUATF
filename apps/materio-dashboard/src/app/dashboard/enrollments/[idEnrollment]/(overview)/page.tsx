'use client';

import { useParams } from 'next/navigation';

import { Alert, Button, Stack } from '@mui/material';

import { useAuth } from '@/hooks/useAuth';
import { useEnrollment } from '@/hooks/enrollments/useEnrollment';
import { useEnrollmentGrades } from '@/hooks/grades/useEnrollmentGrades';
import { EnrollmentDetail } from '@/views/admin/enrollments/EnrollmentDetail';
import { EnrollmentLoading } from '@/views/admin/enrollments/EnrollmentLoading';
import { UserRole } from '@/enums/userRole';
import { useAssistantGradeScheme } from '@/hooks/assistant-grade-schemes/useAssistantGradeScheme';
import { getSessionScope } from '@/utils/getSessionScope';
import { hasPermission } from '@/utils/hasPermission';

export default function EnrollmentDetailPage() {
  const params = useParams();
  const { user, loading } = useAuth();
  const idEnrollment = Number(params.idEnrollment);

  if (loading) return <EnrollmentLoading />;

  if (!hasPermission(user, 'enrollment.get-my-enrollment') || !user) {
    return <Alert severity='error'>No tienes permiso para consultar esta materia.</Alert>;
  }

  if (!Number.isSafeInteger(idEnrollment) || idEnrollment <= 0) {
    return <Alert severity='error'>No se encontró la matriculación.</Alert>;
  }

  return (
    <EnrollmentContent
      key={getSessionScope(user) + ':' + idEnrollment}
      idEnrollment={idEnrollment}
      canReadGrades={hasPermission(user, 'grade.get-by-enrollment')}
    />
  );
}

function EnrollmentContent({ idEnrollment, canReadGrades }: { idEnrollment: number; canReadGrades: boolean }) {
  const {
    enrollment,
    loading: loadingEnrollment,
    error: enrollmentError,
    load: reloadEnrollment,
  } = useEnrollment(idEnrollment);

  const {
    scheme: assistantGradeScheme,
    load: reloadAssistantGradeScheme,
    loading: loadingAssistantGradeScheme,
    saving: savingAssistantGradeScheme,
    error: assistantGradeSchemeError,
    create: createAssistantGradeScheme,
    update: updateAssistantGradeScheme,
  } = useAssistantGradeScheme(
    enrollment?.role === UserRole.ASSISTANT ? enrollment.course.idCourse : null,
    enrollment?.idEnrollment,
  );

  const showsStudentGrades = enrollment?.role === UserRole.STUDENT && !!enrollment.course.gradeScheme;
  const gradesEnrollmentId = showsStudentGrades && canReadGrades ? enrollment.idEnrollment : null;

  const {
    grades,
    loading: loadingGrades,
    error: gradesError,
    load: reloadGrades,
  } = useEnrollmentGrades(gradesEnrollmentId);

  if (loadingEnrollment) return <EnrollmentLoading />;

  if (!enrollment) {
    return (
      <Alert severity='error' action={<Button onClick={reloadEnrollment}>Reintentar</Button>}>
        {enrollmentError ?? 'No se encontró la matriculación.'}
      </Alert>
    );
  }

  const gradesFeedback =
    showsStudentGrades && !canReadGrades ? (
      <Alert severity='error'>No tienes permiso para consultar tus calificaciones.</Alert>
    ) : gradesError ? (
      <Stack spacing={2}>
        <Alert severity='error'>{gradesError}</Alert>
        <Button onClick={() => void reloadGrades()}>Reintentar</Button>
      </Stack>
    ) : undefined;

  return (
    <EnrollmentDetail
      enrollment={enrollment}
      grades={grades}
      students={[]}
      loadingGrades={loadingGrades}
      gradesFeedback={gradesFeedback}
      tourBlocked={Boolean(gradesError)}
      loadingStudents={false}
      assistantGradeScheme={assistantGradeScheme}
      loadingAssistantGradeScheme={loadingAssistantGradeScheme}
      savingAssistantGradeScheme={savingAssistantGradeScheme}
      assistantGradeSchemeError={assistantGradeSchemeError}
      onActivitiesChanged={reloadAssistantGradeScheme}
      onCreateAssistantGradeScheme={createAssistantGradeScheme}
      onUpdateAssistantGradeScheme={updateAssistantGradeScheme}
    />
  );
}
