'use client';

import { useId } from 'react';

import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { Box, Button, IconButton, Stack, TextField, Tooltip, Typography } from '@mui/material';

import type { ReportContactLink } from '@/interfaces/reports/report.interface';

interface ReportContactLinkListProps {
  title: string;
  addLabel: string;
  nameLabel: string;
  urlLabel: string;
  namePlaceholder: string;
  urlPlaceholder: string;
  entries: ReportContactLink[];
  disabled?: boolean;
  onChange: (entries: ReportContactLink[]) => void;
}

function isHttpsUrl(value: string) {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

export function ReportContactLinkList({
  title,
  addLabel,
  nameLabel,
  urlLabel,
  namePlaceholder,
  urlPlaceholder,
  entries,
  disabled = false,
  onChange,
}: ReportContactLinkListProps) {
  const idPrefix = useId();

  return (
    <Stack spacing={1.5} sx={{ minWidth: 0 }}>
      <Typography variant='subtitle1'>{title}</Typography>
      {entries.map((entry, index) => {
        const nameMissing = !entry.name.trim();
        const urlMissing = !entry.url.trim();
        const urlInvalid = !urlMissing && !isHttpsUrl(entry.url);
        const labelId = `${idPrefix}-${entry.id}-${index}`;

        return (
          <Stack
            key={entry.id}
            direction={{ xs: 'column', sm: 'row' }}
            spacing={1.5}
            alignItems={{ sm: 'flex-start' }}
            sx={{ minWidth: 0, width: '100%' }}
          >
            <TextField
              fullWidth
              required
              disabled={disabled}
              label={nameLabel}
              placeholder={namePlaceholder}
              value={entry.name}
              FormHelperTextProps={{ id: `${labelId}-name-error` }}
              inputProps={{ maxLength: 150, 'aria-describedby': `${labelId}-name-error` }}
              error={nameMissing}
              helperText={nameMissing ? 'El nombre es obligatorio para este registro.' : ' '}
              onChange={(event) =>
                onChange(entries.map((item) => (item.id === entry.id ? { ...item, name: event.target.value } : item)))
              }
              sx={{ flex: 1, minWidth: 0 }}
            />
            <TextField
              fullWidth
              required
              disabled={disabled}
              type='url'
              label={urlLabel}
              placeholder={urlPlaceholder}
              value={entry.url}
              FormHelperTextProps={{ id: `${labelId}-url-error` }}
              inputProps={{ maxLength: 2048, 'aria-describedby': `${labelId}-url-error` }}
              error={urlMissing || urlInvalid}
              helperText={
                urlMissing
                  ? 'El enlace HTTPS es obligatorio para este registro.'
                  : urlInvalid
                    ? 'Ingresa un enlace válido que comience con https://.'
                    : ' '
              }
              onChange={(event) =>
                onChange(entries.map((item) => (item.id === entry.id ? { ...item, url: event.target.value } : item)))
              }
              sx={{ flex: 1, minWidth: 0 }}
            />
            <Tooltip title={`Eliminar ${title.toLocaleLowerCase('es')} ${entry.name || index + 1}`}>
              <Box sx={{ alignSelf: { xs: 'flex-end', sm: 'center' }, flexShrink: 0 }}>
                <IconButton
                  aria-label={`Eliminar ${title.toLocaleLowerCase('es')} ${entry.name || index + 1}`}
                  color='error'
                  disabled={disabled}
                  onClick={() => onChange(entries.filter((item) => item.id !== entry.id))}
                >
                  <DeleteOutlineIcon />
                </IconButton>
              </Box>
            </Tooltip>
          </Stack>
        );
      })}
      <Button
        variant='outlined'
        startIcon={<AddIcon />}
        disabled={disabled}
        onClick={() => onChange([...entries, { id: crypto.randomUUID(), name: '', url: '' }])}
        sx={{ alignSelf: 'flex-start' }}
      >
        + {addLabel}
      </Button>
    </Stack>
  );
}
