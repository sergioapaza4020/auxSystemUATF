import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseEnumPipe,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CourseCreateDto } from 'src/dtos/courses/courses.dto';
import { CourseUpdateDto } from 'src/dtos/courses/courses-update.dto';
import type { JwtPayload } from '@common/types/jwt-payload.type';
import { academicReadPermission } from '@common/utils/academic-role-scope';
import { CurrentUser } from '@core/decorators/current-user/current-user.decorator';
import { Permissions } from '@core/decorators/permissions/permissions.decorator';
import { CourseQueryDto } from 'src/dtos/courses/course-query.dto';
import {
  AcademicRecords,
  AcademicScopeService,
} from 'src/services/academic-scope/academic-scope.service';

@Controller('academic-scope')
export class AcademicScopeController {
  constructor(private readonly scope: AcademicScopeService) {}

  @Permissions(academicReadPermission)
  @Get('courses')
  courses(@CurrentUser() actor: JwtPayload, @Query() query: CourseQueryDto) {
    return this.scope.courses(actor, query);
  }

  @Permissions(academicReadPermission)
  @Get('courses/:idCourse')
  course(@CurrentUser() actor: JwtPayload, @Param('idCourse', ParseIntPipe) idCourse: number) {
    return this.scope.course(actor, idCourse);
  }

  @Permissions(academicReadPermission)
  @Get('courses/:idCourse/:records')
  records(
    @CurrentUser() actor: JwtPayload,
    @Param('idCourse', ParseIntPipe) idCourse: number,
    @Param('records', new ParseEnumPipe(AcademicRecords)) records: AcademicRecords,
    @Query() query: CourseQueryDto,
  ) {
    return this.scope.records(actor, idCourse, records, query);
  }

  @Permissions(academicReadPermission)
  @Get('careers')
  careers(@CurrentUser() actor: JwtPayload) {
    return this.scope.careers(actor);
  }

  @Permissions('academic-scope.manage-course')
  @Post('courses')
  createCourse(@CurrentUser() actor: JwtPayload, @Body() dto: CourseCreateDto) {
    return this.scope.createCourse(actor, dto);
  }

  @Permissions('academic-scope.manage-course')
  @Patch('courses/:idCourse')
  updateCourse(
    @CurrentUser() actor: JwtPayload,
    @Param('idCourse', ParseIntPipe) idCourse: number,
    @Body() dto: CourseUpdateDto,
  ) {
    return this.scope.updateCourse(actor, idCourse, dto);
  }

  @Permissions('academic-scope.assign-admin')
  @Put('administrators/:idUser/career/:idCareer')
  assignAdminCareer(
    @CurrentUser() actor: JwtPayload,
    @Param('idUser', ParseIntPipe) idUser: number,
    @Param('idCareer', ParseIntPipe) idCareer: number,
  ) {
    if (!actor.roles.includes('SUPERADMIN')) throw new ForbiddenException();
    return this.scope.assignAdminCareer(actor, idUser, idCareer);
  }
}
