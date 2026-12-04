import { createRoot } from 'react-dom/client';
import { CssBaseline } from '@mui/material';
import { Experimental_CssVarsProvider, experimental_extendTheme } from '@mui/material/styles';
import type {} from '@mui/material/themeCssVarsAugmentation';
import '@/app/globals.css';
import colorSchemes from '@core/theme/colorSchemes';
import spacing from '@core/theme/spacing';
import typography from '@core/theme/typography';
import VerticalLayout from '@layouts/VerticalLayout';
import Navbar from '@layouts/components/vertical/Navbar';
import { setAccessToken } from '@/utils/authCookies';
import { ReportPage } from '@/views/reports/ReportPage';

const query = new URLSearchParams(location.search);
setAccessToken(query.get('token') ?? '');
const mode = query.has('dark') ? 'dark' : 'light';
const theme = experimental_extendTheme({
  colorSchemes: colorSchemes(),
  ...spacing,
  typography: typography(''),
  mainColorChannels: {
    light: '46 38 61',
    dark: '231 227 252',
    lightShadow: '46 38 61',
    darkShadow: '19 17 32',
  },
});

const root = createRoot(document.getElementById('root')!);

function render() {
  root.render(
    <Experimental_CssVarsProvider theme={theme} defaultMode={mode} modeStorageKey={`report-browser-${mode}`}>
      <CssBaseline />
      <VerticalLayout navbar={<Navbar>SIGAD UATF</Navbar>}>
        <ReportPage id={Number(new URLSearchParams(location.search).get('enrollment') ?? '1')} />
      </VerticalLayout>
    </Experimental_CssVarsProvider>,
  );
}

render();
window.addEventListener('popstate', render);
