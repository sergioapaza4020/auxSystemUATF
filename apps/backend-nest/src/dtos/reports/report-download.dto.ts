import { Type } from 'class-transformer';
import { IsInt, IsString, Matches, Max, MaxLength, Min } from 'class-validator';

export class ReportDownloadDto {
  @IsString()
  @MaxLength(64)
  @Matches(/^\d+(?::\d+){4}$/)
  contextKey: string;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  version: number;
}
