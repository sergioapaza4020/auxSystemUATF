import { describe, expect, it } from 'vitest';

import { getTourSteps, tours } from './tour-registry';
import type { TourId } from './tour-registry';

const target = {} as HTMLElement;

function steps(id: TourId, markers: string[]) {
  return getTourSteps(id, (marker) => (markers.includes(marker) ? target : undefined)).map(
    ({ popover }) => popover?.title,
  );
}

describe('administrative tours', () => {
  it('registers two independent guides on the administrative screens', () => {
    expect(Object.keys(tours)).toHaveLength(9);
    const roles = tours['admin-roles-permissions'].route;
    const imports = tours['admin-bulk-import'].route;

    expect(roles.test('/dashboard/super-admin/roles')).toBe(true);
    expect(roles.test('/dashboard/super-admin/permissions')).toBe(true);
    expect(roles.test('/dashboard/super-admin/users')).toBe(false);

    for (const path of [
      '/dashboard/super-admin/users/import',
      '/dashboard/admin/careers/3/students/import',
      '/dashboard/enrollments/12/students/import',
    ]) {
      expect(imports.test(path)).toBe(true);
    }

    expect(imports.test('/dashboard/enrollments/12/attendance')).toBe(false);
  });

  it('omits editing in a read-only list and describes the mounted permission selector in a dialog', () => {
    const list = steps('admin-roles-permissions', ['admin-roles-heading', 'admin-roles-table', 'admin-roles-search']);

    expect(list).toHaveLength(4);
    expect(list).not.toContain('Aplicar cambios');
    expect(
      steps('admin-roles-permissions', ['admin-roles-heading', 'admin-roles-permissions', 'admin-roles-save']),
    ).toContain('Permisos disponibles');
  });

  it('explains an import without a file, an invalid preview, a valid preview and a real result separately', () => {
    const start = ['admin-import-heading', 'admin-import-stages'];
    const preparing = steps('admin-bulk-import', [...start, 'admin-import-file', 'admin-import-validate']);
    const rejected = steps('admin-bulk-import', [...start, 'admin-import-issues']);
    const ready = steps('admin-bulk-import', [...start, 'admin-import-review', 'admin-import-confirm']);
    const done = steps('admin-bulk-import', [...start, 'admin-import-result']);

    expect(preparing).not.toContain('Confirmar importación');
    expect(rejected).toContain('Corregir observaciones');
    expect(rejected).not.toContain('Confirmar importación');
    expect(ready).toContain('Confirmar importación');
    expect(done).toContain('Resultado de la importación');
    expect(steps('admin-bulk-import', ['admin-import-file'])).toEqual([]);
  });
});
