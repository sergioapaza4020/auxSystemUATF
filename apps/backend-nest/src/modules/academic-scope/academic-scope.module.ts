import { Module } from '@nestjs/common';
import { AcademicScopeController } from 'src/controllers/academic-scope/academic-scope.controller';
import { AcademicScopeService } from 'src/services/academic-scope/academic-scope.service';

import { CoursesModule } from 'src/modules/courses/courses.module';
import { AuditModule } from 'src/modules/audit/audit.module';

@Module({
  imports: [CoursesModule, AuditModule],
  controllers: [AcademicScopeController],
  providers: [AcademicScopeService],
})
export class AcademicScopeModule {}
