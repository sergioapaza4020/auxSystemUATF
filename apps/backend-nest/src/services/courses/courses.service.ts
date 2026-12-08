import { CourseQueryDto } from 'src/dtos/courses/course-query.dto';
import { RecordStatus } from 'src/dtos/common/status-query.dto';
import { statusFilter } from '@common/utils/status-filter';
import { CourseUpdateDto } from 'src/dtos/courses/courses-update.dto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CourseCreateDto } from 'src/dtos/courses/courses.dto';
import { Course } from 'src/entities/courses/courses.entity';
import { EntityManager, Repository } from 'typeorm';
import { courseAcademicScope } from '@common/utils/academic-role-scope';
import type { JwtPayload } from '@common/types/jwt-payload.type';

@Injectable()
export class CoursesService {
  constructor(@InjectRepository(Course) private readonly courseRepository: Repository<Course>) {}

  async getAll(status: RecordStatus = RecordStatus.ACTIVE): Promise<Course[]> {
    return this.courseRepository.find({
      where: statusFilter(status),
      relations: { userCourses: true, career: true },
      order: { code: 'ASC' },
    });
  }

  async getScopedList(actor: JwtPayload, status: RecordStatus = RecordStatus.ACTIVE) {
    const where = courseAcademicScope(actor).map((scope) => ({
      ...scope,
      ...statusFilter(status),
    }));
    if (!where.length) return [];
    return this.courseRepository.find({
      where,
      select: { idCourse: true, code: true, name: true, group: true, isActive: true },
      order: { code: 'ASC', idCourse: 'ASC' },
    });
  }

  async getPage(query: CourseQueryDto, actor?: JwtPayload) {
    const { page = 1, limit = 5, search } = query;
    const qb = this.courseRepository
      .createQueryBuilder('course')
      .select(['course.idCourse', 'course.code', 'course.name', 'course.group', 'course.isActive'])
      .where(statusFilter(query.status));
    if (actor) {
      const where = courseAcademicScope(actor).map((scope) => ({
        ...scope,
        ...statusFilter(query.status),
      }));
      if (!where.length) return { data: [], meta: { page, limit, total: 0, totalPages: 0 } };
      qb.setFindOptions({ where });
    }
    if (search?.trim())
      qb.andWhere(
        '(course.code ILIKE :search OR course.name ILIKE :search OR CAST(course.group AS text) ILIKE :search)',
        { search: `%${search.trim()}%` },
      );
    const [data, total] = await qb
      .orderBy('course.code', 'ASC')
      .addOrderBy('course.idCourse', 'ASC')
      .skip((page - 1) * limit)
      .take(limit)
      .getManyAndCount();
    return { data, meta: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  }

  async create(courseCreateDto: CourseCreateDto, authorId: number, manager?: EntityManager) {
    const repository = manager?.getRepository(Course) ?? this.courseRepository;
    courseCreateDto.code = courseCreateDto.code.toUpperCase().trim();
    const course = await repository.findOne({
      where: [{ name: courseCreateDto.name }, { code: courseCreateDto.code }],
    });
    if (course) throw new BadRequestException('Ya existe una materia con estos datos.');

    const courseCreated = repository.create(courseCreateDto);
    courseCreated.createdBy = authorId;
    return repository.save(courseCreated);
  }

  async getOneById(idCourse: number, actor?: JwtPayload): Promise<Course | null> {
    const where = (actor ? courseAcademicScope(actor) : [{}]).map((scope) => ({
      ...scope,
      idCourse,
      isActive: true,
    }));
    return where.length ? this.courseRepository.findOne({ where: actor ? where : where[0] }) : null;
  }

  async getOneByName(name: string, actor?: JwtPayload): Promise<Course | null> {
    const where = (actor ? courseAcademicScope(actor) : [{}]).map((scope) => ({
      ...scope,
      name,
      isActive: true,
    }));
    return where.length ? this.courseRepository.findOne({ where: actor ? where : where[0] }) : null;
  }

  async getOneByCode(code: string, manager?: EntityManager): Promise<Course | null> {
    return (manager?.getRepository(Course) ?? this.courseRepository).findOne({
      where: { code, isActive: true },
    });
  }

  async delete(idCourse: number) {
    const course = await this.courseRepository.findOne({
      where: { idCourse, isActive: true },
    });
    if (!course) throw new BadRequestException('No encontramos la materia solicitada.');
    course.isActive = false;
    return this.courseRepository.save(course);
  }

  async reactivate(idCourse: number) {
    const course = await this.courseRepository.findOne({
      where: { idCourse, isActive: false },
    });
    if (!course) throw new BadRequestException('No encontramos la materia solicitada.');
    course.isActive = true;
    return this.courseRepository.save(course);
  }

  async update(idCourse: number, dto: CourseUpdateDto, manager?: EntityManager) {
    const repository = manager?.getRepository(Course) ?? this.courseRepository;
    const record = await repository.findOne({ where: { idCourse, isActive: true } });
    if (!record) throw new BadRequestException('No encontramos la materia solicitada.');
    const name = dto.name;
    if (name !== undefined) {
      const duplicate = await repository.findOne({ where: { name } });
      if (duplicate && duplicate.idCourse !== idCourse)
        throw new BadRequestException('Ya existe una materia con estos datos.');
    }

    if (dto.code !== undefined) {
      const duplicate = await repository.findOne({
        where: { code: dto.code.toUpperCase().trim() },
      });
      if (duplicate && duplicate.idCourse !== idCourse)
        throw new BadRequestException('Ya existe una materia con ese código.');
      dto.code = dto.code.toUpperCase().trim();
    }

    repository.merge(record, dto, name === undefined ? {} : { name });
    return repository.save(record);
  }
}
