import { AuditLookupDto } from 'src/dtos/audit/audit-lookup.dto';
import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Query,
  ValidationPipe,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { JwtPayload } from '@common/types/jwt-payload.type';
import { CurrentUser } from '@core/decorators/current-user/current-user.decorator';
import { Permissions } from '@core/decorators/permissions/permissions.decorator';
import { AuditQueryDto } from 'src/dtos/audit/audit-query.dto';
import { AuditQueryService } from 'src/services/audit/audit-query.service';

@ApiTags('Audit')
@ApiBearerAuth('access-token')
@Controller('audit-logs')
export class AuditQueryController {
  constructor(private readonly audit: AuditQueryService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @Permissions('audit-log.read')
  list(
    @CurrentUser() actor: JwtPayload,
    @Query(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }))
    query: AuditQueryDto,
  ) {
    return this.audit.list(actor, query);
  }

  @Get('options')
  @Header('Cache-Control', 'no-store')
  @Permissions('audit-log.read')
  options(
    @CurrentUser() actor: JwtPayload,
    @Query(new ValidationPipe({ transform: true, whitelist: true })) query: AuditLookupDto,
  ) {
    return this.audit.options(actor, query.kind, query.term);
  }

  @Get(':eventId/context')
  @Header('Cache-Control', 'no-store')
  @Permissions('audit-log.read')
  context(@CurrentUser() actor: JwtPayload, @Param('eventId', ParseUUIDPipe) eventId: string) {
    return this.audit.academicContext(actor, eventId);
  }

  @Get(':eventId')
  @Header('Cache-Control', 'no-store')
  @Permissions('audit-log.read')
  detail(@CurrentUser() actor: JwtPayload, @Param('eventId', ParseUUIDPipe) eventId: string) {
    return this.audit.detail(actor, eventId);
  }
}
