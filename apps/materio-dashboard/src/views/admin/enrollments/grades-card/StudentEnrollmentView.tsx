'use client';

import { useCallback, useState } from 'react';
import type { ReactNode } from 'react';

import { Alert, Box, Card, CardContent, Chip, Stack, Typography } from '@mui/material';

import { TourLauncher } from '@/components/tours/TourLauncher';
import SectionNavigation from '@/components/SectionNavigation';
import type { IEnrollment } from '@/interfaces/enrollments/enrollment.interface';
import type { IGrade } from '@/interfaces/grades/grade.interface';
import { EnrollmentHeader } from '../EnrollmentHeader';
import { StudentGradeCell } from '../StudentGradeCell';
import { GradeSchemeCard } from '../GradeSchemeCard';
import { StudentGradesView } from './StudentGradesView';
import { StudentAttendanceCheckIn } from '@/views/attendance/StudentAttendanceCheckIn';
import { StudentAttendanceHistory, canReadStudentAttendanceHistory } from '@/views/attendance/StudentAttendanceHistory';
import { useAuth } from '@/hooks/useAuth';

const sectionIds = {
  attendance: 'enrollment-attendance',
  history: 'enrollment-attendance-history',
  scheme: 'enrollment-scheme',
  performance: 'enrollment-performance',
  grades: 'enrollment-grades',
};

const sections = [
  {
    id: sectionIds.attendance,
    label: 'Registro de asistencia',
    icon: <i className='ri-calendar-line' aria-hidden />,
  },
  { id: sectionIds.history, label: 'Mis asistencias', icon: <i className='ri-history-line' aria-hidden /> },
  { id: sectionIds.scheme, label: 'Esquema de la materia', icon: <i className='ri-list-check' aria-hidden /> },
  {
    id: sectionIds.performance,
    label: 'Mi rendimiento académico',
    icon: <i className='ri-bar-chart-line' aria-hidden />,
  },
  { id: sectionIds.grades, label: 'Mis calificaciones', icon: <i className='ri-file-list-line' aria-hidden /> },
];

export function StudentEnrollmentView({
  enrollment,
  grades,
  loading,
  gradesFeedback,
  tourBlocked,
}: {
  enrollment: IEnrollment;
  grades: IGrade[];
  loading: boolean;
  gradesFeedback?: ReactNode;
  tourBlocked?: boolean;
}) {
  const scheme = enrollment.course.gradeScheme;

  const additionalGrades = grades.filter(
    (grade) => grade.gradeSchemeDetail.gradeScheme.idGradeScheme !== scheme?.idGradeScheme,
  );

  const additionalGradesSection = !loading && !gradesFeedback && additionalGrades.length > 0 && (
    <Card component='section' aria-label='Calificaciones de auxiliatura'>
      <CardContent>
        <Stack spacing={2}>
          <Typography variant='h6'>Calificaciones de auxiliatura</Typography>
          {additionalGrades.map(({ idGrade, activity, score, gradeSchemeDetail }) => (
            <Stack key={idGrade} direction={{ xs: 'column', sm: 'row' }} spacing={1} justifyContent='space-between'>
              <Box>
                <Typography>{activity?.name ?? gradeSchemeDetail.gradeItem.name}</Typography>
                <Typography variant='body2' color='text.secondary'>
                  {gradeSchemeDetail.gradeScheme.name} · {gradeSchemeDetail.gradeItem.name}
                </Typography>
                {activity?.countsTowardGrade === false && <Chip size='small' label='No cuenta para el promedio' />}
              </Box>
              <StudentGradeCell score={Number(score)} maximum={100} total />
            </Stack>
          ))}
        </Stack>
      </CardContent>
    </Card>
  );

  const { user } = useAuth();
  const canReadHistory = canReadStudentAttendanceHistory(user, enrollment);
  const [attendanceRevision, setAttendanceRevision] = useState(0);
  const refreshAttendance = useCallback(() => setAttendanceRevision((value) => value + 1), []);

  const schemeOverview = (
    <Box component='section' id={sectionIds.scheme} aria-label='Esquema de la materia' tabIndex={-1}>
      <GradeSchemeCard enrollment={enrollment} />
    </Box>
  );

  return (
    <Stack spacing={3}>
      {!loading && !tourBlocked && <TourLauncher key={enrollment.idEnrollment} id='student-course' />}
      <EnrollmentHeader enrollment={enrollment} tourTarget='student-course-heading' />
      <SectionNavigation
        label='Secciones de la matrícula'
        items={sections.filter((section) => section.id !== sectionIds.history || canReadHistory)}
        responsive
        tourTarget='student-course-navigation'
      />
      <Box component='section' id={sectionIds.attendance} aria-label='Registro de asistencia' tabIndex={-1}>
        <StudentAttendanceCheckIn enrollment={enrollment} onAcademicRefresh={refreshAttendance} />
      </Box>
      {canReadHistory && (
        <Box component='section' id={sectionIds.history} aria-label='Mis asistencias' tabIndex={-1}>
          <StudentAttendanceHistory enrollment={enrollment} revision={attendanceRevision} />
        </Box>
      )}
      {scheme ? (
        <StudentGradesView
          scheme={scheme}
          grades={grades}
          loading={loading}
          schemeMultiplier={1}
          maximumScore={100}
          studentEnrollmentId={enrollment.idEnrollment}
          attendanceRevision={attendanceRevision}
          schemeOverview={schemeOverview}
          sectionIds={sectionIds}
          gradesFeedback={gradesFeedback}
          additionalGrades={additionalGradesSection}
        />
      ) : (
        <>
          {schemeOverview}
          <Box component='section' id={sectionIds.performance} aria-label='Mi rendimiento académico' tabIndex={-1}>
            <Alert severity='info'>
              Esta materia todavía no tiene un esquema para mostrar tu rendimiento académico.
            </Alert>
          </Box>
          <Box component='section' id={sectionIds.grades} aria-label='Mis calificaciones' tabIndex={-1}>
            {gradesFeedback ??
              (additionalGradesSection || <Alert severity='info'>Aún no hay calificaciones disponibles.</Alert>)}
          </Box>
        </>
      )}
    </Stack>
  );
}
