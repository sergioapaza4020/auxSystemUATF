import { Injectable } from '@nestjs/common';
import { isDeepStrictEqual } from 'node:util';
import { EntityManager, In } from 'typeorm';
import { AuditLog } from '../../entities/audit/audit-log.entity';
import { AuditEvent, normalizeAuditEvent, sameAuditState } from './audit-event';

type AuditWriteResult =
  | { status: 'INSERTED' | 'REPLAYED'; eventId: string }
  | { status: 'NO_CHANGE' };

export class AuditIdempotencyConflictError extends Error {
  constructor() {
    super('Audit idempotency key already identifies a different event');
    this.name = 'AuditIdempotencyConflictError';
  }
}

@Injectable()
export class AuditService {
  async record(manager: EntityManager, event: AuditEvent): Promise<AuditWriteResult> {
    const [result] = await this.recordMany(manager, [event]);
    return result;
  }

  async recordMany(
    manager: EntityManager,
    events: readonly AuditEvent[],
  ): Promise<AuditWriteResult[]> {
    const runner = manager.queryRunner;
    if (!runner?.isTransactionActive || runner.isReleased || runner.manager !== manager)
      throw new Error('Audit writes require the active transaction manager');

    if (events.length > 1000) throw new RangeError('Audit batch exceeds 1000 events');
    const normalized = events.map(normalizeAuditEvent);
    const writes = normalized.filter(
      (event) => event.action !== 'UPDATE' || !sameAuditState(event.before, event.after),
    );
    const keys = writes.map(({ idempotencyKey }) => idempotencyKey);
    if (new Set(keys).size !== keys.length) throw new AuditIdempotencyConflictError();
    if (!writes.length) return normalized.map(() => ({ status: 'NO_CHANGE' }));

    const repository = manager.getRepository(AuditLog);
    const result = await repository
      .createQueryBuilder()
      .insert()
      .values(writes)
      .onConflict('ON CONSTRAINT "UQ_audit_log_idempotency" DO NOTHING')
      .returning(['eventId', 'idempotencyKey'])
      .updateEntity(false)
      .execute();
    const inserted = new Map(
      (result.raw as { event_id: string; idempotency_key: string }[]).map((row) => [
        row.idempotency_key,
        row.event_id,
      ]),
    );

    // A separate statement observes the winning committed row under READ COMMITTED.
    // At stricter isolation PostgreSQL can raise a serialization error for the caller to retry.
    const collisions = keys.filter((key) => !inserted.has(key));
    const existing = new Map(
      (collisions.length ? await repository.findBy({ idempotencyKey: In(collisions) }) : []).map(
        (row) => [row.idempotencyKey, row],
      ),
    );
    const active = new Set(writes);
    return normalized.map((event) => {
      if (!active.has(event)) return { status: 'NO_CHANGE' };
      const eventId = inserted.get(event.idempotencyKey);
      if (eventId) return { status: 'INSERTED', eventId };
      const row = existing.get(event.idempotencyKey);
      // A transport attempt can use another request ID for the same logical change.
      if (
        !row ||
        (Object.keys(event) as (keyof typeof event)[]).some(
          (key) => key !== 'requestId' && !isDeepStrictEqual(row[key], event[key]),
        )
      )
        throw new AuditIdempotencyConflictError();
      return { status: 'REPLAYED', eventId: row.eventId };
    });
  }
}
