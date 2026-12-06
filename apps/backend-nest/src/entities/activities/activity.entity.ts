import { Column, Entity, JoinColumn, ManyToOne, OneToMany, PrimaryGeneratedColumn } from 'typeorm';

import { BaseEntity } from 'src/common/entities/base.entity';
import { GradeSchemeDetail } from 'src/entities/grade-scheme-detail/grade-scheme-detail.entity';
import { Grade } from '../grades/grades.entity';

@Entity('activities')
export class Activity extends BaseEntity {
  @PrimaryGeneratedColumn({ name: 'id_activity' })
  idActivity: number;

  @ManyToOne(() => GradeSchemeDetail, (detail) => detail.activities, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'id_grade_scheme_detail' })
  gradeSchemeDetail: GradeSchemeDetail;

  @OneToMany(() => Grade, (grade) => grade.activity)
  grades: Grade[];

  @Column({ name: 'counts_toward_grade', default: true })
  countsTowardGrade: boolean;

  @Column({ name: 'include_in_report', default: true })
  includeInReport: boolean;

  @Column({ name: 'name' })
  name: string;

  @Column({
    name: 'description',
    nullable: true,
  })
  description: string;

  @Column({
    name: 'publication_date',
    type: 'date',
    nullable: true,
  })
  publicationDate: string | null;

  @Column({
    name: 'due_date',
    type: 'date',
  })
  dueDate: string;
}
