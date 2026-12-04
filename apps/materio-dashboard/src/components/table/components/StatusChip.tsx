import { Box, Chip, Stack, Typography } from '@mui/material';

interface StatusChipProps {
  active?: boolean | null;
}

export function StatusChip({ active }: StatusChipProps) {
  const known = active === true || active === false;
  const label = known ? (active ? 'Activo' : 'Inactivo') : 'Desconocido';
  const color = known ? (active ? 'success' : 'error') : 'default';

  return (
    <Chip
      size='small'
      color={color}
      label={
        <Stack component='span' direction='row' alignItems='center' spacing={0.75}>
          <Box
            component='span'
            aria-hidden='true'
            sx={{
              width: 6,
              height: 6,
              flexShrink: 0,
              borderRadius: '50%',
              bgcolor: 'currentColor',
            }}
          />

          <Typography
            component='span'
            variant='caption'
            sx={{
              color: 'inherit',
              fontWeight: 600,
              lineHeight: 1,
            }}
          >
            {label}
          </Typography>
        </Stack>
      }
      sx={{
        height: 28,

        bgcolor: known ? `${color}.lighterOpacity` : 'action.selected',

        color: known ? `${color}.main` : 'text.secondary',

        '& .MuiChip-label': {
          display: 'flex',
          alignItems: 'center',
          px: 1.25,
        },
      }}
    />
  );
}
