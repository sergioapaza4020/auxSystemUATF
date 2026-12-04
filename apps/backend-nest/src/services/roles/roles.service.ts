import { AuditService } from '../audit/audit.service';
import {
  administrativeCatalogState,
  administrativeMembershipDelta,
  recordAdministrativeChange,
} from '../audit/administrative-audit';
import { revokePrivilegeSessions } from '@common/utils/revoke-privilege-sessions';
import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { RoleCreateDto } from 'src/dtos/roles/roles.dto';
import { Role } from 'src/entities/roles/roles.entity';
import { EntityManager, Repository } from 'typeorm';
import { PermissionsService } from '../permissions/permissions.service';
import { RoleUpdateDto } from 'src/dtos/roles/role-update.dto';
import { Permission } from 'src/entities/permissions/permissions.entity';

@Injectable()
export class RolesService {
  constructor(
    @InjectRepository(Role) private readonly roleRepository: Repository<Role>,
    private readonly permissionsService: PermissionsService,
    private readonly audit: AuditService = new AuditService(),
  ) {}

  async create(roleCreateDto: RoleCreateDto, actorId?: number): Promise<Role> {
    return this.roleRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Role);
      const normalizedName = roleCreateDto.name.toUpperCase().trim().replace(/\s+/g, ' ');

      const role = await repository.findOne({ where: { name: normalizedName, isActive: true } });
      if (role) throw new BadRequestException('Ya existe un rol con estos datos.');

      const permissions: Permission[] = [];

      for (const permissionName of new Set(roleCreateDto.permissionNames)) {
        const permission = await this.permissionsService.getOneByName(
          permissionName,
          actorId === undefined ? undefined : manager,
        );

        if (!permission) {
          throw new BadRequestException(`No encontramos el permiso «${permissionName}».`);
        }

        permissions.push(permission);
      }

      const roleCreated = repository.create({
        name: normalizedName,
        description: roleCreateDto.description?.trim() || null,
        permissions,
      });
      roleCreated.createdBy = 0;

      const saved = await repository.save(roleCreated);
      if (actorId !== undefined)
        await recordAdministrativeChange(this.audit, manager, actorId, {
          entityType: 'ROLE',
          entityId: saved.idRole,
          action: 'CREATE',
          before: null,
          after: {
            ...administrativeCatalogState(saved),
            permissionIds: saved.permissions?.map((permission) => permission.idPermission) ?? [],
          },
        });
      return saved;
    });
  }

  async getAll(): Promise<Role[]> {
    return this.roleRepository.find({
      relations: {
        permissions: true,
      },
    });
  }

  async getOneByName(name: string, manager?: EntityManager) {
    return (manager?.getRepository(Role) ?? this.roleRepository).findOne({
      where: { name, isActive: true },
    });
  }

  async getOneById(idRole: number) {
    return this.roleRepository.findOne({
      where: { idRole, isActive: true },
    });
  }

  async assignPermissions(idRole: number, permissionNames: string[], actorId?: number) {
    return this.roleRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Role);
      if (actorId !== undefined)
        await repository.findOne({ where: { idRole }, lock: { mode: 'pessimistic_write' } });
      const role = await repository.findOne({
        where: { idRole, isActive: true },
        relations: ['permissions'],
      });
      if (!role) throw new BadRequestException('No encontramos el rol solicitado.');
      const before = {
        permissionIds: role.permissions?.map((permission) => permission.idPermission) ?? [],
      };
      for (const pn of permissionNames) {
        const permission = await this.permissionsService.getOneByName(
          pn,
          actorId === undefined ? undefined : manager,
        );
        if (!permission) throw new BadRequestException(`No encontramos el permiso «${pn}».`);

        const alreadyAssigned = role.permissions?.some((p) => p.name === pn);
        if (alreadyAssigned) throw new BadRequestException(`El rol ya tiene el permiso «${pn}».`);

        role.permissions?.push(permission);
      }

      role.updatedAt = new Date();
      const saved = await repository.save(role);
      const after = {
        permissionIds: saved.permissions?.map((permission) => permission.idPermission) ?? [],
      };
      if (actorId !== undefined)
        await recordAdministrativeChange(this.audit, manager, actorId, {
          entityType: 'ROLE_PERMISSION',
          entityId: saved.idRole,
          action: 'UPDATE',
          before,
          after,
          metadata: administrativeMembershipDelta(before.permissionIds, after.permissionIds),
        });
      return saved;
    });
  }

  async update(idRole: number, roleUpdateDto: RoleUpdateDto, actorId?: number): Promise<Role> {
    return this.roleRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Role);
      if (actorId !== undefined)
        await repository.findOne({ where: { idRole }, lock: { mode: 'pessimistic_write' } });
      const role = await repository.findOne({
        where: {
          idRole,
          isActive: true,
        },
        relations: {
          permissions: true,
        },
      });

      if (!role) {
        throw new BadRequestException('No encontramos el rol solicitado.');
      }
      const previousName = role.name;
      const previousDescription = role.description;
      const before = {
        ...administrativeCatalogState(role),
        nameChanged: false,
        descriptionChanged: false,
        permissionIds: role.permissions?.map((permission) => permission.idPermission) ?? [],
      };

      const normalizedName = roleUpdateDto.name.toUpperCase().trim().replace(/\s+/g, ' ');

      const existingRole = await repository.findOne({
        where: {
          name: normalizedName,
          isActive: true,
        },
      });

      if (existingRole && existingRole.idRole !== idRole) {
        throw new BadRequestException('Ya existe un rol con estos datos.');
      }

      const permissions: Permission[] = [];

      for (const permissionName of roleUpdateDto.permissionNames) {
        const permission = await this.permissionsService.getOneByName(
          permissionName,
          actorId === undefined ? undefined : manager,
        );

        if (!permission) {
          throw new BadRequestException(`No encontramos el permiso «${permissionName}».`);
        }

        permissions.push(permission);
      }

      role.name = normalizedName;
      role.description = roleUpdateDto.description?.trim() || null;
      role.permissions = permissions;
      role.updatedAt = new Date();

      const saved = await repository.save(role);
      const revokedCount = await revokePrivilegeSessions(manager, 'role', idRole);
      const after = {
        ...administrativeCatalogState(saved),
        nameChanged: saved.name !== previousName,
        descriptionChanged: (saved.description ?? null) !== (previousDescription ?? null),
        permissionIds: saved.permissions?.map((permission) => permission.idPermission) ?? [],
      };
      if (actorId !== undefined) {
        const result = await recordAdministrativeChange(this.audit, manager, actorId, {
          entityType: 'ROLE',
          entityId: saved.idRole,
          action: 'UPDATE',
          before,
          after,
          metadata: {
            ...administrativeMembershipDelta(before.permissionIds, after.permissionIds),
            processedCount: revokedCount,
          },
        });
        if (result.status === 'NO_CHANGE' && revokedCount > 0) {
          await recordAdministrativeChange(this.audit, manager, actorId, {
            entityType: 'USER_SESSION',
            entityId: saved.idRole,
            action: 'UPDATE',
            before: { privilegeScope: 'ROLE', revokedCount: 0 },
            after: { privilegeScope: 'ROLE', revokedCount },
          });
        }
      }
      return saved;
    });
  }

  async delete(idRole: number, actorId?: number) {
    return this.roleRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Role);
      if (actorId !== undefined)
        await repository.findOne({ where: { idRole }, lock: { mode: 'pessimistic_write' } });
      const role = await repository.findOne({
        where: { idRole, isActive: true },
      });
      if (!role) throw new BadRequestException('No encontramos el rol solicitado.');
      const before = {
        ...administrativeCatalogState(role),
      };
      role.isActive = false;
      const saved = await repository.save(role);
      const revokedCount = await revokePrivilegeSessions(manager, 'role', idRole);
      if (actorId !== undefined) {
        const result = await recordAdministrativeChange(this.audit, manager, actorId, {
          entityType: 'ROLE',
          entityId: saved.idRole,
          action: 'UPDATE',
          before,
          metadata: { processedCount: revokedCount },
          after: {
            ...administrativeCatalogState(saved),
          },
        });
        if (result.status === 'NO_CHANGE' && revokedCount > 0) {
          await recordAdministrativeChange(this.audit, manager, actorId, {
            entityType: 'USER_SESSION',
            entityId: saved.idRole,
            action: 'UPDATE',
            before: { privilegeScope: 'ROLE', revokedCount: 0 },
            after: { privilegeScope: 'ROLE', revokedCount },
          });
        }
      }
      return saved;
    });
  }

  async reactivate(idRole: number, actorId?: number) {
    return this.roleRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Role);
      if (actorId !== undefined)
        await repository.findOne({ where: { idRole }, lock: { mode: 'pessimistic_write' } });
      const role = await repository.findOne({
        where: { idRole, isActive: false },
      });
      if (!role) throw new BadRequestException('No encontramos el rol solicitado.');
      const before = {
        ...administrativeCatalogState(role),
      };
      role.isActive = true;
      const saved = await repository.save(role);
      if (actorId !== undefined)
        await recordAdministrativeChange(this.audit, manager, actorId, {
          entityType: 'ROLE',
          entityId: saved.idRole,
          action: 'UPDATE',
          before,
          after: {
            ...administrativeCatalogState(saved),
          },
        });
      return saved;
    });
  }
}
