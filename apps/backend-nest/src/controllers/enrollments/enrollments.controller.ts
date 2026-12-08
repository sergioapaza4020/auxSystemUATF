import { StudentRosterQueryDto } from 'src/dtos/enrollments/student-roster-query.dto';
import { DefaultValuePipe, ParseBoolPipe, Query } from '@nestjs/common';
import { EnrollmentQueryDto } from 'src/dtos/enrollments/enrollment-query.dto';
import { EnrollmentUpdateDto } from 'src/dtos/enrollments/enrollments-update.dto';
import type { JwtPayload } from '@common/types/jwt-payload.type';
import { hasAcademicScope } from '@common/utils/academic-role-scope';
import { CurrentUser } from '@core/decorators/current-user/current-user.decorator';
import { Permissions } from '@core/decorators/permissions/permissions.decorator';
import { Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { EnrollmentCreateDto } from 'src/dtos/enrollments/enrollments.dto';
import { EnrollmentsService } from 'src/services/enrollments/enrollments.service';

@ApiBearerAuth('access-token')
@Controller('enrollments')
@ApiTags('Enrollments')
export class EnrollmentsController {
  constructor(private readonly enrollmentsService: EnrollmentsService) {}

  @Permissions('enrollment.get-all')
  @Get()
  async getAll(@Query() query: EnrollmentQueryDto) {
    if (
      query.page !== undefined ||
      query.limit !== undefined ||
      query.search ||
      query.courseId ||
      query.semesterId ||
      query.role
    )
      return this.enrollmentsService.getPage(query);
    return this.enrollmentsService.getAll(query.status);
  }

  @Permissions('enrollment.create', 'academic-scope.manage-enrollment')
  @Post()
  async create(@Body() dto: EnrollmentCreateDto, @CurrentUser() actor: JwtPayload) {
    return hasAcademicScope(actor)
      ? this.enrollmentsService.create(dto, actor.idUser, actor)
      : this.enrollmentsService.create(dto, actor.idUser);
  }

  @Permissions('enrollment.get-my-enrollments')
  @Get('my-enrollments')
  async getMyEnrollments(
    @CurrentUser() user: JwtPayload,
    @Query('current', new DefaultValuePipe(false), ParseBoolPipe) current = false,
  ) {
    return this.enrollmentsService.getUserEnrollments(user.idUser, current);
  }

  @Permissions('enrollment.get-my-enrollment')
  @Get('my-enrollments/:idEnrollment')
  async getMyEnrollment(
    @CurrentUser() user: JwtPayload,
    @Param('idEnrollment', ParseIntPipe) idEnrollment: number,
  ) {
    return this.enrollmentsService.getMyEnrollment(user.idUser, idEnrollment);
  }

  @Permissions('enrollment.get-managed-enrollment')
  @Get('managed/:idEnrollment')
  async getManagedEnrollment(
    @CurrentUser() user: JwtPayload,
    @Param('idEnrollment', ParseIntPipe) idEnrollment: number,
    @Query('includeCourseScheme', new DefaultValuePipe(true), ParseBoolPipe)
    includeCourseScheme = true,
  ) {
    return this.enrollmentsService.getManagedEnrollment(
      user.idUser,
      idEnrollment,
      includeCourseScheme,
    );
  }

  @Permissions('enrollment.get-students-by-enrollment')
  @Get(':idEnrollment/students')
  async getStudentsByEnrollment(
    @Query() query: StudentRosterQueryDto,
    @CurrentUser() user: JwtPayload,
    @Param('idEnrollment', ParseIntPipe)
    idEnrollment: number,
  ) {
    if (query.page !== undefined || query.limit !== undefined || query.search !== undefined)
      return this.enrollmentsService.getStudentsPage(user.idUser, idEnrollment, query);
    return this.enrollmentsService.getStudentsByEnrollment(user.idUser, idEnrollment);
  }

  @Permissions('grade.get-by-enrollment')
  @Get(':idEnrollment/students/:studentEnrollmentId/grade-summary')
  async getIndividualStudentGradeSummary(
    @CurrentUser() user: JwtPayload,
    @Param('idEnrollment', ParseIntPipe) idEnrollment: number,
    @Param('studentEnrollmentId', ParseIntPipe) studentEnrollmentId: number,
  ) {
    return this.enrollmentsService.getIndividualStudentGradeSummary(
      user.idUser,
      idEnrollment,
      studentEnrollmentId,
    );
  }

  @Permissions('grade.get-by-enrollment')
  @Get(':idEnrollment/student-grade-summary')
  async getStudentGradeSummary(
    @Query() query: StudentRosterQueryDto,
    @CurrentUser() user: JwtPayload,
    @Param('idEnrollment', ParseIntPipe) idEnrollment: number,
  ) {
    if (query.page !== undefined || query.limit !== undefined || query.search !== undefined)
      return this.enrollmentsService.getStudentGradeSummaryPage(user.idUser, idEnrollment, query);
    return this.enrollmentsService.getStudentGradeSummary(user.idUser, idEnrollment);
  }

  @Permissions('enrollment.get-one-by-id')
  @Get('id/:idEnrollment')
  async getOneById(
    @Param('idEnrollment', ParseIntPipe) idEnrollment: number,
    @CurrentUser() actor: JwtPayload,
  ) {
    return actor.roles.includes('SUPERADMIN') || !actor.roles.includes('ASSISTANT')
      ? this.enrollmentsService.getOneById(idEnrollment)
      : this.enrollmentsService.getOneById(idEnrollment, actor.idUser);
  }

  @Permissions('enrollment.update', 'academic-scope.manage-enrollment')
  @Patch(':idEnrollment')
  async update(
    @Param('idEnrollment', ParseIntPipe) idEnrollment: number,
    @Body() dto: EnrollmentUpdateDto,
    @CurrentUser() actor: JwtPayload,
  ) {
    return hasAcademicScope(actor)
      ? this.enrollmentsService.update(idEnrollment, dto, actor.idUser, actor)
      : this.enrollmentsService.update(idEnrollment, dto, actor.idUser);
  }

  @Permissions('enrollment.delete', 'academic-scope.manage-enrollment')
  @Delete(':idEnrollment')
  async delete(
    @Param('idEnrollment', ParseIntPipe) idEnrollment: number,
    @CurrentUser() actor: JwtPayload,
  ) {
    return hasAcademicScope(actor)
      ? this.enrollmentsService.delete(idEnrollment, actor.idUser, actor)
      : this.enrollmentsService.delete(idEnrollment, actor.idUser);
  }

  @Permissions('enrollment.reactivate', 'academic-scope.manage-enrollment')
  @Patch('reactivate/:idEnrollment')
  async reactivate(
    @Param('idEnrollment', ParseIntPipe) idEnrollment: number,
    @CurrentUser() actor: JwtPayload,
  ) {
    return hasAcademicScope(actor)
      ? this.enrollmentsService.reactivate(idEnrollment, actor.idUser, actor)
      : this.enrollmentsService.reactivate(idEnrollment, actor.idUser);
  }
}
