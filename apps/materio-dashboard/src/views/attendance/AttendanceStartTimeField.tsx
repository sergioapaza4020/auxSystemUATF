'use client';

import { Stack, TextField, Typography } from '@mui/material';
import type { SxProps, Theme } from '@mui/material/styles';
import { AdapterDayjs } from '@mui/x-date-pickers/AdapterDayjs';
import { LocalizationProvider } from '@mui/x-date-pickers/LocalizationProvider';
import { TimePicker } from '@mui/x-date-pickers/TimePicker';
import { esES } from '@mui/x-date-pickers/locales';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import 'dayjs/locale/es';

dayjs.extend(customParseFormat);

const clockSx: SxProps<Theme> = {
  bgcolor: 'background.paper',
  backgroundImage: 'none',
  border: 1,
  borderColor: 'divider',
  borderRadius: 2,
  '& .MuiClock-clock': { bgcolor: 'action.hover' },
  '& .MuiClockNumber-root, & .MuiPickersToolbarText-root': { fontVariantNumeric: 'tabular-nums' },
  '& .MuiDialogActions-root': { borderTop: 1, borderColor: 'divider', px: 2, py: 1 },
  '& .Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
};

const mobileDialogSx: SxProps<Theme> = {
  '&& .MuiDialog-paper': {
    minWidth: 0,
    width: 'min(320px, calc(100% - 24px))',
    maxWidth: 'none',
    m: 1.5,
  },
  '& .MuiCalendarOrClockPicker-root > :last-child, & .MuiClockPicker-root': { width: '100%', minWidth: 0 },
};

const clockLocale = {
  ...esES.components.MuiLocalizationProvider.defaultProps.localeText,
  clearButtonLabel: 'Borrar',
  okButtonLabel: 'Aplicar',
};

export function AttendanceStartTimeField({
  date,
  value,
  disabled,
  onChange,
}: {
  date: string;
  value: string;
  disabled: boolean;
  onChange: (time: string) => void;
}) {
  const time = value ? dayjs(`2000-01-01 ${value}`, 'YYYY-MM-DD HH:mm', true) : null;

  return (
    <Stack spacing={1.5}>
      <Typography variant='body2' color='text.secondary'>
        Fecha de la sesión: {date.split('-').reverse().join('/')} · Hora de Bolivia
      </Typography>
      <LocalizationProvider dateAdapter={AdapterDayjs} adapterLocale='es' localeText={clockLocale}>
        <TimePicker
          label='Hora de inicio'
          value={time}
          disabled={disabled}
          ampm={false}
          views={['hours', 'minutes']}
          inputFormat='HH:mm'
          minutesStep={1}
          showToolbar
          closeOnSelect={false}
          desktopModeMediaQuery='@media (min-width: 600px) and (pointer: fine)'
          componentsProps={{ actionBar: { actions: ['clear', 'cancel', 'accept'] } }}
          PaperProps={{ sx: clockSx }}
          DialogProps={{ sx: mobileDialogSx, PaperProps: { sx: clockSx } }}
          onChange={(next, input) => onChange(next?.isValid() ? next.format('HH:mm') : (input ?? ''))}
          renderInput={(params) => (
            <TextField
              {...params}
              fullWidth
              inputProps={{ ...params.inputProps, placeholder: 'HH:mm' }}
              helperText={disabled ? undefined : 'Formato de 24 horas.'}
            />
          )}
        />
      </LocalizationProvider>
    </Stack>
  );
}
