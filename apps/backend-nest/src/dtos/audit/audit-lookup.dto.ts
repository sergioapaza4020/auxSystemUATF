import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

const kinds = ['users', 'courses', 'faculties', 'careers', 'semesters'] as const;
export type AuditLookupKind = (typeof kinds)[number];

export class AuditLookupDto {
  @IsIn(kinds)
  kind: AuditLookupKind;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  term?: string;
}
