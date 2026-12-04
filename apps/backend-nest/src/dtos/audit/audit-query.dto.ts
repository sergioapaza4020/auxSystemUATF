import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsUUID, Matches, Max, MaxLength, Min } from 'class-validator';
import { auditQueryCatalog } from 'src/services/audit/audit-event';

const utcInstant = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export class AuditQueryDto {
  @IsOptional() @Matches(utcInstant) from?: string;
  @IsOptional() @Matches(utcInstant) to?: string;
  @IsOptional() @IsIn(auditQueryCatalog.modules) module?: string;
  @IsOptional() @IsIn(auditQueryCatalog.actions) action?: string;
  @IsOptional() @IsIn(auditQueryCatalog.entities) entityType?: string;
  @IsOptional()
  @Matches(/^(?:[1-9]\d{0,9}|[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i)
  entityId?: string;
  @IsOptional() @IsIn(auditQueryCatalog.outcomes) outcome?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(2147483647) actorId?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(2147483647) facultyId?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(2147483647) careerId?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(2147483647) courseId?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(2147483647) semesterId?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(2147483647) enrollmentId?: number;
  @IsOptional() @IsUUID() operationId?: string;
  @IsOptional() @IsUUID() correlationId?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) limit = 50;
  @IsOptional() @MaxLength(512) @Matches(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/) cursor?: string;
}
