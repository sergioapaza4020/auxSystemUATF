'use client';

// MUI Imports
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Grid from '@mui/material/Grid';
import Skeleton from '@mui/material/Skeleton';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';

import { useMyEnrollments } from '@/hooks/enrollments/useMyEnrollments';

// Enum Imports
import { UserRole } from '@/enums/userRole';
import { hasPermission } from '@/utils/hasPermission';
import type { ICurrentUser } from '@/interfaces/auth/current-user.interface';

// Component Imports
import { TourLauncher } from '@/components/tours/TourLauncher';
import { EnrollmentCard } from '@/components/principal/EnrollmentCard';

export function Principal() {
  const { enrollments, loading: isLoading, error, canRead: canLoad, retry, user } = useMyEnrollments();
  const studentEnrollments = enrollments.filter((enrollment) => enrollment.role === UserRole.STUDENT);

  const assistantEnrollments = enrollments.filter((enrollment) => enrollment.role === UserRole.ASSISTANT);

  return (
    <Stack spacing={{ xs: 4, md: 5 }}>
      {!isLoading && !error && canLoad && user && <TourLauncher id='home' user={user} />}
      {/* Banner de bienvenida */}
      <Box
        sx={{
          position: 'relative',
          overflow: 'hidden',

          px: {
            xs: 3,
            sm: 4,
            md: 5,
          },

          py: {
            xs: 3.5,
            md: 4.5,
          },

          borderRadius: 4,

          color: 'primary.contrastText',

          background: (theme) => `
            linear-gradient(
              120deg,
              ${theme.palette.primary.dark} 0%,
              ${theme.palette.primary.main} 55%,
              ${theme.palette.primary.light} 100%
            )
          `,

          boxShadow: (theme) => `0 12px 30px ${theme.palette.primary.main}22`,
        }}
      >
        {/* Decoración */}
        <Box
          sx={{
            position: 'absolute',

            width: 260,
            height: 260,

            borderRadius: '50%',

            top: -150,
            right: -60,

            bgcolor: 'rgba(255,255,255,0.08)',

            pointerEvents: 'none',
          }}
        />

        <Box
          sx={{
            position: 'absolute',

            width: 180,
            height: 180,

            borderRadius: '50%',

            bottom: -120,
            right: 200,

            bgcolor: 'rgba(255,255,255,0.05)',

            pointerEvents: 'none',
          }}
        />

        <Stack
          direction={{
            xs: 'column',
            md: 'row',
          }}
          alignItems={{
            xs: 'flex-start',
            md: 'center',
          }}
          justifyContent='space-between'
          spacing={4}
          sx={{
            position: 'relative',
            zIndex: 1,
          }}
        >
          {/* Saludo */}
          <Box sx={{ maxWidth: 620 }}>
            <Typography
              component='h1'
              data-tour='home-heading'
              sx={{
                fontSize: {
                  xs: '1.65rem',
                  sm: '1.9rem',
                  md: '2.1rem',
                },

                lineHeight: 1.25,

                fontWeight: 700,

                letterSpacing: '-0.02em',

                color: 'inherit',
              }}
            >
              ¡Hola, {user?.name ?? 'Usuario'}! 👋
            </Typography>

            <Typography
              sx={{
                mt: 1.25,

                maxWidth: 560,

                fontSize: {
                  xs: '0.9rem',
                  md: '1rem',
                },

                lineHeight: 1.65,

                color: 'rgba(255,255,255,0.82)',
              }}
            >
              Gestiona tus materias y consulta tu participación académica desde un solo lugar.
            </Typography>
          </Box>

          {/* Estadísticas */}
          {!isLoading && !error && canLoad && (
            <Stack
              direction='row'
              spacing={1.5}
              sx={{
                width: {
                  xs: '100%',
                  sm: 'auto',
                },
              }}
            >
              <SummaryItem icon='ri-book-open-line' value={studentEnrollments.length} label='Como estudiante' />

              <SummaryItem icon='ri-graduation-cap-line' value={assistantEnrollments.length} label='Como auxiliar' />
            </Stack>
          )}
        </Stack>
      </Box>

      {/* Materias */}
      <Box>
        {/* Cabecera */}
        <Stack direction='row' alignItems='flex-end' justifyContent='space-between' spacing={2} sx={{ mb: 3 }}>
          <Box>
            <Typography
              variant='h5'
              data-tour='home-my-subjects'
              color='text.primary'
              sx={{
                fontWeight: 700,
                letterSpacing: '-0.015em',
              }}
            >
              Mis materias
            </Typography>

            <Typography variant='body2' color='text.secondary' sx={{ mt: 0.75 }}>
              Materias en las que participas actualmente.
            </Typography>
          </Box>

          {!isLoading && !error && canLoad && enrollments.length > 0 && (
            <Typography
              variant='body2'
              color='text.secondary'
              sx={{
                display: {
                  xs: 'none',
                  sm: 'block',
                },
              }}
            >
              {enrollments.length} {enrollments.length === 1 ? 'materia' : 'materias'}
            </Typography>
          )}
        </Stack>

        {/* Loading */}
        {isLoading ? (
          <Grid container spacing={3} role='status' aria-label='Cargando materias'>
            {[1, 2, 3].map((item) => (
              <Grid item xs={12} sm={6} lg={4} key={item}>
                <Skeleton
                  variant='rounded'
                  height={260}
                  sx={{
                    borderRadius: 3,
                  }}
                />
              </Grid>
            ))}
          </Grid>
        ) : error || !canLoad ? (
          <Alert severity='error' action={error && <Button onClick={retry}>Reintentar</Button>}>
            {error ?? (user ? 'No tienes permiso para consultar tus materias.' : 'No se pudo verificar tu sesión.')}
          </Alert>
        ) : enrollments.length === 0 ? (
          user ? (
            <EmptyHomeState user={user} />
          ) : (
            <Alert severity='error'>No se pudo verificar tu sesión.</Alert>
          )
        ) : (
          <Grid container spacing={3}>
            {enrollments.map((enrollment, index) => (
              <Grid item xs={12} sm={6} lg={4} key={enrollment.idEnrollment}>
                <EnrollmentCard enrollment={enrollment} tourTarget={index === 0 ? 'home-subject-card' : undefined} />
              </Grid>
            ))}
          </Grid>
        )}
      </Box>
    </Stack>
  );
}

type EmptyHomeCopy = { title: string; description: string; icon: string; href?: string; action?: string };

export function getEmptyHomeCopy(user: ICurrentUser): EmptyHomeCopy {
  if (user.roles.includes('SUPERADMIN')) {
    return {
      title: 'Bienvenido a la administración del sistema',
      description: 'Puedes gestionar el sistema desde las opciones administrativas del menú lateral.',
      icon: 'ri-settings-3-line',
      ...(hasPermission(user, 'user.get-all') && {
        href: '/dashboard/super-admin/users',
        action: 'Administrar usuarios',
      }),
    };
  }

  if (user.roles.includes('ADMIN')) {
    return {
      title: 'Panel administrativo de tu carrera',
      description: 'Gestiona la actividad académica y las materias dentro del alcance de tu carrera.',
      icon: 'ri-building-4-line',
      ...(hasPermission(user, 'academic-scope.read') && {
        href: '/dashboard/academic-scope',
        action: 'Abrir gestión académica',
      }),
    };
  }

  if (user.roles.includes('DIRECTOR')) {
    return {
      title: 'Supervisión académica de tu carrera',
      description: 'Consulta las materias y su actividad académica dentro de la carrera que diriges.',
      icon: 'ri-book-open-line',
      ...(hasPermission(user, 'academic-scope.read') && {
        href: '/dashboard/academic-scope',
        action: 'Consultar actividad académica',
      }),
    };
  }

  if (user.roles.includes('DEAN')) {
    return {
      title: 'Supervisión académica de tu facultad',
      description: 'Consulta la actividad de las materias dentro del alcance de tu facultad.',
      icon: 'ri-government-line',
      ...(hasPermission(user, 'academic-scope.read') && {
        href: '/dashboard/academic-scope',
        action: 'Consultar actividad académica',
      }),
    };
  }

  if (user.roles.includes('TEACHER')) {
    return {
      title: 'Aún no tienes materias asignadas',
      description: 'Cuando se te asigne una materia, aparecerá aquí para que consultes su actividad académica.',
      icon: 'ri-presentation-line',
    };
  }

  if (user.roles.includes('ASSISTANT')) {
    return {
      title: 'No tienes materias asignadas',
      description: 'Las materias en las que participes como auxiliar aparecerán aquí cuando estén activas.',
      icon: 'ri-graduation-cap-line',
    };
  }

  return {
    title: 'No tienes matrículas activas',
    description: 'Las materias en las que estés matriculado aparecerán aquí durante el periodo académico activo.',
    icon: 'ri-book-open-line',
  };
}

function EmptyHomeState({ user }: { user: ICurrentUser }) {
  const copy = getEmptyHomeCopy(user);

  return (
    <Card variant='outlined' sx={{ borderRadius: 3 }}>
      <CardContent>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2.5} alignItems={{ sm: 'center' }}>
          <Box
            aria-hidden='true'
            sx={{
              width: 52,
              height: 52,
              flexShrink: 0,
              display: 'grid',
              placeItems: 'center',
              borderRadius: 2,
              color: 'primary.main',
              bgcolor: 'action.hover',
              '& i': { fontSize: '1.6rem' },
            }}
          >
            <i className={copy.icon} />
          </Box>
          <Box sx={{ flex: 1 }}>
            <Typography variant='h6' component='h2' sx={{ fontWeight: 700 }}>
              {copy.title}
            </Typography>
            <Typography variant='body2' color='text.secondary' sx={{ mt: 0.5 }}>
              {copy.description}
            </Typography>
          </Box>
          {copy.href && copy.action && (
            <Button href={copy.href} variant='outlined' endIcon={<i className='ri-arrow-right-line' />}>
              {copy.action}
            </Button>
          )}
        </Stack>
      </CardContent>
    </Card>
  );
}

/* -------------------------------------------------------------------------- */
/* Summary Item                                                               */
/* -------------------------------------------------------------------------- */

interface SummaryItemProps {
  icon: string;
  value: number;
  label: string;
}

function SummaryItem({ icon, value, label }: SummaryItemProps) {
  return (
    <Box
      sx={{
        minWidth: {
          xs: 0,
          sm: 155,
        },

        flex: {
          xs: 1,
          sm: 'initial',
        },

        display: 'flex',
        alignItems: 'center',

        gap: 1.5,

        px: {
          xs: 1.5,
          sm: 2,
        },

        py: 1.5,

        borderRadius: 2.5,

        border: '1px solid rgba(255,255,255,0.14)',

        bgcolor: 'rgba(255,255,255,0.10)',

        backdropFilter: 'blur(6px)',
      }}
    >
      <Box
        sx={{
          width: 38,
          height: 38,

          flexShrink: 0,

          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',

          borderRadius: 2,

          bgcolor: 'rgba(255,255,255,0.12)',

          '& i': {
            fontSize: '1.25rem',
          },
        }}
      >
        <i className={icon} />
      </Box>

      <Box sx={{ minWidth: 0 }}>
        <Typography
          sx={{
            fontSize: '1.25rem',
            lineHeight: 1.2,
            fontWeight: 700,
            color: 'inherit',
          }}
        >
          {value}
        </Typography>

        <Typography
          sx={{
            mt: 0.25,

            fontSize: '0.72rem',

            whiteSpace: 'nowrap',

            color: 'rgba(255,255,255,0.72)',
          }}
        >
          {label}
        </Typography>
      </Box>
    </Box>
  );
}
