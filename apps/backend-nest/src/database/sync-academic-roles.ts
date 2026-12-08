import { In } from 'typeorm';
import AppDataSource from './datasource';
import { permissionsData } from './data/permissions.data';
import { rolesData } from './data/roles.data';
import { RoleSeeder } from './seeders/roles.seeder';
import { Role } from 'src/entities/roles/roles.entity';
import { Permission } from 'src/entities/permissions/permissions.entity';

async function synchronizeAcademicRoles() {
  await AppDataSource.initialize();
  try {
    await AppDataSource.transaction('SERIALIZABLE', async (manager) => {
      const permissions = manager.getRepository(Permission);
      const roles = manager.getRepository(Role);
      const rolesToSync = ['ADMIN', 'TEACHER', 'DIRECTOR', 'DEAN'];
      const existing = await roles.findBy({ name: In(rolesToSync) });
      if (existing.length !== rolesToSync.length)
        throw new Error(
          'Faltan roles institucionales. Revisa la configuración antes de sincronizar.',
        );
      for (const definition of permissionsData.filter(
        (item) =>
          item.name?.startsWith('academic-scope.') ||
          item.name === 'faculty.update' ||
          item.name === 'user.reset-password',
      )) {
        await permissions.createQueryBuilder().insert().values(definition).orIgnore().execute();
      }
      const seeder = new RoleSeeder(roles, permissions);
      for (const definition of rolesData.filter(({ name }) => rolesToSync.includes(name))) {
        await seeder.create(definition);
      }
    });
    console.log('Roles académicos sincronizados.');
  } finally {
    await AppDataSource.destroy();
  }
}

void synchronizeAcademicRoles().catch(() => {
  console.error('No se sincronizaron los roles académicos. Revisa el catálogo y la conexión.');
  process.exitCode = 1;
});
