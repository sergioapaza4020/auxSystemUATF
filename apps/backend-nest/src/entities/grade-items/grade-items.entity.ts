import { BaseEntity } from '@common/entities/base.entity';
import {
  Check,
  Column,
  Entity,
  ForeignKey,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Course } from '../courses/courses.entity';
import { GradeSchemeDetail } from '../grade-scheme-detail/grade-scheme-detail.entity';
import { Semester } from '../semesters/semester.entity';

@Entity('grade_items')
@Check(
  'ck_grade_item_scope',
  `(scope_course_id IS NULL AND scope_semester_id IS NULL AND normalized_name IS NULL)
   OR (scope_course_id IS NOT NULL AND scope_semester_id IS NOT NULL AND normalized_name IS NOT NULL)`,
)
@Index('uq_grade_item_global_name', ['name'], {
  unique: true,
  where: 'scope_course_id IS NULL',
})
@Index('uq_grade_item_context_name', ['scopeCourseId', 'scopeSemesterId', 'normalizedName'], {
  unique: true,
  where: 'scope_course_id IS NOT NULL',
})
export class GradeItem extends BaseEntity {
  @PrimaryGeneratedColumn({ name: 'id_grade_item' })
  idGradeItem: number;

  @OneToMany(() => GradeSchemeDetail, (detail) => detail.gradeItem)
  gradeSchemes: GradeSchemeDetail[];

  @Column({ name: 'scope_course_id', type: 'integer', nullable: true })
  @ForeignKey(() => Course, 'idCourse', { name: 'grade_items_scope_course_id_fkey' })
  scopeCourseId: number | null;

  @Column({ name: 'scope_semester_id', type: 'integer', nullable: true })
  @ForeignKey(() => Semester, 'idSemester', { name: 'grade_items_scope_semester_id_fkey' })
  scopeSemesterId: number | null;

  @Column({ name: 'normalized_name', type: 'varchar', nullable: true })
  normalizedName: string | null;

  @Column({ name: 'name' })
  name: string;
}
