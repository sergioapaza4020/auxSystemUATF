import { CourseQueryDto } from 'src/dtos/courses/course-query.dto';
import { RecordStatus } from 'src/dtos/common/status-query.dto';
import { statusFilter } from '@common/utils/status-filter';
import { CourseUpdateDto } from 'src/dtos/courses/courses-update.dto';
import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { CourseCreateDto } from 'src/dtos/courses/courses.dto';
import { Course } from 'src/entities/courses/courses.entity';
import { EntityManager, Repository } from 'typeorm';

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

  async getPage(query: CourseQueryDto) {
    const { page = 1, limit = 5, search } = query;
    const qb = this.courseRepository
      .createQueryBuilder('course')
      .select(['course.idCourse', 'course.code', 'course.name', 'course.group', 'course.isActive'])
      .where(statusFilter(query.status));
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

  async create(courseCreateDto: CourseCreateDto, authorId: number) {
    courseCreateDto.code = courseCreateDto.code.toUpperCase().trim();
    const course = await this.courseRepository.findOne({
      where: [{ name: courseCreateDto.name }, { code: courseCreateDto.code }],
    });
    if (course) throw new BadRequestException('Ya existe una materia con estos datos.');

    const courseCreated = this.courseRepository.create(courseCreateDto);
    courseCreated.createdBy = authorId;
    return this.courseRepository.save(courseCreated);
  }

  async getOneById(idCourse: number): Promise<Course | null> {
    return this.courseRepository.findOne({
      where: { idCourse, isActive: true },
    });
  }

  async getOneByName(name: string): Promise<Course | null> {
    return this.courseRepository.findOne({
      where: { name, isActive: true },
    });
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

  async update(idCourse: number, dto: CourseUpdateDto) {
    const record = await this.courseRepository.findOne({ where: { idCourse, isActive: true } });
    if (!record) throw new BadRequestException('No encontramos la materia solicitada.');
    const name = dto.name;
    if (name !== undefined) {
      const duplicate = await this.courseRepository.findOne({ where: { name } });
      if (duplicate && duplicate.idCourse !== idCourse)
        throw new BadRequestException('Ya existe una materia con estos datos.');
    }

    if (dto.code !== undefined) {
      const duplicate = await this.courseRepository.findOne({
        where: { code: dto.code.toUpperCase().trim() },
      });
      if (duplicate && duplicate.idCourse !== idCourse)
        throw new BadRequestException('Ya existe una materia con ese código.');
      dto.code = dto.code.toUpperCase().trim();
    }

    this.courseRepository.merge(record, dto, name === undefined ? {} : { name });
    return this.courseRepository.save(record);
  }
}
