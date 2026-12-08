export function assistantGradeItemLabel(name: string): string | undefined;
export function isAssistantGradeItem(item: { name: string }): boolean;

export function normalizeEvaluationName(name: string): string;
export function isRetiredGlobalGradeItem(item: {
  name: string;
  scopeCourseId?: number | null;
}): boolean;
