import {
  Column,
  Entity,
  Index,
  JoinColumn,
  JoinTable,
  ManyToMany,
  ManyToOne,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Role } from '../roles/roles.entity';
import { Exclude } from 'class-transformer';
import { BaseEntity } from '@common/entities/base.entity';
import { UserSession } from '../user-sessions/user-sessions.entity';
import { Faculty } from '../faculties/faculties.entity';
import { Career } from '../careers/careers.entity';
import { UserCourse } from '../user-courses/user-courses.entity';
import { Enrollment } from '../enrollments/enrollments.entity';

@Entity('users')
@Index('users_email_normalized_unique', { synchronize: false })
export class User extends BaseEntity {
  @PrimaryGeneratedColumn({ name: 'id_user' })
  idUser: number;

  @OneToMany(() => UserCourse, (userCourse) => userCourse.user)
  userCourses: UserCourse[];

  @ManyToOne(() => Career, { nullable: true })
  @JoinColumn({ name: 'careers' })
  careers: Career;

  @ManyToOne(() => Career, (career) => career.administrators, { nullable: true })
  @JoinColumn({ name: 'admin_career_id', foreignKeyConstraintName: 'fk_users_admin_career' })
  adminCareer: Career | null;

  @Column({ unique: true, name: 'email' })
  email: string;

  @Exclude({ toPlainOnly: true })
  @Column({ name: 'password', select: false })
  password: string;

  @Exclude({ toPlainOnly: true })
  @Column({ type: 'varchar', nullable: true, name: 'avatar' })
  avatar: string | null;

  @Column({ unique: true, name: 'username' })
  username: string;

  @Column({ name: 'name' })
  name: string;

  @Column({ name: 'lastname' })
  lastname: string;

  @Column({ unique: true, name: 'ci' })
  ci: string;

  @Column({ unique: true, name: 'ru', nullable: true })
  ru?: string;

  @ManyToMany(() => Role)
  @JoinTable({ name: 'user_role' })
  roles: Role[];

  @OneToMany(() => UserSession, (userSession) => userSession.user)
  sessions: UserSession[];

  @OneToOne(() => Faculty, (faculty) => faculty.dean, { nullable: true })
  deanFaculty?: Faculty;

  @OneToOne(() => Career, (career) => career.director, { nullable: true })
  directorCareer?: Career;

  @OneToMany(() => Enrollment, (enrollment) => enrollment.user)
  enrollments: Enrollment[];
}
