import type { ReportWorkspace } from '@/interfaces/reports/report.interface';

export type ReportReviewDocument = 'dsa' | 'final';

export function requiredDocumentWarnings(workspace: ReportWorkspace, type: ReportReviewDocument) {
  return (
    workspace.documents
      .find((document) => document.type === type)
      ?.checks.filter(({ status }) => status === 'missing') ?? []
  );
}
