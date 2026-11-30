import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReportsController } from 'src/controllers/reports/reports.controller';
import { Enrollment } from 'src/entities/enrollments/enrollments.entity';
import { AcademicReportDraft } from 'src/entities/reports/academic-report-draft.entity';
import { ReportContextService } from 'src/services/reports/report-context.service';
import { ReportsService } from 'src/services/reports/reports.service';
import { DocumentTemplateService } from 'src/core/reports/document-template.service';
import { ReportDocumentMapper } from 'src/services/reports/report-document-mapper';
import { ReportDocumentService } from 'src/services/reports/report-document.service';
import { AttendancesModule } from '../attendances/attendances.module';
import { EnrollmentsModule } from '../enrollments/enrollments.module';
import { CareersModule } from '../careers/careers.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Enrollment, AcademicReportDraft]),
    EnrollmentsModule,
    AttendancesModule,
    CareersModule,
  ],
  controllers: [ReportsController],
  providers: [
    ReportContextService,
    ReportsService,
    ReportDocumentMapper,
    DocumentTemplateService,
    ReportDocumentService,
  ],
  exports: [ReportDocumentService],
})
export class ReportsModule {}
