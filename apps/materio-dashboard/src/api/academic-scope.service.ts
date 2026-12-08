import type { ApiResponse, PaginatedApiResponse } from '@/interfaces/apiResponse';
import type { ICourseWrite } from '@/interfaces/courses/course.interface';
import { instance } from './config/config';

export type ScopedCourse = ICourseWrite & { idCourse: number };
type Person = { name: string; lastname: string };
export type RecordKind = 'enrollments' | 'grades' | 'attendance' | 'reports';
export type AcademicRecord =
  | { idEnrollment: number; role: 'STUDENT' | 'ASSISTANT'; user: Person; semester: { year: number; period: string } }
  | {
      idGrade: number;
      score: number;
      enrollment: { user: Person };
      gradeSchemeDetail: { gradeItem: { name: string } };
      activity: { name: string } | null;
    }
  | { idAttendance: number; status: string; enrollment: { user: Person }; attendanceSession: { date: string } }
  | { id: number; enrollmentId: number; version: number; updatedAt: string };

export const getAcademicCourses = async (page: number, search: string, signal: AbortSignal) =>
  (
    await instance.get<PaginatedApiResponse<ScopedCourse[]>>('/academic-scope/courses', {
      params: { page, search },
      signal,
    })
  ).data;

export const getAcademicCareers = async (signal: AbortSignal) =>
  (await instance.get<ApiResponse<{ idCareer: number; name: string }[]>>('/academic-scope/careers', { signal })).data
    .data;

export const getAcademicRecords = async (idCourse: number, kind: RecordKind, page: number, signal: AbortSignal) =>
  (
    await instance.get<PaginatedApiResponse<AcademicRecord[]>>(`/academic-scope/courses/${idCourse}/${kind}`, {
      params: { page },
      signal,
    })
  ).data;

export const saveAcademicCourse = async (data: ICourseWrite, idCourse?: number) => {
  if (idCourse !== undefined) await instance.patch(`/academic-scope/courses/${idCourse}`, data);
  else await instance.post('/academic-scope/courses', data);
};
