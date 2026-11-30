import { AttendanceSessionTopicDto } from './attendance-session-topic.dto';
import { IsDateString, Matches } from 'class-validator';

export class AttendanceSessionUpdateDto extends AttendanceSessionTopicDto {
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date: string;
}
