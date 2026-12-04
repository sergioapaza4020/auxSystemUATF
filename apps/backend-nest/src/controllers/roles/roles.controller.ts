import type { JwtPayload } from '@common/types/jwt-payload.type';
import { CurrentUser } from '@core/decorators/current-user/current-user.decorator';
import { Permissions } from '@core/decorators/permissions/permissions.decorator';
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { RolesAssignPermissionsDto } from 'src/dtos/roles/role-assign-permissions.dto';
import { RoleUpdateDto } from 'src/dtos/roles/role-update.dto';
import { RoleCreateDto } from 'src/dtos/roles/roles.dto';
import { RolesService } from 'src/services/roles/roles.service';

@ApiBearerAuth('access-token')
@Controller('roles')
@ApiTags('Roles')
export class RolesController {
  constructor(private readonly rolesService: RolesService) {}

  @Permissions('role.get-all')
  @Get()
  async getAll() {
    return this.rolesService.getAll();
  }

  @Permissions('role.create')
  @Post()
  async create(@Body() roleCreateDto: RoleCreateDto, @CurrentUser() actor: JwtPayload) {
    return this.rolesService.create(roleCreateDto, actor.idUser);
  }

  @Permissions('role.get-one-by-name')
  @Get('name/:name')
  async getOneByName(@Param('name') name: string) {
    return this.rolesService.getOneByName(name);
  }

  @Permissions('role.get-one-by-id')
  @Get('id/:idRole')
  async getOneById(@Param('idRole') idRole: number) {
    return this.rolesService.getOneById(idRole);
  }

  @Permissions('role.assign-permissions')
  @Patch('assign-permissions/:idRole')
  async assignPermissions(
    @Param('idRole', ParseIntPipe) idRole: number,
    @Body() roleAssignPermissionDto: RolesAssignPermissionsDto,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.rolesService.assignPermissions(
      idRole,
      roleAssignPermissionDto.permissionNames,
      actor.idUser,
    );
  }

  @Permissions('role.update')
  @Put(':idRole')
  async update(
    @Param('idRole', ParseIntPipe) idRole: number,
    @Body() roleUpdateDto: RoleUpdateDto,
    @CurrentUser() actor: JwtPayload,
  ) {
    return this.rolesService.update(idRole, roleUpdateDto, actor.idUser);
  }

  @Permissions('role.delete')
  @Delete(':idRole')
  async delete(@Param('idRole') idRole: number, @CurrentUser() actor: JwtPayload) {
    return this.rolesService.delete(idRole, actor.idUser);
  }

  @Permissions('role.reactivate')
  @Patch('reactivate/:idRole')
  async reactivate(@Param('idRole') idRole: number, @CurrentUser() actor: JwtPayload) {
    return this.rolesService.reactivate(idRole, actor.idUser);
  }
}
