import { createRoot } from 'react-dom/client';
import { CssBaseline, ThemeProvider, createTheme } from '@mui/material';
import { setAccessToken } from '@/utils/authCookies';
import { ReportPage } from '@/views/reports/ReportPage';

const query = new URLSearchParams(location.search);
setAccessToken(query.get('token') ?? '');
const theme = createTheme({ palette: { mode: query.has('dark') ? 'dark' : 'light' } });
createRoot(document.getElementById('root')!).render(
  <ThemeProvider theme={theme}>
    <CssBaseline />
    <main style={{ maxWidth: 1200, padding: 16, margin: 'auto' }}>
      <ReportPage id={Number(query.get('enrollment') ?? '1')} />
    </main>
  </ThemeProvider>,
);
