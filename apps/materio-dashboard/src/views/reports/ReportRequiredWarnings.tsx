'use client';

import ReportProblemOutlinedIcon from '@mui/icons-material/ReportProblemOutlined';
import { Box, Chip, Stack, Typography } from '@mui/material';

import type { ReportWorkspace } from '@/interfaces/reports/report.interface';
import { requiredDocumentWarnings, type ReportReviewDocument } from './dsa-review-warnings';

interface ReportRequiredWarningsProps {
  workspace: ReportWorkspace;
  document: ReportReviewDocument;
  title: string;
}

export function ReportRequiredWarnings({ workspace, document, title }: ReportRequiredWarningsProps) {
  const warnings = requiredDocumentWarnings(workspace, document);
  const headingId = `${document}-required-warnings-heading`;

  if (!warnings.length) return null;

  return (
    <Box component='section' aria-labelledby={headingId}>
      <Typography
        component='h3'
        variant='h6'
        id={headingId}
        data-tour={document === 'dsa' ? 'assistant-reports-required' : undefined}
      >
        {title}
      </Typography>
      <Stack direction='row' spacing={1} useFlexGap flexWrap='wrap' sx={{ mt: 1 }}>
        {warnings.map(({ label }, index) => (
          <Chip
            key={`${label}-${index}`}
            size='small'
            color='error'
            variant='outlined'
            icon={<ReportProblemOutlinedIcon />}
            label={label}
          />
        ))}
      </Stack>
    </Box>
  );
}
