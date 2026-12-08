'use client';

import { useState } from 'react';

import { isAxiosError } from 'axios';

import {
  assistantGradeItemLabel,
  isRetiredGlobalGradeItem,
  normalizeEvaluationName,
} from '@repo/grade-calculations/assistant-grade-items';

import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  Switch,
  Grid,
  Stack,
  TextField,
  Typography,
} from '@mui/material';

import { getApiErrorMessage } from '@/utils/http/getApiErrorMessage';

import Form from '@components/Form';
import { TourLauncher } from '@/components/tours/TourLauncher';

import type { IGradeItem } from '@/interfaces/grade-items/grade-item.interface';
import type {
  IAssistantGradeSchemeDetail,
  IAssistantGradeSchemeCreate,
} from '@/interfaces/grade-schemes/assistant-grade-scheme.interface';

import { useAssistantGradeSchemeForm } from '@/hooks/assistant-grade-schemes/useAssistantGradeSchemeForm';

import { GradeSchemeItemsEditor } from '../grade-schemes/components/GradeSchemeItemsEditor';
import { LoadingOverlay } from '@/components/feedback/LoadingOverlay';

interface AssistantGradeSchemeDialogProps {
  open: boolean;
  guideConfiguration?: boolean;
  loading: boolean;
  gradeItems: IGradeItem[];
  loadingGradeItems: boolean;
  gradeItemsError?: string;
  onRetryGradeItems?: () => void;
  onReloadScheme?: () => Promise<void>;
  initialValue?: IAssistantGradeSchemeCreate;
  existingItems?: IGradeItem[];
  archivedDetails?: IAssistantGradeSchemeDetail[];
  onCreateType?: (name: string) => Promise<IGradeItem>;
  onClose: () => void;
  onSubmit: (data: IAssistantGradeSchemeCreate) => Promise<void>;
}

export function AssistantGradeSchemeDialog({
  open,
  guideConfiguration,
  loading,
  gradeItems,
  loadingGradeItems,
  gradeItemsError,
  onRetryGradeItems,
  onReloadScheme,
  initialValue,
  existingItems = [],
  archivedDetails = [],
  onCreateType,
  onClose,
  onSubmit,
}: AssistantGradeSchemeDialogProps) {
  const {
    form,
    updateField,
    handleGradeItemChange,
    handlePercentageChange,
    handlePermissionWeightChange,
    totalPercentage,
    isValid,
  } = useAssistantGradeSchemeForm({
    initialValue,
  });

  const [tourRunning, setTourRunning] = useState(false);
  const [pendingRemoval, setPendingRemoval] = useState<IGradeItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [schemeConflict, setSchemeConflict] = useState(false);

  const [typeName, setTypeName] = useState('');
  const [creatingType, setCreatingType] = useState(false);
  const normalizedType = normalizeEvaluationName(typeName);

  const availableItems = gradeItems.filter(
    (item) =>
      item.isActive !== false &&
      !isRetiredGlobalGradeItem(item) &&
      !archivedDetails.some((detail) => detail.gradeItem.idGradeItem === item.idGradeItem),
  );

  const duplicateType = normalizedType
    ? availableItems.find((item) => normalizeEvaluationName(item.name) === normalizedType)
    : undefined;

  const reservedType =
    !!normalizedType &&
    !duplicateType &&
    (isRetiredGlobalGradeItem({ name: typeName }) ||
      archivedDetails.some(({ gradeItem }) => normalizeEvaluationName(gradeItem.name) === normalizedType));

  const selectedItems = new Map([...existingItems, ...availableItems].map((item) => [item.idGradeItem, item]));
  const getLabel = (name: string) => assistantGradeItemLabel(name) ?? name;

  const optionLabel = (item: IGradeItem) =>
    `${getLabel(item.name)} (${item.scopeCourseId != null ? 'personalizado' : 'global'})`;

  const addType = async () => {
    if (
      !onCreateType ||
      !normalizedType ||
      duplicateType ||
      reservedType ||
      creatingType ||
      tourRunning ||
      loading ||
      loadingGradeItems ||
      gradeItemsError
    )
      return;
    setCreatingType(true);
    setError(null);

    try {
      const item = await onCreateType(typeName);

      handleGradeItemChange(item, true);
      setTypeName('');
    } catch (cause) {
      setError(getApiErrorMessage(cause));
    } finally {
      setCreatingType(false);
    }
  };

  const removedDetail = form.details.find((detail) => detail.gradeItem.idGradeItem === pendingRemoval?.idGradeItem);

  const hasData = !!removedDetail?.hasAcademicData;

  const changeGradeItem = (item: IGradeItem, checked: boolean) => {
    if (!checked) setPendingRemoval(item);
    else handleGradeItemChange(item, true);
  };

  const formId = 'assistant-grade-scheme-form';
  const isEditing = !!initialValue;

  const changesRecordedWeights = initialValue?.details.some(
    (original) =>
      original.hasAcademicData &&
      (form.assistantPercentage !== initialValue.assistantPercentage ||
        form.details.some(
          (detail) =>
            detail.gradeItem.idGradeItem === original.gradeItem.idGradeItem &&
            (detail.percentage !== original.percentage || detail.permissionWeight !== original.permissionWeight),
        )),
  );

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!isValid || tourRunning || creatingType) return;

    setError(null);

    setSchemeConflict(false);

    try {
      await onSubmit(form);
    } catch (cause: unknown) {
      setSchemeConflict(isAxiosError(cause) && cause.response?.status === 409);
      setError(getApiErrorMessage(cause));
    }
  };

  return (
    <Dialog
      open={open}
      onClose={loading || creatingType || tourRunning ? undefined : onClose}
      disableEnforceFocus={tourRunning}
      disableEscapeKeyDown={tourRunning}
      fullWidth
      maxWidth='md'
      PaperProps={{
        sx: {
          borderRadius: 3,
          overflow: 'hidden',
        },
      }}
    >
      <DialogTitle sx={{ px: 6, pt: 5, pb: 2 }}>
        <Stack spacing={0.5}>
          <Typography data-tour='assistant-configuration-heading' variant='h5' fontWeight={600}>
            {isEditing ? 'Editar evaluación del auxiliar' : 'Configurar evaluación del auxiliar'}
          </Typography>

          <Typography variant='body2' color='text.secondary'>
            Define el porcentaje correspondiente al auxiliar y distribuye los elementos que formarán parte de su
            evaluación.
          </Typography>
        </Stack>
      </DialogTitle>

      {open && guideConfiguration && !loading && !loadingGradeItems && !gradeItemsError && !pendingRemoval && (
        <Box sx={{ px: 6 }}>
          <TourLauncher id='assistant-course-configuration' onRunningChange={setTourRunning} />
        </Box>
      )}

      <DialogContent
        sx={{
          px: 6,
          pt: '16px !important',
          pb: 4,
        }}
      >
        {error && (
          <Alert
            severity='error'
            sx={{ mb: 3 }}
            action={
              schemeConflict &&
              onReloadScheme && (
                <Button
                  onClick={() => {
                    setError(null);
                    setSchemeConflict(false);
                    void onReloadScheme();
                  }}
                >
                  Recargar configuración
                </Button>
              )
            }
          >
            {error}
          </Alert>
        )}
        <Stack spacing={1} sx={{ mb: 3 }} data-tour='assistant-course-academic-tools'>
          <Typography variant='subtitle1' color='text.primary'>
            Herramientas de la materia
          </Typography>
          <FormControlLabel
            label='Habilitar control de asistencia'
            control={
              <Switch
                checked={form.attendanceEnabled !== false}
                disabled={loading || tourRunning}
                onChange={(_, enabled) => updateField('attendanceEnabled', enabled)}
              />
            }
          />
          <FormControlLabel
            label='Habilitar registro de prácticas'
            control={
              <Switch
                checked={form.practicesEnabled !== false}
                disabled={loading || tourRunning}
                onChange={(_, enabled) => updateField('practicesEnabled', enabled)}
              />
            }
          />
          <Typography variant='body2' color='text.secondary'>
            Al deshabilitar una herramienta se detiene el registro y se conserva el historial. La ponderación y la
            inclusión en informes se configuran por separado.
          </Typography>
        </Stack>
        {gradeItemsError && (
          <Alert severity='error' action={<Button onClick={onRetryGradeItems}>Reintentar</Button>} sx={{ mb: 3 }}>
            {gradeItemsError}
          </Alert>
        )}
        {changesRecordedWeights && (
          <Alert severity='warning' sx={{ mb: 3 }}>
            Guardar estas ponderaciones recalculará el resultado vigente con las notas registradas.
          </Alert>
        )}
        {!!form.deactivateDetailIds?.length && (
          <Alert severity='warning' sx={{ mb: 3 }}>
            Los criterios retirados se archivarán sin borrar datos. Redistribuye manualmente sus porcentajes hasta sumar
            100%. La configuración activa recalcula la nota vigente de todos los estudiantes.
          </Alert>
        )}
        <Form onSubmit={handleSubmit} id={formId}>
          <Grid container spacing={4}>
            <Grid item xs={12}>
              <Box
                data-tour='assistant-configuration-weights'
                sx={{
                  p: 4,
                  border: 1,
                  borderColor: 'divider',
                  borderRadius: 2,
                  bgcolor: 'action.hover',
                }}
              >
                <Grid container spacing={3} alignItems='center'>
                  <Grid item xs={12} sm={8}>
                    <Typography fontWeight={600}>Porcentaje del auxiliar</Typography>

                    <Typography variant='body2' color='text.secondary' sx={{ mt: 0.5 }}>
                      Indica cuánto representa la evaluación del auxiliar dentro de la calificación total de la materia.
                    </Typography>
                  </Grid>

                  <Grid item xs={12} sm={4}>
                    <TextField
                      fullWidth
                      required
                      size='small'
                      type='number'
                      label='Porcentaje'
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
                        endAdornment: <Typography color='text.secondary'>%</Typography>,
                      }}
                      helperText={
                        form.assistantPercentage < 0 || form.assistantPercentage > 100
                          ? 'Debe estar entre 0 y 100'
                          : null
                      }
                    />
                  </Grid>
                </Grid>
              </Box>
            </Grid>

            <Grid item xs={12}>
              <TextField
                fullWidth
                required
                data-tour='assistant-configuration-scheme'
                label='Nombre'
                placeholder='Ej. Evaluación del auxiliar'
                value={form.name ?? ''}
                onChange={(event) => updateField('name', event.target.value)}
              />
            </Grid>

            <Grid item xs={12}>
              <TextField
                fullWidth
                multiline
                minRows={2}
                maxRows={4}
                label='Descripción'
                placeholder='Descripción de la evaluación (opcional)'
                value={form.description ?? ''}
                onChange={(event) => updateField('description', event.target.value)}
              />
            </Grid>

            <Grid item xs={12}>
              {onCreateType && (
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 3 }}>
                  <TextField
                    fullWidth
                    label='Nuevo tipo de evaluación'
                    value={typeName}
                    onChange={(event) => setTypeName(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        void addType();
                      }
                    }}
                    inputProps={{ maxLength: 120 }}
                    disabled={loading || creatingType || tourRunning}
                    error={!!duplicateType || reservedType}
                    helperText={
                      duplicateType
                        ? `${duplicateType.name} ya existe. Puedes seleccionarlo del catálogo.`
                        : reservedType
                          ? 'Nombre de criterio no disponible para esta configuración.'
                          : undefined
                    }
                  />
                  <Button
                    type='button'
                    variant='outlined'
                    onClick={() => void addType()}
                    disabled={
                      !normalizedType ||
                      !!duplicateType ||
                      reservedType ||
                      loading ||
                      loadingGradeItems ||
                      !!gradeItemsError ||
                      creatingType ||
                      tourRunning
                    }
                  >
                    Crear tipo
                  </Button>
                </Stack>
              )}
              <Box data-tour='assistant-configuration-criteria' sx={{ mb: 3 }}>
                <Autocomplete
                  value={null}
                  options={availableItems}
                  loading={loadingGradeItems}
                  disabled={loading || creatingType || tourRunning || !!gradeItemsError}
                  getOptionLabel={optionLabel}
                  getOptionDisabled={(item) =>
                    form.details.some((detail) => detail.gradeItem.idGradeItem === item.idGradeItem)
                  }
                  isOptionEqualToValue={(option, value) => option.idGradeItem === value.idGradeItem}
                  filterOptions={(options, { inputValue }) => {
                    const query = normalizeEvaluationName(inputValue);

                    return options.filter(
                      (item) =>
                        normalizeEvaluationName(optionLabel(item)).includes(query) ||
                        normalizeEvaluationName(item.name).includes(query),
                    );
                  }}
                  onChange={(_, item) => {
                    if (item) changeGradeItem(item, true);
                  }}
                  renderOption={(props, item) => {
                    const { key, ...optionProps } = props as typeof props & { key?: string };

                    return (
                      <li key={item.idGradeItem ?? key} {...optionProps}>
                        {optionLabel(item)}
                      </li>
                    );
                  }}
                  renderInput={(params) => (
                    <TextField {...params} label='Buscar tipo de evaluación' error={!!gradeItemsError} />
                  )}
                  noOptionsText='No hay tipos disponibles para esta búsqueda'
                  loadingText='Cargando tipos de evaluación…'
                />
              </Box>
              <GradeSchemeItemsEditor
                gradeItems={form.details.flatMap(({ gradeItem }) => {
                  const item = selectedItems.get(gradeItem.idGradeItem);

                  return item ? [item] : [];
                })}
                getGradeItemLabel={(name, item) => {
                  if (item.scopeCourseId != null) return optionLabel(item);
                  if (item.isActive === false || isRetiredGlobalGradeItem(item)) return `${name} (retirado)`;

                  return getLabel(name);
                }}
                details={form.details}
                loading={loadingGradeItems}
                totalPercentage={totalPercentage}
                onGradeItemChange={changeGradeItem}
                onPercentageChange={handlePercentageChange}
                onPermissionWeightChange={handlePermissionWeightChange}
              />
            </Grid>
          </Grid>
        </Form>
      </DialogContent>

      <DialogActions
        sx={{
          px: 6,
          py: 4,
          borderTop: 1,
          borderColor: 'divider',
          gap: 2,
        }}
      >
        <Button variant='outlined' color='inherit' onClick={onClose} disabled={loading}>
          Cancelar
        </Button>

        <Button
          data-tour='assistant-configuration-save'
          variant='contained'
          color='primary'
          type='submit'
          form={formId}
          disabled={loading || creatingType || tourRunning || !isValid}
        >
          {isEditing ? 'Guardar cambios' : 'Guardar configuración'}
        </Button>
      </DialogActions>

      <Dialog open={!!pendingRemoval} onClose={() => setPendingRemoval(null)} maxWidth='sm' fullWidth>
        <DialogTitle>{hasData ? 'Desactivar y redistribuir' : 'Eliminar criterio'}</DialogTitle>
        <DialogContent>
          <Typography>
            {pendingRemoval && (assistantGradeItemLabel(pendingRemoval.name) ?? pendingRemoval.name)}:{' '}
            {removedDetail?.percentage ?? 0}%.
            {hasData
              ? ' Este criterio tiene datos registrados y no puede eliminarse. Se conservarán actividades, notas y asistencia como historial. Dejará de aportar al cálculo vigente.'
              : ' Se retirará este criterio de la configuración. Los criterios sin datos pueden eliminarse.'}{' '}
            Para guardar, redistribuye manualmente su porcentaje entre los criterios restantes hasta sumar 100%.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPendingRemoval(null)}>Cancelar</Button>
          <Button
            onClick={() => {
              if (pendingRemoval) handleGradeItemChange(pendingRemoval, false);
              setPendingRemoval(null);
            }}
          >
            {hasData ? 'Desactivar y redistribuir' : 'Eliminar y redistribuir'}
          </Button>
        </DialogActions>
      </Dialog>
      <LoadingOverlay open={loading} />
    </Dialog>
  );
}
