import { AuditQueryController } from 'src/controllers/audit/audit-query.controller';
import { AuditQueryService } from 'src/services/audit/audit-query.service';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLog } from '../../entities/audit/audit-log.entity';
import { AuditService } from '../../services/audit/audit.service';

@Module({
  imports: [TypeOrmModule.forFeature([AuditLog])],
  controllers: [AuditQueryController],
  providers: [AuditService, AuditQueryService],
  exports: [AuditService],
})
export class AuditModule {}
