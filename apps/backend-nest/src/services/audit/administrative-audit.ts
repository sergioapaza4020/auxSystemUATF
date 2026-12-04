import { randomUUID } from 'node:crypto';
import { EntityManager } from 'typeorm';
import { AuditEvent } from './audit-event';
import { AuditService } from './audit.service';

type Envelope = 'actor' | 'correlationId' | 'idempotencyKey' | 'origin' | 'outcome';
type Payload<E = AuditEvent> = E extends AuditEvent ? Omit<E, Envelope> : never;

export function administrativeCatalogState(record: { name: string; isActive: boolean }) {
  return {
    name: record.name.slice(0, 512),
    isActive: record.isActive ?? true,
  };
}

export function administrativeMembershipDelta(before: readonly number[], after: readonly number[]) {
  const oldSet = new Set(before);
  const newSet = new Set(after);
  return {
    addedIds: [...newSet].filter((id) => !oldSet.has(id)),
    removedIds: [...oldSet].filter((id) => !newSet.has(id)),
  };
}

export function recordAdministrativeChange(
  audit: AuditService,
  manager: EntityManager,
  actorId: number,
  payload: Payload,
  correlationId: string = randomUUID(),
) {
  return audit.record(manager, {
    ...payload,
    actor: { type: 'USER', id: actorId },
    origin: 'HTTP',
    outcome: 'CONFIRMED',
    correlationId,
    idempotencyKey: randomUUID(),
  });
}
