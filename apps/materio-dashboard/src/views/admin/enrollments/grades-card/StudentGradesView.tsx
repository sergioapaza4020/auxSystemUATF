'use client';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

import {
  activeCriteria,
  weightedScore,
  isAttendanceCriterion,
  criterionScore,
  totalScore,
} from '@repo/grade-calculations';

import { Alert, Box, Card, CardContent, LinearProgress, Stack, Typography } from '@mui/material';

import { PageLoading } from '@/components/feedback/PageLoading';

import { tableToolbarSx } from '@/components/table';

import type { IGrade } from '@/interfaces/grades/grade.interface';
import type { IGradeScheme } from '@/interfaces/grade-schemes/grade-scheme.interface';
import type { IStudentAttendance } from '@/interfaces/attendances/attendance.interface';
import { getMyStudentAttendance } from '@/api/attendances.service';
import { getApiErrorMessage } from '@/utils/http/getApiErrorMessage';
import { calculateActivitiesAverage } from '@/utils/activities-average';
import { GradeViewToggle, DEFAULT_GRADE_DISPLAY_MODE, type GradeDisplayMode } from '../GradeViewToggle';
import { StudentGradeCell } from '../StudentGradeCell';
import { AcademicCriteria, academicSurfaceStyles } from '../student-record/AcademicCriteria';

interface StudentGradesViewProps {
  scheme: IGradeScheme;
  grades: IGrade[];
  loading: boolean;
  schemeMultiplier: number;
  maximumScore: number;
  attendance?: IStudentAttendance | null;
  attendanceLoading?: boolean;
  studentEnrollmentId?: number;
  attendanceRevision?: number;
  schemeOverview?: ReactNode;
  sectionIds?: { performance: string; grades: string };
  gradesFeedback?: ReactNode;
  additionalGrades?: ReactNode;
}

export function StudentGradesView({
  scheme,
  grades,
  loading,
  schemeMultiplier,
  maximumScore,
  attendance,
  attendanceLoading = false,
  studentEnrollmentId,
  attendanceRevision = 0,
  schemeOverview,
  sectionIds,
  gradesFeedback,
  additionalGrades,
}: StudentGradesViewProps) {
  const [mode, setMode] = useState<GradeDisplayMode>(DEFAULT_GRADE_DISPLAY_MODE);
  const [ownAttendance, setOwnAttendance] = useState<IStudentAttendance | null>(null);
  const [loadingOwnAttendance, setLoadingOwnAttendance] = useState(false);
  const [attendanceError, setAttendanceError] = useState<string | null>(null);
  const hasAttendance = activeCriteria(scheme.details).some((detail) => isAttendanceCriterion(detail.gradeItem.name));

  useEffect(() => {
    let active = true;

    setOwnAttendance(null);
    setAttendanceError(null);

    if (!studentEnrollmentId || !hasAttendance) {
      setLoadingOwnAttendance(false);

      return;
    }

    setLoadingOwnAttendance(true);
    void getMyStudentAttendance(studentEnrollmentId)
      .then((data) => {
        if (active) setOwnAttendance(data);
      })
      .catch((error: unknown) => {
        if (active) setAttendanceError(getApiErrorMessage(error));
      })
      .finally(() => {
        if (active) setLoadingOwnAttendance(false);
      });

    return () => {
      active = false;
    };
  }, [studentEnrollmentId, hasAttendance, attendanceRevision]);
  const attendanceSummary = studentEnrollmentId ? ownAttendance : attendance;
  const details = activeCriteria(scheme.details).sort((a, b) => a.order - b.order);

  const results = details.map((detail) => {
    const activities = detail.activities.filter((activity) => activity.isActive);

    const directGrade = grades.find(
      (grade) => !grade.activity && grade.gradeSchemeDetail.idGradeSchemeDetail === detail.idGradeSchemeDetail,
    );

    const rawScore = criterionScore({
      attendance: isAttendanceCriterion(detail.gradeItem.name)
        ? (attendanceSummary ?? { totalSessions: 0, percentage: 0 })
        : undefined,
      activityCount: activities.filter((activity) => activity.countsTowardGrade !== false).length,
      activityScore: calculateActivitiesAverage(detail.activities, grades),
      directScore: directGrade ? Number(directGrade.score) : null,
    });

    return {
      idGradeSchemeDetail: detail.idGradeSchemeDetail,
      rawScore,
      weightedScore: weightedScore(rawScore, Number(detail.percentage), schemeMultiplier),
    };
  });

  const currentScore = weightedScore(
    totalScore(
      results.map((result, index) => ({ score: result.rawScore, percentage: Number(details[index].percentage) })),
    ),
    100,
    schemeMultiplier,
  );

  const maxima = details.map((detail) => ({
    idGradeSchemeDetail: detail.idGradeSchemeDetail,
    maximumScore: weightedScore(100, Number(detail.percentage), schemeMultiplier)!,
  }));

  const isLoading = loading || attendanceLoading || loadingOwnAttendance;

  if (isLoading && !sectionIds)
    return (
      <Stack spacing={3}>
        {schemeOverview}
        <PageLoading />
      </Stack>
    );

  return (
    <Stack spacing={3}>
      <Box
        sx={{
          display: 'grid',
          gap: 3,
          alignItems: 'start',
          gridTemplateColumns: {
            xs: 'minmax(0,1fr)',
            lg: schemeOverview ? 'minmax(0, 5fr) minmax(0, 7fr)' : 'minmax(0,1fr)',
          },
        }}
      >
        {schemeOverview}
        <Card
          component='section'
          id={sectionIds?.performance}
          data-tour-pending={sectionIds && isLoading && !gradesFeedback ? '' : undefined}
          tabIndex={sectionIds ? -1 : undefined}
          aria-label='Mi rendimiento académico'
          sx={academicSurfaceStyles}
        >
          {gradesFeedback ? (
            <CardContent>
              <Alert severity='info'>El rendimiento estará disponible cuando se carguen tus calificaciones.</Alert>
            </CardContent>
          ) : isLoading ? (
            <PageLoading />
          ) : (
            <CardContent>
              <Stack
                sx={{ ...tableToolbarSx, px: 0 }}
                direction={{ xs: 'column', sm: 'row' }}
                spacing={2}
                justifyContent='space-between'
                alignItems={{ sm: 'center' }}
              >
                <Typography variant='h5' fontWeight={600}>
                  Mi rendimiento académico
                </Typography>
                <GradeViewToggle
                  value={mode}
                  onChange={setMode}
                  sx={{
                    bgcolor: 'action.hover',
                    border: '1px solid',
                    borderColor: 'divider',
                    p: 0.5,
                    borderRadius: 2,
                    '& .MuiToggleButton-root': {
                      minHeight: 44,
                      px: 2,
                      border: 0,
                      borderRadius: 'inherit',
                      typography: 'body2',
                      fontWeight: 600,
                    },
                    '& .MuiToggleButton-root.Mui-selected': {
                      bgcolor: 'primary.main',
                      color: 'primary.contrastText',
                      '&:hover': { bgcolor: 'primary.dark' },
                    },
                  }}
                />
              </Stack>
              <Typography variant='body2' color='text.secondary' sx={{ mt: 3 }}>
                {attendanceError ? 'Resultado parcial · Asistencia no disponible' : 'Resultado actual · Acumulado'}
              </Typography>
              <Box
                sx={(theme) => ({
                  '& > .MuiTypography-root': { ...theme.typography.h3, fontWeight: 700, color: 'primary.main' },
                })}
              >
                <StudentGradeCell score={currentScore} maximum={maximumScore} total />
              </Box>
              {currentScore !== null && (
                <LinearProgress
                  aria-label='Resultado acumulado'
                  variant='determinate'
                  value={currentScore}
                  sx={{ mt: 2, borderRadius: 1 }}
                />
              )}
              <Typography variant='caption' color='text.secondary' sx={{ display: 'block', mt: 2 }}>
                Las actividades pendientes se muestran como --; su aporte se interpreta según las reglas de la materia.
              </Typography>
            </CardContent>
          )}
        </Card>
      </Box>
      <Typography
        id={sectionIds?.grades}
        data-tour={sectionIds && !isLoading && !gradesFeedback && details.length ? 'student-course-grades' : undefined}
        tabIndex={sectionIds ? -1 : undefined}
        variant='h5'
        variantMapping={sectionIds ? { h5: 'h2' } : undefined}
      >
        Mis calificaciones
      </Typography>
      {gradesFeedback ??
        (isLoading ? (
          <LinearProgress aria-label='Cargando calificaciones' />
        ) : (
          <>
            {!details.length && <Alert severity='info'>El esquema todavía no tiene criterios.</Alert>}
            <AcademicCriteria
              scheme={scheme}
              results={results}
              maxima={maxima}
              grades={grades}
              attendance={attendanceSummary ?? null}
              attendanceError={attendanceError}
              mode={mode}
            />
            {additionalGrades}
          </>
        ))}
    </Stack>
  );
}
