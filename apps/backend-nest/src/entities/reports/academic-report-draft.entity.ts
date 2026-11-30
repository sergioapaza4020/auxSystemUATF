import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
  VersionColumn,
} from 'typeorm';
import { Enrollment } from '../enrollments/enrollments.entity';
import type {
  ReportClassFieldsDto,
  ReportFieldsDto,
  ReportScheduleDto,
} from 'src/dtos/reports/report-draft.dto';

export interface ReportDraftData {
  fields: ReportFieldsDto;
  classes: Partial<Record<number, ReportClassFieldsDto>>;
}

export interface StoredReportDraftData extends ReportDraftData {
  legacySchedules?: ReportScheduleDto[];
}

@Entity('academic_report_drafts')
@Unique('UQ_academic_report_context', [
  'enrollmentId',
  'assistantId',
  'courseId',
  'semesterId',
  'group',
])
export class AcademicReportDraft {
  @PrimaryGeneratedColumn({ name: 'id_academic_report_draft' })
  id: number;

  @Column({ name: 'id_enrollment' })
  enrollmentId: number;

  @ManyToOne(() => Enrollment, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'id_enrollment', foreignKeyConstraintName: 'FK_academic_report_enrollment' })
  enrollment: Enrollment;

  @Column({ name: 'id_assistant' })
  assistantId: number;

  @Column({ name: 'id_course' })
  courseId: number;

  @Column({ name: 'id_semester' })
  semesterId: number;

  @Column({ name: 'course_group' })
  group: number;

  @Column({ type: 'jsonb' })
  data: StoredReportDraftData;

  @Column({ name: 'schema_version', default: 1 })
  schemaVersion: number;

  @VersionColumn({ default: 1 })
  version: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
