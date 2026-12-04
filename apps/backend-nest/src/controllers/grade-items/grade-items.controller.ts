import { Query } from '@nestjs/common';
import { StatusQueryDto } from 'src/dtos/common/status-query.dto';
import { GradeItemUpdateDto } from 'src/dtos/grade-items/grade-items-update.dto';
import { CurrentUser } from '@core/decorators/current-user/current-user.decorator';
import { Permissions } from '@core/decorators/permissions/permissions.decorator';
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { GradeItemCreateDto } from 'src/dtos/grade-items/grade-items.dto';
import { User } from 'src/entities/users/users.entity';
import { GradeItemsService } from 'src/services/grade-items/grade-items.service';

@ApiBearerAuth('access-token')
@Controller('grade-items')
@ApiTags('Grade-items')
export class GradeItemsController {
  constructor(private readonly GradeItemsService: GradeItemsService) {}

  @Permissions('grade-item.get-all')
  @Get()
  async getAll(@Query() query: StatusQueryDto) {
    return await this.GradeItemsService.getAll(query.status);
  }

  @Permissions('grade-item.create')
  @Post()
  async create(@Body() permissionCreateDto: GradeItemCreateDto, @CurrentUser() user: User) {
    return await this.GradeItemsService.create(permissionCreateDto, user.idUser);
  }

  @Permissions('grade-item.get-one-by-name')
  @Get('name/:name')
  async getOneByName(@Param('name') name: string) {
    return await this.GradeItemsService.getOneByName(name);
  }

  @Permissions('grade-item.get-one-by-id')
  @Get('id/:idGradeSchemeItem')
  async getOneById(@Param('idGradeSchemeItem', ParseIntPipe) idGradeSchemeItem: number) {
    return await this.GradeItemsService.getOneById(idGradeSchemeItem);
  }

  @Permissions('grade-item.delete')
  @Delete(':idGradeSchemeItem')
  async delete(
    @Param('idGradeSchemeItem', ParseIntPipe) idGradeSchemeItem: number,
    @CurrentUser() user: User,
  ) {
    return await this.GradeItemsService.delete(idGradeSchemeItem, user.idUser);
  }

  @Permissions('grade-item.reactivate')
  @Patch('reactivate/:idGradeSchemeItem')
  async reactivate(
    @Param('idGradeSchemeItem', ParseIntPipe) idGradeSchemeItem: number,
    @CurrentUser() user: User,
  ) {
    return await this.GradeItemsService.reactivate(idGradeSchemeItem, user.idUser);
  }

  @Permissions('grade-item.update')
  @Patch(':idGradeItem')
  async update(
    @Param('idGradeItem', ParseIntPipe) idGradeItem: number,
    @Body() dto: GradeItemUpdateDto,
    @CurrentUser() user: User,
  ) {
    return this.GradeItemsService.update(idGradeItem, dto, user.idUser);
  }
}
