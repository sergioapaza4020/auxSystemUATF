import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, MaxLength, ValidateIf } from 'class-validator';

import { AttendanceSessionTopicDto } from './attendance-session-topic.dto';

export class AttendanceSessionTopicUpdateDto extends AttendanceSessionTopicDto {
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 255 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @ValidateIf((_object, value: unknown) => value !== undefined && value !== null)
  @IsString()
  @MaxLength(255)
  expectedTopic?: string | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 255 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() || null : value,
  )
  @ValidateIf((_object, value: unknown) => value !== undefined && value !== null)
  @IsString()
  @MaxLength(255)
  expectedActivity?: string | null;
}
