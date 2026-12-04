import type { ApiResponse } from '@/interfaces/apiResponse';
import type {
  AuditContext,
  AuditDetail,
  AuditLookupKind,
  AuditOption,
  AuditPage,
} from '@/interfaces/audit-log.interface';
import { instance } from './config/config';

export async function getAuditPage(filters: Record<string, string>, cursor?: string, signal?: AbortSignal) {
  return (await instance.get<AuditPage>('/audit-logs', { params: { ...filters, cursor }, signal })).data;
}

export async function getAuditDetail(id: string, signal?: AbortSignal) {
  return (await instance.get<ApiResponse<AuditDetail>>(`/audit-logs/${encodeURIComponent(id)}`, { signal })).data.data;
}

export async function getAuditOptions(kind: AuditLookupKind, term: string, signal?: AbortSignal) {
  return (await instance.get<ApiResponse<AuditOption[]>>('/audit-logs/options', { params: { kind, term }, signal }))
    .data.data;
}

export async function getAuditContext(id: string, signal?: AbortSignal) {
  return (await instance.get<ApiResponse<AuditContext>>(`/audit-logs/${encodeURIComponent(id)}/context`, { signal }))
    .data.data;
}
