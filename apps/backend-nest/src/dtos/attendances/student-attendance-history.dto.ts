import { ApiPropertyOptional, PickType } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsDateString, Matches } from 'class-validator';
import { AttendanceHistoryQueryDto } from './attendance-history-query.dto';
import { AttendanceStatus } from '@common/enums/attendanceStatus';
import { AttendanceSessionMode } from '@common/enums/attendanceSessionMode';
import { AttendanceRegistrationMethod } from '@common/enums/attendanceRegistrationMethod';
import type { AttendanceSessionState } from '@common/enums/attendanceSessionState';

export class StudentAttendanceHistoryQueryDto extends PickType(AttendanceHistoryQueryDto, [
  'page',
  'limit',
] as const) {
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;
  @ApiPropertyOptional({ enum: AttendanceStatus })
  @IsOptional()
  @IsEnum(AttendanceStatus)
  status?: AttendanceStatus;
  @ApiPropertyOptional({ enum: AttendanceSessionMode })
  @IsOptional()
  @IsEnum(AttendanceSessionMode)
  mode?: AttendanceSessionMode;
  @ApiPropertyOptional({ enum: AttendanceRegistrationMethod })
  @IsOptional()
  @IsEnum(AttendanceRegistrationMethod)
  method?: AttendanceRegistrationMethod;
}

export interface StudentAttendanceHistoryItem {
  idAttendanceSession: number;
  date: string;
  startsAt: Date | null;
  endsAt: Date | null;
  mode: AttendanceSessionMode;
  sessionState: AttendanceSessionState | null;
  status: AttendanceStatus | null;
  hasRecord: boolean;
  isImplicitAbsence: boolean;
  isComputable: boolean;
  registrationMethod: AttendanceRegistrationMethod | null;
  markedAt: Date | null;
  topic: string | null;
}
