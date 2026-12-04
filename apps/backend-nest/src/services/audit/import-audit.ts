import { createHash } from 'node:crypto';
import { EntityManager } from 'typeorm';
import { BulkOperationType, BulkOperationStatus } from '@common/enums/bulk-operation';
import { BulkOperation } from 'src/entities/bulk-operations/bulk-operation.entity';
import { AuditEvent } from './audit-event';
import { AuditService } from './audit.service';

type ImportType =
  | BulkOperationType.USER_IMPORT
  | BulkOperationType.ENROLLMENT_IMPORT
  | BulkOperationType.CAREER_STUDENT_IMPORT;
type ImportEvent = Extract<AuditEvent, { entityType: 'USER' | 'ENROLLMENT' | 'BULK_IMPORT' }>;
type EventPayload<T = ImportEvent> = T extends ImportEvent
  ? Pick<T, 'entityType' | 'entityId' | 'before' | 'after' | 'action' | 'context'>
  : never;

export class ImportAudit {
  constructor(
    private readonly audit: AuditService,
    private readonly manager: EntityManager,
    private readonly operationId: string,
    private readonly actorId: number,
    private readonly type: ImportType,
  ) {}

  async record(events: readonly EventPayload[], batchFirstRow?: number) {
    const worker = this.type === BulkOperationType.USER_IMPORT;
    if (!events.length) return;
    await this.audit.recordMany(
      this.manager,
      events.map((event): AuditEvent => {
        const key = createHash('sha256')
          .update(
            JSON.stringify([
              'administrative-import:v1',
              this.operationId,
              this.type,
              event.entityType,
              event.action,
              event.entityId,
              event.entityType === 'BULK_IMPORT' ? batchFirstRow : undefined,
            ]),
          )
          .digest('hex');
        return {
          ...event,
          actor: {
            type: 'USER',
            id: this.actorId,
            ...(worker ? { executorId: 'USER_IMPORT_WORKER' } : {}),
          },
          origin: worker ? 'WORKER' : 'HTTP',
          outcome: 'CONFIRMED',
          operationId: this.operationId,
          correlationId: this.operationId,
          idempotencyKey: `${key.slice(0, 8)}-${key.slice(8, 12)}-4${key.slice(13, 16)}-8${key.slice(17, 20)}-${key.slice(20, 32)}`,
          metadata: {
            importType: this.type,
            ...(batchFirstRow === undefined ? {} : { batchFirstRow }),
          },
        };
      }),
    );
  }

  batch(firstRow: number, processed: number, failed: number) {
    return this.record(
      [
        {
          entityType: 'BULK_IMPORT',
          entityId: this.operationId,
          action: 'CREATE',
          before: null,
          after: { status: 'BATCH_COMMITTED', total: processed + failed, processed, failed },
        },
      ],
      firstRow,
    );
  }

  finish(operation: BulkOperation) {
    if (
      operation.status !== BulkOperationStatus.COMPLETED &&
      operation.status !== BulkOperationStatus.COMPLETED_WITH_ERRORS &&
      operation.status !== BulkOperationStatus.FAILED
    )
      throw new Error('Cannot audit an unfinished import');
    return this.record([
      {
        entityType: 'BULK_IMPORT',
        entityId: this.operationId,
        action: 'CREATE',
        before: null,
        after: {
          status: operation.status,
          total: operation.totalRows,
          processed: operation.processedRows,
          failed: operation.failedRows,
        },
      },
    ]);
  }
}
