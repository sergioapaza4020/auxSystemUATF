import { AuditService } from '../audit/audit.service';
import {
  administrativeCatalogState,
  recordAdministrativeChange,
} from '../audit/administrative-audit';
import { revokePrivilegeSessions } from '@common/utils/revoke-privilege-sessions';
import { RecordStatus } from 'src/dtos/common/status-query.dto';
import { statusFilter } from '@common/utils/status-filter';
import { PermissionUpdateDto } from 'src/dtos/permissions/permissions-update.dto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { PermissionCreateDto } from 'src/dtos/permissions/permissions.dto';
import { Permission } from 'src/entities/permissions/permissions.entity';
import { EntityManager, Repository } from 'typeorm';

@Injectable()
export class PermissionsService {
  constructor(
    @InjectRepository(Permission)
    private readonly permissionRepository: Repository<Permission>,
    private readonly audit: AuditService = new AuditService(),
  ) {}

  async create(permissionCreateDto: PermissionCreateDto, authorId: number): Promise<Permission> {
    return this.permissionRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Permission);
      permissionCreateDto.name = permissionCreateDto.name.toLowerCase().trim().replace(/\s+/g, '.');
      const permission = await repository.findOne({
        where: { name: permissionCreateDto.name },
      });
      if (permission) throw new BadRequestException('Ya existe un permiso con estos datos.');

      const permissionCreated = repository.create(permissionCreateDto);
      permissionCreated.createdBy = authorId;
      permissionCreated.name = permissionCreateDto.name.toLowerCase().trim().replace(/\s+/g, '.');
      const saved = await repository.save(permissionCreated);
      if (authorId !== undefined)
        await recordAdministrativeChange(this.audit, manager, authorId, {
          entityType: 'PERMISSION',
          entityId: saved.idPermission,
          action: 'CREATE',
          before: null,
          after: {
            ...administrativeCatalogState(saved),
          },
        });
      return saved;
    });
  }

  async getAll(status: RecordStatus = RecordStatus.ACTIVE): Promise<Permission[]> {
    return this.permissionRepository.find({ where: statusFilter(status) });
  }

  async getOneByName(name: string, manager?: EntityManager) {
    return (manager?.getRepository(Permission) ?? this.permissionRepository).findOne({
      where: { name, isActive: true },
    });
  }

  async getOneById(idPermission: number) {
    return this.permissionRepository.findOne({
      where: { idPermission, isActive: true },
    });
  }

  async delete(idPermission: number, actorId?: number) {
    return this.permissionRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Permission);
      if (actorId !== undefined)
        await repository.findOne({ where: { idPermission }, lock: { mode: 'pessimistic_write' } });
      const permission = await repository.findOne({
        where: { idPermission, isActive: true },
      });
      if (!permission) throw new BadRequestException('No encontramos el permiso solicitado.');
      const before = {
        ...administrativeCatalogState(permission),
      };
      permission.isActive = false;
      const saved = await repository.save(permission);
      const revokedCount = await revokePrivilegeSessions(manager, 'permission', idPermission);
      if (actorId !== undefined) {
        const result = await recordAdministrativeChange(this.audit, manager, actorId, {
          entityType: 'PERMISSION',
          entityId: saved.idPermission,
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
            entityId: saved.idPermission,
            action: 'UPDATE',
            before: { privilegeScope: 'PERMISSION', revokedCount: 0 },
            after: { privilegeScope: 'PERMISSION', revokedCount },
          });
        }
      }
      return saved;
    });
  }

  async reactivate(idPermission: number, actorId?: number) {
    return this.permissionRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Permission);
      if (actorId !== undefined)
        await repository.findOne({ where: { idPermission }, lock: { mode: 'pessimistic_write' } });
      const permission = await repository.findOne({
        where: { idPermission, isActive: false },
      });
      if (!permission) throw new BadRequestException('No encontramos el permiso solicitado.');
      const before = {
        ...administrativeCatalogState(permission),
      };
      permission.isActive = true;
      const saved = await repository.save(permission);
      if (actorId !== undefined)
        await recordAdministrativeChange(this.audit, manager, actorId, {
          entityType: 'PERMISSION',
          entityId: saved.idPermission,
          action: 'UPDATE',
          before,
          after: {
            ...administrativeCatalogState(saved),
          },
        });
      return saved;
    });
  }

  async update(idPermission: number, dto: PermissionUpdateDto, actorId?: number) {
    return this.permissionRepository.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Permission);
      if (actorId !== undefined)
        await repository.findOne({ where: { idPermission }, lock: { mode: 'pessimistic_write' } });
      const record = await repository.findOne({
        where: { idPermission, isActive: true },
      });
      if (!record) throw new BadRequestException('No encontramos el permiso solicitado.');
      const previousName = record.name;
      const previousDescription = record.description;
      const before = {
        ...administrativeCatalogState(record),
        nameChanged: false,
        descriptionChanged: false,
      };
      const name =
        dto.name === undefined ? undefined : dto.name.toLowerCase().trim().replace(/\s+/g, '.');
      if (name !== undefined) {
        const duplicate = await repository.findOne({ where: { name } });
        if (duplicate && duplicate.idPermission !== idPermission)
          throw new BadRequestException('Ya existe un permiso con estos datos.');
      }

      repository.merge(record, dto, name === undefined ? {} : { name });
      const saved = await repository.save(record);
      const revokedCount = await revokePrivilegeSessions(manager, 'permission', idPermission);
      if (actorId !== undefined) {
        const result = await recordAdministrativeChange(this.audit, manager, actorId, {
          entityType: 'PERMISSION',
          entityId: saved.idPermission,
          action: 'UPDATE',
          before,
          metadata: { processedCount: revokedCount },
          after: {
            ...administrativeCatalogState(saved),
            nameChanged: saved.name !== previousName,
            descriptionChanged: (saved.description ?? null) !== (previousDescription ?? null),
          },
        });
        if (result.status === 'NO_CHANGE' && revokedCount > 0) {
          await recordAdministrativeChange(this.audit, manager, actorId, {
            entityType: 'USER_SESSION',
            entityId: saved.idPermission,
            action: 'UPDATE',
            before: { privilegeScope: 'PERMISSION', revokedCount: 0 },
            after: { privilegeScope: 'PERMISSION', revokedCount },
          });
        }
      }
      return saved;
    });
  }
}
