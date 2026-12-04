import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { setTimeout as delay } from 'node:timers/promises';
import { EntityManager } from 'typeorm';
import { createSeedTestDatabase } from '../../../test/seeders-postgres';
import { AuditLog } from '../../entities/audit/audit-log.entity';
import { normalizeAuditEvent, type AuditEvent } from './audit-event';
import { AuditIdempotencyConflictError, AuditService } from './audit.service';

const pgBin = process.env.AUDIT_TEST_PG_BIN;
const service = new AuditService();
const event = (patch: Partial<Extract<AuditEvent, { entityType: 'GRADE' }>> = {}): AuditEvent => ({
  entityType: 'GRADE',
  entityId: 1,
  actor: { type: 'USER', id: 1 },
  action: 'UPDATE',
  outcome: 'CONFIRMED',
  origin: 'INTERNAL',
  idempotencyKey: randomUUID(),
  before: { score: 1 },
  after: { score: 2 },
  ...patch,
});

(pgBin ? describe : describe.skip)('audit core in isolated PostgreSQL', () => {
  let database: Awaited<ReturnType<typeof createSeedTestDatabase>>;
  const change = (manager: EntityManager) => manager.query('UPDATE audit_test_grade SET score = 2');
  const logs = () => database.source.getRepository(AuditLog);
  async function expectScore(score: number) {
    expect(await database.source.query('SELECT score FROM audit_test_grade')).toEqual([{ score }]);
  }

  beforeAll(async () => {
    database = await createSeedTestDatabase(pgBin!, true);
    const migrations = await database.source.runMigrations({ transaction: 'each' });
    expect(migrations.map(({ name }) => name)).toContain('CreateAuditLogs1796313600000');
    const schema = await database.source.driver.createSchemaBuilder().log();
    expect(
      schema.upQueries.map(({ query }) => query).filter((query) => /audit_log/i.test(query)),
    ).toEqual([]);
    await database.source.query(
      'CREATE TABLE audit_test_grade (score integer NOT NULL CHECK (score > 0))',
    );
  }, 60000);

  afterAll(async () => {
    await database?.close();
  });

  beforeEach(async () => {
    await database.source.query('TRUNCATE audit_logs, audit_test_grade');
    await database.source.query('INSERT INTO audit_test_grade VALUES (1)');
  });

  it('creates the indexes, constraints and types and commits change with evidence', async () => {
    const indexes = await database.source.query<{ indexname: string }[]>(
      "SELECT indexname FROM pg_indexes WHERE schemaname = current_schema() AND tablename = 'audit_logs'",
    );
    expect(indexes.map(({ indexname }) => indexname)).toEqual(
      expect.arrayContaining([
        'PK_audit_log',
        'UQ_audit_log_idempotency',
        'IDX_audit_log_time',
        'IDX_audit_log_actor_time',
        'IDX_audit_log_entity_time',
      ]),
    );
    const input = event();
    const start = Date.now();
    const result = await database.source.transaction(async (manager) => {
      await change(manager);
      const inserted = await service.record(manager, input);
      expect(await logs().count()).toBe(0);
      return inserted;
    });
    await expectScore(2);
    const row = await logs().findOneByOrFail({ idempotencyKey: input.idempotencyKey });
    expect(result).toEqual({ status: 'INSERTED', eventId: row.eventId });
    expect(row.before).toEqual({ score: '1' });
    expect(row.after).toEqual({ score: '2' });
    expect(row.occurredAt.getTime()).toBeGreaterThanOrEqual(start);
    expect(row.occurredAt.getTime()).toBeLessThanOrEqual(Date.now());
  });

  it('rolls back a mutation on a database audit insertion failure', async () => {
    await database.source.query("ALTER TABLE audit_logs ADD CHECK (entity_id <> '99')");
    try {
      await expect(
        database.source.transaction(async (manager) => {
          await change(manager);
          await service.record(manager, event({ entityId: 99 }));
        }),
      ).rejects.toMatchObject({ code: '23514' });
      await expectScore(1);
      expect(await logs().count()).toBe(0);
    } finally {
      await database.source.query(
        'ALTER TABLE audit_logs DROP CONSTRAINT audit_logs_entity_id_check',
      );
    }
  });

  it('does not leave evidence when the business transaction fails', async () => {
    await expect(
      database.source.transaction(async (manager) => {
        await change(manager);
        await service.record(manager, event());
        await manager.query('UPDATE audit_test_grade SET score = 0');
      }),
    ).rejects.toMatchObject({ code: '23514' });
    await expectScore(1);
    expect(await logs().count()).toBe(0);
  });

  it('rejects inactive managers and removes evidence after explicit rollback', async () => {
    await expect(service.record(database.source.manager, event())).rejects.toThrow(
      'active transaction',
    );
    const runner = database.source.createQueryRunner();
    try {
      await runner.startTransaction();
      await change(runner.manager);
      await service.record(runner.manager, event());
      await runner.rollbackTransaction();
      await expect(service.record(runner.manager, event())).rejects.toThrow('active transaction');
    } finally {
      await runner.release();
    }
    await expectScore(1);
    expect(await logs().count()).toBe(0);
  });

  it('skips no-ops, replays identical content and rejects contradictory reuse', async () => {
    const input = event();
    const inserted = await database.source.transaction((manager) => service.record(manager, input));
    await expect(
      database.source.transaction((manager) =>
        service.record(manager, { ...input, requestId: randomUUID() }),
      ),
    ).resolves.toEqual({ ...inserted, status: 'REPLAYED' });
    await expect(
      database.source.transaction(async (manager) => {
        await change(manager);
        await service.record(
          manager,
          event({ idempotencyKey: input.idempotencyKey, after: { score: 3 } }),
        );
      }),
    ).rejects.toBeInstanceOf(AuditIdempotencyConflictError);
    await expectScore(1);
    await expect(
      database.source.transaction((manager) =>
        service.record(manager, event({ before: { score: '02.00' }, after: { score: 2 } })),
      ),
    ).resolves.toEqual({ status: 'NO_CHANGE' });
    expect(await logs().count()).toBe(1);
  });

  it('serializes concurrent inserts with the same logical key', async () => {
    const input = event();
    const first = database.source.createQueryRunner();
    const second = database.source.createQueryRunner();
    try {
      await first.startTransaction();
      await second.startTransaction();
      const [{ pid }] = await second.manager.query<{ pid: number }[]>(
        'SELECT pg_backend_pid() AS pid',
      );
      await change(first.manager);
      const inserted = await service.record(first.manager, input);
      const replay = expect(service.record(second.manager, input)).resolves.toEqual({
        ...inserted,
        status: 'REPLAYED',
      });
      let blocked = false;
      try {
        const deadline = performance.now() + 2000;
        do {
          const [activity] = await database.source.query<{ blocked: boolean }[]>(
            'SELECT cardinality(pg_blocking_pids($1)) > 0 AS blocked',
            [pid],
          );
          blocked = activity.blocked;
          if (!blocked) await delay(10);
        } while (!blocked && performance.now() < deadline);
      } finally {
        await first.commitTransaction();
        await replay;
      }
      expect(blocked).toBe(true);
      await second.commitTransaction();
    } finally {
      for (const runner of [first, second]) {
        if (runner.isTransactionActive) await runner.rollbackTransaction();
        await runner.release();
      }
    }
    await expectScore(2);
    expect(await logs().count()).toBe(1);
  });

  it('allows different changes in one import and preserves a single reference to existing evidence', async () => {
    const operationId = randomUUID();
    const reference = {
      ...event({ operationId }),
      entityType: 'ATTENDANCE',
      action: 'REFERENCE',
      attendanceAuditEventId: 7,
      before: null,
      after: null,
    } satisfies AuditEvent;
    await database.source.transaction(async (manager) => {
      await service.record(manager, event({ operationId }));
      await service.record(manager, reference);
    });
    await expect(
      database.source.transaction((manager) =>
        service.record(manager, { ...reference, idempotencyKey: randomUUID() }),
      ),
    ).rejects.toMatchObject({ code: '23505', constraint: 'UQ_audit_log_attendance_reference' });
    expect(await logs().countBy({ operationId })).toBe(2);
    expect(await logs().findOneByOrFail({ attendanceAuditEventId: 7 })).toMatchObject({
      before: null,
      after: null,
    });
  });

  it('reverts evidence at a savepoint and commits later evidence with the outer transaction', async () => {
    const reverted = event();
    const committed = event();
    await database.source.transaction(async (manager) => {
      await expect(
        manager.transaction(async (nested) => {
          await change(nested);
          await service.record(nested, reverted);
          throw new Error('revert savepoint');
        }),
      ).rejects.toThrow('revert savepoint');
      expect(await manager.getRepository(AuditLog).count()).toBe(0);
      await manager.transaction(async (nested) => {
        await change(nested);
        await service.record(nested, committed);
      });
      expect(await logs().count()).toBe(0);
    });
    await expectScore(2);
    expect(await logs().countBy({ idempotencyKey: reverted.idempotencyKey })).toBe(0);
    expect(await logs().countBy({ idempotencyKey: committed.idempotencyKey })).toBe(1);
  });

  it('measures synthetic normalization, serialization and persistence', async () => {
    const inputs = Array.from({ length: 101 }, () => event());
    const start = performance.now();
    const serialized = inputs.map((input) => JSON.stringify(normalizeAuditEvent(input)));
    const serializationMs = performance.now() - start;
    const singleStart = performance.now();
    await database.source.transaction((manager) => service.record(manager, inputs[0]));
    const singleMs = performance.now() - singleStart;
    const txStart = performance.now();
    await database.source.transaction(async (manager) => {
      for (const input of inputs.slice(1)) await service.record(manager, input);
    });
    const batchMs = performance.now() - txStart;
    const [size] = await database.source.query<{ bytes: number }[]>(
      'SELECT avg(pg_column_size(audit_logs))::float AS bytes FROM audit_logs',
    );
    expect(await logs().count()).toBe(101);
    const measurement = {
      serializationMs,
      singleMs,
      batchMs,
      rowBytes: size.bytes,
      serializedEventBytes: Buffer.byteLength(serialized[0]),
    };
    process.stdout.write(`AUDIT synthetic measurement ${JSON.stringify(measurement)}\n`);
  });
});
