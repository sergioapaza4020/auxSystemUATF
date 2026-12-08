'use client';

import { useState } from 'react';

import { assistantGradeItemLabel, isRetiredGlobalGradeItem } from '@repo/grade-calculations/assistant-grade-items';

import { Button, Card, CardContent, CardHeader, Grid, TextField } from '@mui/material';

import Form from '@components/Form';

import { useGradeItems } from '@/hooks/grade-items';

import { LoadingOverlay } from '@/components/feedback/LoadingOverlay';

import { GradeSchemeItemsEditor } from '@/views/admin/grade-schemes/components/GradeSchemeItemsEditor';

import { useAssistantGradeScheme } from '@/hooks/assistant-grade-schemes/useAssistantGradeScheme';

import { useAssistantGradeSchemeForm } from '@/hooks/assistant-grade-schemes/useAssistantGradeSchemeForm';

interface AssistantGradeSchemeFormProps {
  idCourse: number;
}

export function AssistantGradeSchemeForm({ idCourse }: AssistantGradeSchemeFormProps) {
  const [saving, setSaving] = useState(false);

  const {
    form,
    updateField,
    handleGradeItemChange,
    handlePercentageChange,
    handlePermissionWeightChange,
    totalPercentage,
    isValid,
  } = useAssistantGradeSchemeForm();

  const { create } = useAssistantGradeScheme(idCourse);

  const { gradeItems, loading: loadingGradeItems } = useGradeItems(true, idCourse);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!isValid) {
      return;
    }

    setSaving(true);

    try {
      await create(form);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader
        title='Configurar evaluación del auxiliar'
        subheader='Define el porcentaje que representa tu trabajo y cómo se distribuye internamente.'
      />

      <CardContent>
        <Form onSubmit={handleSubmit} id='assistant-grade-scheme-form'>
          <Grid container spacing={5}>
            <Grid item xs={12}>
              <TextField
                fullWidth
                required
                type='number'
                label='Porcentaje del auxiliar'
                value={form.assistantPercentage || ''}
                error={form.assistantPercentage < 0 || form.assistantPercentage > 100}
                onChange={(event) => {
                  let value = Math.round(Number(event.target.value));

                  value = Math.min(Math.max(value, 0), 100);

                  updateField('assistantPercentage', Number(value));
                }}
                inputProps={{
                  min: 0,
                  max: 100,
                  step: 1,
                }}
                helperText={
                  form.assistantPercentage < 0 || form.assistantPercentage > 100
                    ? 'Debe estar entre 0 y 100'
                    : 'Porcentaje que representa el auxiliar dentro de la materia.'
                }
              />
            </Grid>

            <Grid item xs={12}>
              <TextField
                fullWidth
                label='Nombre'
                value={form.name ?? ''}
                onChange={(event) => updateField('name', event.target.value)}
              />
            </Grid>

            <Grid item xs={12}>
              <TextField
                fullWidth
                multiline
                maxRows={4}
                label='Descripción'
                value={form.description ?? ''}
                onChange={(event) => updateField('description', event.target.value)}
              />
            </Grid>

            <Grid item xs={12} md={9}>
              <GradeSchemeItemsEditor
                gradeItems={gradeItems.filter((item) => item.isActive && !isRetiredGlobalGradeItem(item))}
                getGradeItemLabel={assistantGradeItemLabel}
                details={form.details}
                loading={loadingGradeItems}
                totalPercentage={totalPercentage}
                onGradeItemChange={handleGradeItemChange}
                onPercentageChange={handlePercentageChange}
                onPermissionWeightChange={handlePermissionWeightChange}
              />
            </Grid>

            <Grid item xs={12}>
              <Button variant='contained' type='submit' disabled={!isValid || saving}>
                Guardar configuración
              </Button>
            </Grid>
          </Grid>
        </Form>
      </CardContent>

      <LoadingOverlay open={saving} />
    </Card>
  );
}
