'use client';

import { useEffect, useId, useState } from 'react';

import { FormControlLabel, Grid, Switch, TextField, Typography } from '@mui/material';

import type { IActivity } from '@/interfaces/activities/activity.interface';
import { DateField } from '@/components/DateField';

export interface IActivityFormData {
  name: string;
  description: string;
  dueDate: string;
  countsTowardGrade?: boolean;
  includeInReport?: boolean;
}

interface ActivityFormProps {
  initialValue?: IActivity | null;
  participationLocked?: boolean;
  onChange: (data: IActivityFormData) => void;
}

export function ActivityForm({ initialValue, participationLocked, onChange }: ActivityFormProps) {
  const participationHelp = useId();
  const reportHelp = useId();
  const [name, setName] = useState(initialValue?.name ?? '');
  const [description, setDescription] = useState(initialValue?.description ?? '');
  const [dueDate, setDueDate] = useState(initialValue?.dueDate ?? '');

  const [countsTowardGrade, setCountsTowardGrade] = useState(initialValue?.countsTowardGrade ?? true);
  const [includeInReport, setIncludeInReport] = useState(initialValue?.includeInReport ?? true);

  useEffect(() => {
    setCountsTowardGrade(initialValue?.countsTowardGrade ?? true);
    setIncludeInReport(initialValue?.includeInReport ?? true);
    setName(initialValue?.name ?? '');
    setDescription(initialValue?.description ?? '');
    setDueDate(initialValue?.dueDate ?? '');
  }, [initialValue]);

  useEffect(() => {
    onChange({
      name,
      description,
      dueDate,
      countsTowardGrade,
      includeInReport,
    });
  }, [name, description, dueDate, countsTowardGrade, includeInReport, onChange]);

  return (
    <Grid container spacing={4}>
      <Grid item xs={12}>
        <TextField
          fullWidth
          required
          autoFocus
          label='Nombre de la actividad'
          placeholder='Ej. Práctica de laboratorio'
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </Grid>

      <Grid item xs={12}>
        <TextField
          fullWidth
          multiline
          minRows={3}
          maxRows={5}
          label='Descripción'
          placeholder='Describe brevemente la actividad (opcional)'
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </Grid>

      <Grid item xs={12}>
        <DateField fullWidth required label='Fecha de entrega' value={dueDate} onChange={setDueDate} />
      </Grid>
      <Grid item xs={12} sm={6}>
        <FormControlLabel
          label='Participa en el promedio'
          control={
            <Switch
              checked={countsTowardGrade}
              disabled={participationLocked}
              inputProps={{ 'aria-describedby': participationHelp }}
              onChange={(_, checked) => setCountsTowardGrade(checked)}
            />
          }
        />
        <Typography id={participationHelp} variant='body2' color='text.secondary'>
          {participationLocked
            ? 'La participación está bloqueada porque este criterio ya tiene calificaciones registradas.'
            : 'Al desactivar esta opción, las notas siguen visibles para el estudiante y quedan fuera del promedio.'}
        </Typography>
      </Grid>
      <Grid item xs={12} sm={6}>
        <FormControlLabel
          label='Incluir en informes'
          control={
            <Switch
              checked={includeInReport}
              inputProps={{ 'aria-describedby': reportHelp }}
              onChange={(_, checked) => setIncludeInReport(checked)}
            />
          }
        />
        <Typography id={reportHelp} variant='body2' color='text.secondary'>
          Habilita la actividad para las secciones de detalle que correspondan según las reglas de cada informe.
        </Typography>
      </Grid>
    </Grid>
  );
}
