'use client';

import { useState } from 'react';

import { Button, Dialog, DialogActions, DialogContent, DialogTitle } from '@mui/material';

import { TourLauncher } from '@/components/tours/TourLauncher';

import Form from '@components/Form';

import type { IRoleCreate } from '@/interfaces/roles/role.interface';
import type { IPermission } from '@/interfaces/permissions/permission.interface';

import { useRoleForm } from '@/hooks/roles/useRoleForms';

import { RoleFields } from './RoleFields';

import { LoadingOverlay } from '@/components/feedback/LoadingOverlay';

interface RoleEditDialogProps {
  open: boolean;
  guide?: boolean;
  guidePermissions?: boolean;
  initialValue?: IRoleCreate;
  permissions: IPermission[];
  loadingPermissions: boolean;
  loading: boolean;
  onClose: () => void;
  onSubmit: (role: IRoleCreate) => Promise<void>;
}

export function RoleEditDialog({
  open,
  guide = false,
  guidePermissions = false,
  initialValue,
  permissions,
  loadingPermissions,
  loading,
  onClose,
  onSubmit,
}: RoleEditDialogProps) {
  const [tourRunning, setTourRunning] = useState(false);

  const { role, updateField, isValid } = useRoleForm({
    initialValue,
  });

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!role) return;

    await onSubmit(role);
  };

  return (
    <Dialog
      open={open}
      onClose={tourRunning ? undefined : onClose}
      disableEnforceFocus={tourRunning}
      disableEscapeKeyDown={tourRunning}
      fullWidth
      maxWidth='sm'
    >
      <DialogTitle
        data-tour={guide ? 'admin-roles-heading' : undefined}
        sx={{
          textAlign: 'center',
          textTransform: 'uppercase',
          fontWeight: 600,
        }}
      >
        {initialValue ? 'Editar rol' : 'Registrar rol'}
      </DialogTitle>

      <DialogContent>
        {open && guide && !loading && !loadingPermissions && (
          <TourLauncher id='admin-roles-permissions' onRunningChange={setTourRunning} />
        )}
        <Form onSubmit={handleSubmit} id='role-form'>
          <RoleFields
            guidePermissions={guide && guidePermissions}
            form={role}
            permissions={permissions}
            loadingPermissions={loadingPermissions}
            updateField={updateField}
          />
        </Form>
      </DialogContent>

      <DialogActions>
        <Button variant='contained' color='error' onClick={onClose}>
          Cerrar
        </Button>

        <Button
          variant='contained'
          color='primary'
          data-tour={guide ? 'admin-roles-save' : undefined}
          type='submit'
          form='role-form'
          disabled={loading || loadingPermissions || !isValid}
        >
          {initialValue ? 'Editar' : 'Guardar'}
        </Button>

        <LoadingOverlay open={loading} />
      </DialogActions>
    </Dialog>
  );
}
