import { Alert, Box, Chip, MenuItem, Stack, TextField, Typography } from '@mui/material';

import type { ReportSchedule, ReportWorkspace } from '@/interfaces/reports/report.interface';

export function ReportScheduleEditor({
  rows,
  form,
  onChange,
  disabled,
}: {
  rows: ReportSchedule[];
  form: ReportWorkspace['form'];
  onChange: (rows: ReportSchedule[]) => void;
  disabled: boolean;
}) {
  const slots = Object.entries(form.slots);
  const schedules = [rows[0] ?? {}, rows[1] ?? {}];

  const interval = ({ start, end }: ReportSchedule) =>
    slots.find(([from, to]) => (start ? from === start : to === end));

  const overlaps = (day: string | undefined, candidate: [string, string] | undefined, other: ReportSchedule) => {
    const occupied = interval(other);

    return !!(
      day &&
      day === other.day &&
      candidate &&
      occupied &&
      candidate[0] < occupied[1] &&
      occupied[0] < candidate[1]
    );
  };

  return (
    <Stack spacing={2}>
      {(!!form.scheduleReview.needsReview.length || !!form.scheduleReview.extraSchedules) && (
        <Alert severity='warning'>
          Hay horarios anteriores que requieren revisión. Se muestran los valores compatibles de los dos primeros.
          {form.scheduleReview.extraSchedules
            ? ' El informe usará los dos horarios del formulario. Los anteriores quedarán en el historial.'
            : ''}
        </Alert>
      )}
      {overlaps(schedules[0].day, interval(schedules[0]), schedules[1]) && (
        <Alert severity='warning'>Los horarios del mismo día deben usar franjas sin solapamiento.</Alert>
      )}
      {schedules.map((row, index) => {
        const other = schedules[1 - index];

        const edit = (changes: Partial<ReportSchedule>) =>
          onChange(schedules.map((value, position) => (position === index ? { ...value, ...changes } : value)));

        const suffix = `del horario ${index + 1}`;
        const selected = slots.findIndex(([start, end]) => start === row.start && end === row.end);

        return (
          <Box
            component='fieldset'
            disabled={disabled}
            key={index}
            sx={{ minWidth: 0, border: 1, borderColor: 'divider', borderRadius: 1, p: 2 }}
          >
            <Typography component='legend'>Horario {index + 1}</Typography>
            <Stack spacing={2}>
              <Chip label='PRESENCIAL · 135 minutos' sx={{ alignSelf: 'flex-start' }} />
              <TextField
                select
                fullWidth
                disabled={disabled}
                label={`Día de la semana ${suffix}`}
                value={row.day ?? ''}
                onChange={(event) => edit({ day: event.target.value || undefined })}
              >
                <MenuItem value=''>Sin seleccionar</MenuItem>
                {Object.entries(form.days).map(([value, label]) => (
                  <MenuItem key={value} value={value} disabled={overlaps(value, interval(row), other)}>
                    {label}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                fullWidth
                disabled={disabled}
                label={`Franja horaria ${suffix}`}
                value={selected < 0 ? '' : String(selected + 1)}
                helperText={selected < 0 && (row.start || row.end) ? 'Selecciona una franja completa.' : undefined}
                onChange={(event) => {
                  const chosen = slots[Number(event.target.value) - 1];

                  edit({ start: chosen?.[0], end: chosen?.[1] });
                }}
              >
                <MenuItem value=''>Sin seleccionar</MenuItem>
                {slots.map(([start, end], position) => (
                  <MenuItem key={start} value={String(position + 1)} disabled={overlaps(row.day, [start, end], other)}>
                    {`${start} - ${end}`}
                  </MenuItem>
                ))}
              </TextField>
            </Stack>
          </Box>
        );
      })}
    </Stack>
  );
}
