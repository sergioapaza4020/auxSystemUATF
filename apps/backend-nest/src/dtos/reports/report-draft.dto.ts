import { REPORT_DAYS, REPORT_STARTS, REPORT_ENDS } from '@common/utils/report-schedule';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsIn,
  IsObject,
  IsOptional,
  IsNotEmpty,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  Matches,
  ValidateNested,
} from 'class-validator';

export class ReportScheduleDto {
  @IsOptional()
  @IsIn(Object.keys(REPORT_DAYS))
  day?: string;

  @IsOptional()
  @IsIn(REPORT_STARTS)
  start?: string;

  @IsOptional()
  @IsIn(REPORT_ENDS)
  end?: string;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  room?: string | null;

  @IsOptional()
  @IsIn(['PRESENCIAL'])
  modality?: string | null;
}

export class ReportContactLinkDto {
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Matches(/^[\w-]{1,80}$/)
  id: string;

  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  name: string;

  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(2048)
  @IsUrl({ protocols: ['https'], require_protocol: true })
  url: string;
}

export class ReportFieldsDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(2147483647)
  careerId?: number | null;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(250)
  teacherName?: string | null;

  @IsOptional()
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  deliveryDate?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  recipient?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  recipientTitle?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  plannedClasses?: number | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(2)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ReportScheduleDto)
  schedules?: ReportScheduleDto[] | null;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  communication?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  platform?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ArrayUnique((item: ReportContactLinkDto) => item?.id)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ReportContactLinkDto)
  communicationMedia?: ReportContactLinkDto[] | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @ArrayUnique((item: ReportContactLinkDto) => item?.id)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ReportContactLinkDto)
  learningPlatforms?: ReportContactLinkDto[] | null;

  @IsOptional()
  @IsString()
  @MaxLength(12000)
  planningNotes?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(12000)
  suspensions?: string | null;
}

export class ReportClassFieldsDto {
  @IsOptional()
  @IsBoolean()
  counted?: boolean | null;
}

export class ReportClassPatchDto {
  @IsInt()
  @Min(1)
  @Max(2147483647)
  sessionId: number;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ReportClassFieldsDto)
  changes?: ReportClassFieldsDto | null;
}

export class ReportUpdateDto {
  @IsString()
  @MaxLength(64)
  contextKey: string;

  @IsInt()
  @Min(0)
  @Max(2147483647)
  version: number;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ReportFieldsDto)
  fields?: ReportFieldsDto;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @ArrayUnique((item: ReportClassPatchDto | null) => item?.sessionId)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ReportClassPatchDto)
  classes?: ReportClassPatchDto[];
}
