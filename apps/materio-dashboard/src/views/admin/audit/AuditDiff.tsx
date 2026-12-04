import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';

import type { AuditState, AuditValue } from '@/interfaces/audit-log.interface';

export function auditValue(value: AuditValue | undefined): string {
  if (value === undefined) return 'Campo ausente';
  if (value === null) return 'Nulo';
  if (value === '') return 'Cadena vacía';
  if (typeof value === 'boolean') return value ? 'Sí (true)' : 'No (false)';
  if (Array.isArray(value)) return value.length ? value.map(auditValue).join(', ') : 'Lista vacía';
  if (typeof value === 'object')
    return (
      Object.entries(value)
        .map(([key, item]) => `${labels[key] ?? key} = ${auditValue(item)}`)
        .join(' · ') || 'Objeto vacío'
    );

  return String(value);
}

const labels: Record<string, string> = {
  score: 'Calificación',
  criteria: 'Criterios',
  itemId: 'Ítem',
  percentage: 'Porcentaje',
  permissionWeight: 'Peso de permiso',
  courseId: 'Materia',
  semesterId: 'Semestre',
  group: 'Grupo',
  roleIds: 'Roles',
  permissionIds: 'Permisos',
  status: 'Estado',
  isActive: 'Activo',
  careerId: 'Carrera',
  enrollmentId: 'Matrícula',
  activityId: 'Actividad',
  name: 'Nombre',
};

function flatten(state: AuditState): Record<string, AuditValue> {
  if (!state) return {};
  const { criteria, ...rest } = state;

  if (!Array.isArray(criteria)) return state;

  for (const item of criteria) {
    if (item && typeof item === 'object' && !Array.isArray(item)) rest[`Criterio #${item.itemId}`] = item;
  }

  return rest;
}

export function AuditDiff({ before, after, action }: { before: AuditState; after: AuditState; action: string }) {
  const left = flatten(before);
  const right = flatten(after);
  const keys = [...new Set([...Object.keys(left), ...Object.keys(right)])];

  if (!keys.length) return <p>No hay valores comparables para este evento.</p>;

  return (
    <TableContainer>
      <Table size='small' aria-label='Comparación de cambios' sx={{ tableLayout: 'fixed', overflowWrap: 'anywhere' }}>
        <TableHead>
          <TableRow>
            <TableCell>Campo</TableCell>
            <TableCell>Anterior</TableCell>
            <TableCell>Nuevo</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {keys.map((key) => (
            <TableRow key={key} selected={JSON.stringify(left[key]) !== JSON.stringify(right[key])}>
              <TableCell component='th' scope='row'>
                {labels[key] ?? key}
              </TableCell>
              <TableCell>
                {before === null && action === 'CREATE' ? 'Estado inexistente' : auditValue(left[key])}
              </TableCell>
              <TableCell>
                {after === null && action === 'DELETE' ? 'Estado inexistente' : auditValue(right[key])}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableContainer>
  );
}
