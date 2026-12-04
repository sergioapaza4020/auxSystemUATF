'use client';

import { Box, Card, CardContent, Skeleton, Stack } from '@mui/material';

export function EnrollmentLoading() {
  return (
    <Stack
      spacing={3}
      role='status'
      aria-label='Cargando materia'
      sx={{ '@media (prefers-reduced-motion: reduce)': { '& .MuiSkeleton-root': { animation: 'none' } } }}
    >
      <Card variant='outlined' aria-hidden>
        <CardContent>
          <Stack direction='row' justifyContent='space-between' spacing={2}>
            <Stack sx={{ flex: 1 }}>
              <Skeleton variant='text' width='30%' height={38} />
              <Skeleton variant='text' width='65%' height={30} />
              <Skeleton variant='text' width='50%' height={24} />
            </Stack>
            <Skeleton variant='rounded' width={72} height={28} />
          </Stack>
        </CardContent>
      </Card>
      <Stack direction='row' spacing={2} aria-hidden>
        <Skeleton variant='rounded' width={144} height={40} />
        <Skeleton variant='rounded' width={122} height={40} />
      </Stack>
      <Card variant='outlined' aria-hidden>
        <CardContent>
          <Skeleton variant='text' width='40%' height={32} />
          <Skeleton variant='text' width='65%' height={24} />
          <Box sx={{ mt: 2 }}>
            <Skeleton variant='rounded' height={104} />
          </Box>
        </CardContent>
      </Card>
    </Stack>
  );
}
