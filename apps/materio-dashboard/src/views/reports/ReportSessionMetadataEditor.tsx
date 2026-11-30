'use client';

import { Stack, TextField } from '@mui/material';

export function ReportSessionMetadataEditor({
  topic,
  activity,
  disabled,
  onChange,
}: {
  topic: string;
  activity: string;
  disabled: boolean;
  onChange: (field: 'topic' | 'activity', value: string) => void;
}) {
  return (
    <Stack spacing={1.5}>
      <TextField
        fullWidth
        label='Tema de la clase'
        value={topic}
        disabled={disabled}
        inputProps={{ maxLength: 255 }}
        error={[...topic.trim()].length > 255}
        helperText={topic.trim() ? undefined : 'Sin tema'}
        onChange={(event) => onChange('topic', event.target.value)}
      />
      <TextField
        fullWidth
        label='Actividad desarrollada'
        value={activity}
        disabled={disabled}
        inputProps={{ maxLength: 255 }}
        error={[...activity.trim()].length > 255}
        helperText={activity.trim() ? undefined : 'Sin actividad'}
        onChange={(event) => onChange('activity', event.target.value)}
      />
    </Stack>
  );
}
