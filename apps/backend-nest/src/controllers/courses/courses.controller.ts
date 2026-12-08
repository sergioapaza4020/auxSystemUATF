import { Query } from '@nestjs/common';
import { hasAcademicScope } from '@common/utils/academic-role-scope';
import type { JwtPayload } from '@common/types/jwt-payload.type';
import { CourseQueryDto } from 'src/dtos/courses/course-query.dto';
import { CourseUpdateDto } from 'src/dtos/courses/courses-update.dto';
import { CurrentUser } from '@core/decorators/current-user/current-user.decorator';
import { Permissions } from '@core/decorators/permissions/permissions.decorator';
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CourseCreateDto } from 'src/dtos/courses/courses.dto';
import { User } from 'src/entities/users/users.entity';
import { CoursesService } from 'src/services/courses/courses.service';

@ApiBearerAuth('access-token')
@Controller('courses')
@ApiTags('Courses')
export class CoursesController {
  constructor(private readonly coursesService: CoursesService) {}

  @Permissions('course.get-all')
  @Get()
  async getAll(@Query() query: CourseQueryDto, @CurrentUser() actor: JwtPayload) {
    const scoped = hasAcademicScope(actor);
    if (query.page !== undefined || query.limit !== undefined || query.search !== undefined)
      return scoped
        ? this.coursesService.getPage(query, actor)
        : this.coursesService.getPage(query);
    return scoped
      ? this.coursesService.getScopedList(actor, query.status)
      : this.coursesService.getAll(query.status);
  }

  @Permissions('course.create')
  @Post()
  async create(@Body() permissionCreateDto: CourseCreateDto, @CurrentUser() user: User) {
    return this.coursesService.create(permissionCreateDto, user.idUser);
  }

  @Permissions('course.get-one-by-name')
  @Get('name/:name')
  async getOneByName(@Param('name') name: string, @CurrentUser() actor: JwtPayload) {
    return hasAcademicScope(actor)
      ? this.coursesService.getOneByName(name, actor)
      : this.coursesService.getOneByName(name);
  }

  @Permissions('course.get-one-by-id')
  @Get('id/:idCourse')
  async getOneById(
    @Param('idCourse', ParseIntPipe) idCourse: number,
    @CurrentUser() actor: JwtPayload,
  ) {
    return hasAcademicScope(actor)
      ? this.coursesService.getOneById(idCourse, actor)
      : this.coursesService.getOneById(idCourse);
  }

  @Permissions('course.delete')
  @Delete(':idCourse')
  async delete(@Param('idCourse', ParseIntPipe) idCourse: number) {
    return this.coursesService.delete(idCourse);
  }

  @Permissions('course.reactivate')
  @Patch('reactivate/:idCourse')
  async reactivate(@Param('idCourse', ParseIntPipe) idCourse: number) {
    return this.coursesService.reactivate(idCourse);
  }

  @Permissions('course.update')
  @Patch(':idCourse')
  async update(@Param('idCourse', ParseIntPipe) idCourse: number, @Body() dto: CourseUpdateDto) {
    return this.coursesService.update(idCourse, dto);
  }
}
