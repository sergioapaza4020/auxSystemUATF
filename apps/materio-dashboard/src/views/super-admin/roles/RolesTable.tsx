'use client';

import * as React from 'react';

import { Box, Button, Table, TableBody, TextField, MenuItem, InputAdornment, Alert, Typography } from '@mui/material';

import AddIcon from '@mui/icons-material/Add';

import {
  DataTableContainer,
  DataTableSurface,
  EnhancedTableHead,
  PaginationTable,
  TableMessageRow,
  TableToolbar,
} from '@/components/table';

import type { IRole, IRoleCreate } from '@/interfaces/roles/role.interface';

import { roleHeadCellsData } from './data/head-cells.data';

import { LoadingTable } from '@/components/skeletons/table/LoadingTable';

import { TourLauncher } from '@/components/tours/TourLauncher';
import { useAuth } from '@/hooks/useAuth';
import { hasPermission } from '@/utils/hasPermission';
import { useDialog } from '@/hooks/useDialog';
import { useDataTable } from '@/hooks/table';

import { useRoles, useRoleMutations } from '@/hooks/roles';
import { usePermissions } from '@/hooks/permissions';

import { RoleRow } from './components/RoleRow';
import { RoleEditDialog } from './components/RoleEditDialog';

export const RolesTable = () => {
  const dialog = useDialog();
  const { user } = useAuth();
  const canCreate = hasPermission(user, 'role.create');
  const canUpdate = hasPermission(user, 'role.update');

  const { roles, loading, error, load: loadRoles } = useRoles();

  const { permissions, loading: loadingPermissions } = usePermissions();

  const {
    loading: loadingMutation,
    create,
    update,
    remove,
    restore,
  } = useRoleMutations({
    reload: loadRoles,
  });

  const [openDialog, setOpenDialog] = React.useState(false);
  const [editingRole, setEditingRole] = React.useState<IRole | null>(null);
  const [search, setSearch] = React.useState('');
  const [status, setStatus] = React.useState('all');

  const filtered = roles.filter(
    (role) =>
      `${role.name} ${role.description ?? ''} ${role.permissions?.map((permission) => permission.name).join(' ') ?? ''}`
        .toLocaleLowerCase()
        .includes(search.trim().toLocaleLowerCase()) &&
      (status === 'all' || role.isActive === (status === 'active')),
  );

  const {
    order,
    orderBy,
    page,
    rowsPerPage,
    visibleRows,
    handleRequestSort,
    handleChangePage,
    handleChangeRowsPerPage,
  } = useDataTable<IRole, typeof roleHeadCellsData>(filtered, 'name');

  if (loading) {
    return <LoadingTable />;
  }

  if (error && !roles.length) {
    return (
      <Alert severity='error' action={<Button onClick={() => void loadRoles().catch(() => {})}>Reintentar</Button>}>
        No se pudieron cargar los roles.
      </Alert>
    );
  }

  const handleOpenCreate = () => {
    setEditingRole(null);
    setOpenDialog(true);
  };

  const handleOpenEdit = (role: IRole) => {
    setEditingRole(role);
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    if (loadingMutation) {
      return;
    }

    setOpenDialog(false);
    setEditingRole(null);
  };

  const handleSubmit = async (data: IRoleCreate) => {
    try {
      let successMessage: string;

      if (editingRole) {
        await update(editingRole.idRole, data);

        successMessage = 'Rol actualizado con éxito';
      } else {
        await create(data);

        successMessage = 'Rol creado con éxito';
      }

      setOpenDialog(false);
      setEditingRole(null);

      await dialog.success(successMessage);
    } catch (error) {
      await dialog.error(editingRole ? 'No se pudo actualizar el rol' : 'No se pudo crear el rol');

      throw error;
    }
  };

  const handleDelete = async (role: IRole) => {
    const confirmed = await dialog.confirm({
      title: `Desactivando "${role.name}"`,
      text: '¿Estás seguro?',
    });

    if (!confirmed) {
      return;
    }

    try {
      await remove(role.idRole);

      await dialog.success('Rol desactivado con éxito');
    } catch (error) {
      await dialog.error('No se pudo desactivar el rol');

      throw error;
    }
  };

  const handleRestore = async (role: IRole) => {
    const confirmed = await dialog.confirm({
      title: `Restaurando "${role.name}"`,
      text: '¿Estás seguro?',
    });

    if (!confirmed) {
      return;
    }

    try {
      await restore(role.idRole);

      await dialog.success('Rol restaurado con éxito');
    } catch (error) {
      await dialog.error('No se pudo restaurar el rol');

      throw error;
    }
  };

  return (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        gap: 5,
      }}
    >
      <Typography variant='h4' component='h1' data-tour={openDialog ? undefined : 'admin-roles-heading'}>
        Roles y permisos
      </Typography>
      {!error && !openDialog && !loadingMutation && <TourLauncher id='admin-roles-permissions' />}
      <Button
        data-tour={canCreate ? 'admin-roles-manage' : undefined}
        variant='contained'
        sx={{ alignSelf: 'flex-end' }}
        startIcon={<AddIcon />}
        onClick={handleOpenCreate}
      >
        Registrar rol
      </Button>

      <DataTableSurface data-tour='admin-roles-table' sx={{ width: '100%', mb: 2 }}>
        <TableToolbar
          onRefresh={() => {
            void loadRoles().catch(() => dialog.error('No se pudieron actualizar los roles.'));
          }}
          refreshDisabled={loading || loadingMutation}
        >
          <TextField
            size='small'
            data-tour='admin-roles-search'
            label='Buscar rol'
            placeholder='Buscar rol...'
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              handleChangePage(null, 0);
            }}
            InputProps={{
              startAdornment: (
                <InputAdornment position='start'>
                  <i className='ri-search-line' />
                </InputAdornment>
              ),
            }}
          />
          <TextField
            select
            size='small'
            label='Estado'
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              handleChangePage(null, 0);
            }}
          >
            <MenuItem value='all'>Todos</MenuItem>
            <MenuItem value='active'>Activos</MenuItem>
            <MenuItem value='inactive'>Inactivos</MenuItem>
          </TextField>
        </TableToolbar>
        <DataTableContainer>
          <Table sx={{ minWidth: 750 }} aria-label='roles-table'>
            <EnhancedTableHead<IRole, typeof roleHeadCellsData>
              headCells={roleHeadCellsData}
              order={order}
              orderBy={orderBy}
              onRequestSort={handleRequestSort}
            />

            <TableBody>
              {!visibleRows.length && <TableMessageRow colSpan={5}>Sin registros</TableMessageRow>}
              {visibleRows.map((role) => (
                <RoleRow
                  key={role.idRole}
                  role={role}
                  guideEdit={canUpdate && role.isActive}
                  loadingEdit={loadingMutation}
                  disableEdit={!role.isActive}
                  onEdit={handleOpenEdit}
                  onDelete={handleDelete}
                  onRestore={handleRestore}
                />
              ))}
            </TableBody>
          </Table>
        </DataTableContainer>

        <PaginationTable
          count={filtered.length}
          page={page}
          rowsPerPage={rowsPerPage}
          onPageChange={handleChangePage}
          onRowsPerPageChange={handleChangeRowsPerPage}
        />
      </DataTableSurface>

      <RoleEditDialog
        open={openDialog}
        initialValue={
          editingRole
            ? {
                name: editingRole.name,
                description: editingRole.description ?? '',
                permissionNames: editingRole.permissions?.map((permission) => permission.name) ?? [],
              }
            : undefined
        }
        guide={editingRole ? canUpdate : canCreate}
        guidePermissions={hasPermission(user, 'permission.get-all')}
        permissions={permissions}
        loadingPermissions={loadingPermissions}
        loading={loadingMutation}
        onClose={handleCloseDialog}
        onSubmit={handleSubmit}
      />
    </Box>
  );
};
