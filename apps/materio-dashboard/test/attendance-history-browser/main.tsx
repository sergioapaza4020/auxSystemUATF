import { createRoot } from 'react-dom/client';
import { Alert, Box, CssBaseline } from '@mui/material';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { StudentAttendanceHistoryContent } from '../../src/views/attendance/StudentAttendanceHistory';

const dark = new URLSearchParams(window.location.search).get('dark') === '1';
createRoot(document.getElementById('root')!).render(
  <ThemeProvider theme={createTheme({ palette: { mode: dark ? 'dark' : 'light' } })}>
    <CssBaseline />
    <Box sx={{ p: 2, bgcolor: 'background.default', color: 'text.primary', minHeight: '100vh' }}>
      <Alert severity='info' sx={{ mb: 2 }}>
        PRUEBA VISUAL LOCAL · Datos sintéticos · Sin conexión a producción
      </Alert>
      <StudentAttendanceHistoryContent enrollmentId={2} course='Programación — materia sintética' />
    </Box>
  </ThemeProvider>,
);
