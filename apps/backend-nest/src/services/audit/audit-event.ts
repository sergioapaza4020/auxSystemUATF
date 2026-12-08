import { isDeepStrictEqual } from 'node:util';

const fields = {
  GRADE: { score: 'decimal', activityId: 'id', enrollmentId: 'id', criterionId: 'id' },
  ATTENDANCE: {
    status: 'attendanceStatus',
    method: 'method',
    reasonCode: 'reasonCode',
    observationDigest: 'digest',
  },
  ATTENDANCE_SESSION: {
    date: 'calendarDay',
    mode: 'method',
    state: 'sessionState',
    topicDigest: 'digest',
    activityDigest: 'digest',
    locationConfigured: 'boolean',
    locationChanged: 'boolean',
    radiusMeters: 'id',
    maximumAcceptedAccuracy: 'id',
    startsAt: 'date',
    endsAt: 'date',
    openedAt: 'date',
    closedAt: 'date',
    cancelledAt: 'date',
  },
  GRADE_SCHEME: {
    criterionId: 'id',
    weight: 'decimal',
    isActive: 'boolean',
    name: 'catalogName',
    nameDigest: 'digest',
    descriptionDigest: 'digest',
    assistantPercentage: 'decimal',
    attendanceEnabled: 'boolean',
    practicesEnabled: 'boolean',
    criteria: 'criteria',
    courseIds: 'idSet',
  },
  GRADE_ITEM: { name: 'catalogName', nameDigest: 'digest', isActive: 'boolean' },
  COURSE_GRADE_SCHEME: { gradeSchemeId: 'id' },
  ROLE: {
    permissionIds: 'idSet',
    isActive: 'boolean',
    name: 'catalogName',
    nameChanged: 'boolean',
    descriptionChanged: 'boolean',
  },
  PERMISSION: {
    name: 'catalogName',
    nameChanged: 'boolean',
    isActive: 'boolean',
    descriptionChanged: 'boolean',
  },
  BULK_IMPORT: { status: 'importStatus', total: 'count', processed: 'count', failed: 'count' },
  USER_ROLE: { roleIds: 'idSet' },
  ROLE_PERMISSION: { permissionIds: 'idSet' },
  USER_SESSION: { single: 'boolean', revokedCount: 'count', privilegeScope: 'privilegeScope' },
  PASSWORD_RECOVERY: { reserved: 'boolean', consumed: 'boolean' },
  USER: {
    adminCareerId: 'id',
    isActive: 'boolean',
    careerId: 'id',
    emailChanged: 'boolean',
    usernameChanged: 'boolean',
    nameChanged: 'boolean',
    lastnameChanged: 'boolean',
    ciChanged: 'boolean',
    ruChanged: 'boolean',
    passwordChanged: 'boolean',
    roleIds: 'idSet',
  },
  ENROLLMENT: {
    userId: 'id',
    academicRole: 'academicRole',
    courseId: 'id',
    semesterId: 'id',
    group: 'group',
    isActive: 'boolean',
  },
  // Initial reusable shapes for ordered relations and optional presentation fields.
  ACTIVITY: {
    criterionIds: 'idList',
    publishedAt: 'date',
    publicationLabel: 'label',
    criterionId: 'id',
    name: 'catalogName',
    nameDigest: 'digest',
    descriptionDigest: 'digest',
    publicationDate: 'calendarDay',
    dueDate: 'calendarDay',
    countsTowardGrade: 'boolean',
    includeInReport: 'boolean',
    isActive: 'boolean',
  },
} as const;

type RuleInput = {
  id: number;
  group: number;
  count: number;
  importStatus: 'COMPLETED' | 'COMPLETED_WITH_ERRORS' | 'FAILED' | 'BATCH_COMMITTED';
  importType: 'USER_IMPORT' | 'ENROLLMENT_IMPORT' | 'CAREER_STUDENT_IMPORT';
  privilegeScope: 'ROLE' | 'PERMISSION';
  academicRole: 'STUDENT' | 'ASSISTANT' | 'TEACHER' | 'DIRECTOR' | 'DEAN';
  decimal: number | string;
  attendanceStatus: 'PRESENT' | 'EXCUSED' | 'ABSENT';
  method: 'MANUAL' | 'QR' | 'GEOLOCATION' | 'GEOLOCATION_QR';
  sessionState: 'DRAFT' | 'SCHEDULED' | 'OPEN' | 'CLOSED' | 'CANCELLED';
  reasonCode: 'CORRECTION' | 'EXCUSED';
  boolean: boolean;
  idSet: readonly number[];
  idList: readonly number[];
  date: Date | string;
  label: '' | 'DRAFT' | 'PUBLISHED';
  catalogName: string;
  digest: string;
  calendarDay: string;
  criteria: readonly AuditCriterion[];
};
type AuditCriterion = {
  detailId: number;
  itemId: number;
  percentage: number;
  permissionWeight: number;
  order: number;
  isActive: boolean;
};
type NormalizedAuditCriterion = Omit<AuditCriterion, 'permissionWeight'> & {
  permissionWeight: string;
};
type Rule = keyof RuleInput;
type EntityType = keyof typeof fields;
type Projection<E extends EntityType> = {
  [K in keyof (typeof fields)[E]]?: RuleInput[(typeof fields)[E][K] & Rule] | null;
};

const modules = {
  GRADE: 'GRADES',
  ATTENDANCE: 'ATTENDANCE',
  ATTENDANCE_SESSION: 'ATTENDANCE',
  GRADE_SCHEME: 'GRADE_SCHEMES',
  GRADE_ITEM: 'GRADE_SCHEMES',
  COURSE_GRADE_SCHEME: 'GRADE_SCHEMES',
  ROLE: 'AUTHORIZATION',
  PERMISSION: 'AUTHORIZATION',
  BULK_IMPORT: 'USERS',
  USER_ROLE: 'AUTHORIZATION',
  ROLE_PERMISSION: 'AUTHORIZATION',
  USER_SESSION: 'USERS',
  PASSWORD_RECOVERY: 'USERS',
  USER: 'USERS',
  ENROLLMENT: 'ENROLLMENTS',
  ACTIVITY: 'ACTIVITIES',
} as const;
const actions = ['CREATE', 'UPDATE', 'DELETE', 'REFERENCE', 'RESULT'] as const;
const outcomes = ['CONFIRMED', 'REJECTED', 'FAILED', 'PARTIAL'] as const;
const roles = [
  'SUPERADMIN',
  'ADMIN',
  'STUDENT',
  'ASSISTANT',
  'TEACHER',
  'DIRECTOR',
  'DEAN',
] as const;
const executors = ['USER_IMPORT_WORKER', 'ADMIN_CLI'] as const;
const sources = ['HTTP', 'WORKER', 'CLI', 'INTERNAL'] as const;
const resultCodes = ['VALIDATION', 'FORBIDDEN', 'CONFLICT', 'PROCESSING_ERROR'] as const;

type Actor =
  | {
      type: 'USER';
      id: number;
      role?: (typeof roles)[number];
      executorId?: (typeof executors)[number];
    }
  | { type: 'SERVICE'; executorId: (typeof executors)[number] }
  | { type: 'UNKNOWN' };

const contextKeys = [
  'facultyId',
  'careerId',
  'courseId',
  'semesterId',
  'group',
  'enrollmentId',
  'attendanceSessionId',
] as const;

export type AuditContext = Partial<Record<(typeof contextKeys)[number], number>>;
export type AuditMetadata = {
  assistantEnrollmentId?: number;
  reasonCode?: (typeof resultCodes)[number];
  processedCount?: number;
  failedCount?: number;
  importType?: RuleInput['importType'];
  batchFirstRow?: number;
  addedIds?: number[];
  removedIds?: number[];
};
export type AuditProjection = Record<
  string,
  string | number | boolean | number[] | NormalizedAuditCriterion[] | null
>;
export type AuditEvent = {
  [E in EntityType]: {
    entityType: E;
    entityId: number | string;
    actor: Actor;
    action: (typeof actions)[number];
    outcome: (typeof outcomes)[number];
    origin: (typeof sources)[number];
    context?: AuditContext;
    requestId?: string;
    correlationId?: string;
    operationId?: string;
    idempotencyKey: string;
    before: Projection<E> | null;
    after: Projection<E> | null;
    metadata?: AuditMetadata;
    attendanceAuditEventId?: number;
  };
}[EntityType];

function invalid(field: string): never {
  // Deliberately exclude caller-supplied values and unknown property names from errors.
  throw new TypeError(`Invalid audit event field: ${field}`);
}

function object(value: unknown, keys: readonly string[], field: string): Record<string, unknown> {
  if (
    typeof value !== 'object' ||
    value === null ||
    Object.getPrototypeOf(value) !== Object.prototype
  )
    invalid(field);
  const ownKeys = Reflect.ownKeys(value);
  if (
    ownKeys.length > keys.length ||
    ownKeys.some(
      (key) =>
        typeof key !== 'string' ||
        !keys.includes(key) ||
        !Object.hasOwn(Object.getOwnPropertyDescriptor(value, key)!, 'value'),
    )
  )
    invalid(field);
  return value as Record<string, unknown>;
}

function option<T extends string>(value: unknown, options: readonly T[], field: string): T {
  if (typeof value !== 'string' || !options.includes(value as T)) invalid(field);
  return value as T;
}

function integer(value: unknown, field: string, min = 1): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > 2147483647)
    invalid(field);
  return value;
}

function uuid(value: unknown, field: string): string {
  if (
    typeof value !== 'string' ||
    value.length !== 36 ||
    !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)
  )
    invalid(field);
  return value.toLowerCase();
}

function optionalUuid(value: unknown, field: string) {
  return value === undefined ? null : uuid(value, field);
}

function decimal(value: unknown, field: string): string {
  const text = typeof value === 'number' && Number.isFinite(value) ? String(value) : value;
  if (typeof text !== 'string' || text.length > 32 || !/^-?\d{1,15}(?:\.\d{1,10})?$/.test(text))
    invalid(field);
  const [whole, fraction = ''] = text.replace(/^-/, '').split('.');
  const integral = whole.replace(/^0+(?=\d)/, '');
  const scale = fraction.replace(/0+$/, '');
  const sign = text.startsWith('-') && (integral !== '0' || scale) ? '-' : '';
  return sign + integral + (scale ? '.' + scale : '');
}

function date(value: unknown, field: string): string {
  if (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)
  ) {
    const day = new Date(value.slice(0, 10));
    if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== value.slice(0, 10))
      invalid(field);
    value = new Date(value);
  }
  if (!(value instanceof Date) || !Number.isFinite(value.getTime())) invalid(field);
  return value.toISOString();
}

function criterionWeight(value: unknown, field: string) {
  // PostgreSQL stores permission weights as double precision.
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1)
    invalid(field);
  return String(value);
}

function projectValue(value: unknown, rule: Rule, field: string) {
  if (value === null) return null;
  switch (rule) {
    case 'catalogName':
      if (typeof value !== 'string' || value.length > 512) invalid(field);
      return value;
    case 'digest':
      if (typeof value !== 'string' || !/^[a-f0-9]{64}$/.test(value)) invalid(field);
      return value;
    case 'calendarDay':
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) invalid(field);
      return date(value + 'T00:00:00Z', field).slice(0, 10);
    case 'criteria': {
      if (!Array.isArray(value) || value.length > 512) invalid(field);
      const criteria = Array.from(value, (entry: unknown): NormalizedAuditCriterion => {
        const row = object(
          entry,
          ['detailId', 'itemId', 'percentage', 'permissionWeight', 'order', 'isActive'],
          field,
        );
        if (typeof row.isActive !== 'boolean') invalid(field);
        return {
          detailId: integer(row.detailId, field),
          itemId: integer(row.itemId, field),
          percentage: integer(row.percentage, field, 0),
          permissionWeight: criterionWeight(row.permissionWeight, field),
          order: integer(row.order, field, 0),
          isActive: row.isActive,
        };
      });
      return criteria.sort((a, b) => a.order - b.order || a.detailId - b.detailId);
    }
    case 'id':
      return integer(value, field);
    case 'importStatus':
      return option(
        value,
        ['COMPLETED', 'COMPLETED_WITH_ERRORS', 'FAILED', 'BATCH_COMMITTED'],
        field,
      );
    case 'importType':
      return option(value, ['USER_IMPORT', 'ENROLLMENT_IMPORT', 'CAREER_STUDENT_IMPORT'], field);
    case 'privilegeScope':
      return option(value, ['ROLE', 'PERMISSION'], field);
    case 'academicRole':
      return option(value, ['STUDENT', 'ASSISTANT', 'TEACHER', 'DIRECTOR', 'DEAN'], field);
    case 'count':
    case 'group':
      return integer(value, field, 0);
    case 'decimal':
      return decimal(value, field);
    case 'date':
      return date(value, field);
    case 'boolean':
      if (typeof value !== 'boolean') invalid(field);
      return value;
    case 'sessionState':
      return option(value, ['DRAFT', 'SCHEDULED', 'OPEN', 'CLOSED', 'CANCELLED'], field);
    case 'attendanceStatus':
      return option(value, ['PRESENT', 'ABSENT', 'EXCUSED'], field);
    case 'method':
      return option(value, ['MANUAL', 'QR', 'GEOLOCATION', 'GEOLOCATION_QR'], field);
    case 'reasonCode':
      return option(value, ['CORRECTION', 'EXCUSED'], field);
    case 'label':
      return option(value, ['', 'DRAFT', 'PUBLISHED'], field);
    case 'idList':
    case 'idSet': {
      if (!Array.isArray(value) || value.length > 512) invalid(field);
      const ids = Array.from(value, (id: unknown) => integer(id, field));
      return rule === 'idSet' ? [...new Set(ids)].sort((a, b) => a - b) : ids;
    }
  }
}

export function projectAuditState(entity: EntityType, value: unknown): AuditProjection | null {
  if (value === null) return null;
  const rules: Readonly<Record<string, Rule>> = fields[entity];
  const state = object(value, Object.keys(rules), 'projection');
  const projected: AuditProjection = {};
  for (const [key, rule] of Object.entries(rules)) {
    if (Object.hasOwn(state, key)) projected[key] = projectValue(state[key], rule, key);
  }
  return projected;
}

export function sameAuditState(before: AuditProjection | null, after: AuditProjection | null) {
  return isDeepStrictEqual(before, after);
}

export function normalizeAuditEvent(event: AuditEvent) {
  object(
    event,
    [
      'entityType',
      'entityId',
      'actor',
      'action',
      'outcome',
      'origin',
      'context',
      'requestId',
      'correlationId',
      'operationId',
      'idempotencyKey',
      'before',
      'after',
      'metadata',
      'attendanceAuditEventId',
    ],
    'event',
  );
  const entityType = option(event.entityType, Object.keys(fields) as EntityType[], 'entityType');
  const action = option(event.action, actions, 'action');
  const outcome = option(event.outcome, outcomes, 'outcome');
  const origin = option(event.origin, sources, 'origin');
  const actor = object(event.actor, ['type', 'id', 'role', 'executorId'], 'actor');
  const actorType = option(actor.type, ['USER', 'SERVICE', 'UNKNOWN'] as const, 'actor.type');
  if (
    (actorType !== 'USER' && ('id' in actor || 'role' in actor)) ||
    (actorType === 'UNKNOWN' && 'executorId' in actor) ||
    (actorType === 'UNKNOWN' && outcome === 'CONFIRMED')
  )
    invalid('actor');
  const actorId = actorType === 'USER' ? integer(actor.id, 'actor.id') : null;
  const actorRole = 'role' in actor ? option(actor.role, roles, 'actor.role') : null;
  const executorId =
    actorType === 'SERVICE' || 'executorId' in actor
      ? option(actor.executorId, executors, 'actor.executorId')
      : null;
  const rawContext =
    event.context === undefined ? {} : object(event.context, contextKeys, 'context');
  const context: AuditContext = {};
  for (const key of contextKeys) {
    if (Object.hasOwn(rawContext, key))
      context[key] = integer(rawContext[key], key, key === 'group' ? 0 : 1);
  }
  const metadata: AuditMetadata = {};
  if (event.metadata !== undefined) {
    const keys = ['reasonCode', 'processedCount', 'failedCount'];
    if (
      entityType === 'GRADE' ||
      entityType === 'ATTENDANCE' ||
      entityType === 'ATTENDANCE_SESSION'
    )
      keys.push('assistantEnrollmentId');
    if (entityType === 'USER_ROLE' || entityType === 'ROLE_PERMISSION' || entityType === 'ROLE')
      keys.push('addedIds', 'removedIds');
    if (
      ['BULK_IMPORT', 'USER', 'ENROLLMENT'].includes(entityType) &&
      event.operationId !== undefined
    )
      keys.push('importType', 'batchFirstRow');
    const raw = object(event.metadata, keys, 'metadata');
    if ('batchFirstRow' in raw)
      metadata.batchFirstRow = integer(raw.batchFirstRow, 'batchFirstRow');
    if ('importType' in raw)
      metadata.importType = option(
        raw.importType,
        ['USER_IMPORT', 'ENROLLMENT_IMPORT', 'CAREER_STUDENT_IMPORT'] as const,
        'importType',
      );
    for (const field of ['addedIds', 'removedIds'] as const) {
      if (field in raw) {
        const value = raw[field];
        if (!Array.isArray(value) || value.length > 512) invalid(field);
        metadata[field] = [...new Set(Array.from(value, (id: unknown) => integer(id, field)))].sort(
          (a, b) => a - b,
        );
      }
    }
    if ('assistantEnrollmentId' in raw)
      metadata.assistantEnrollmentId = integer(raw.assistantEnrollmentId, 'assistantEnrollmentId');
    if ('reasonCode' in raw)
      metadata.reasonCode = option(raw.reasonCode, resultCodes, 'metadata.reasonCode');
    if ('processedCount' in raw)
      metadata.processedCount = integer(raw.processedCount, 'metadata.processedCount', 0);
    if ('failedCount' in raw)
      metadata.failedCount = integer(raw.failedCount, 'metadata.failedCount', 0);
  }
  const before = projectAuditState(entityType, event.before);
  const after = projectAuditState(entityType, event.after);
  const attendanceAuditEventId =
    event.attendanceAuditEventId === undefined
      ? null
      : integer(event.attendanceAuditEventId, 'attendanceAuditEventId');
  if (action === 'REFERENCE' && (entityType !== 'ATTENDANCE' || !attendanceAuditEventId))
    invalid('attendanceAuditEventId');
  if (action !== 'REFERENCE' && attendanceAuditEventId !== null) invalid('attendanceAuditEventId');
  if ((action === 'RESULT') === (outcome === 'CONFIRMED')) invalid('outcome');
  if (
    (action === 'CREATE' && (before !== null || after === null)) ||
    (action === 'DELETE' && (before === null || after !== null)) ||
    (action === 'UPDATE' && (before === null || after === null)) ||
    ((action === 'REFERENCE' || action === 'RESULT') && (before !== null || after !== null))
  )
    invalid('before/after');

  if (
    Buffer.byteLength(JSON.stringify({ before, after, metadata })) >
    (entityType === 'GRADE_SCHEME' ? 131072 : 8192)
  )
    invalid('payload size');
  return {
    schemaVersion: 1,
    module: modules[entityType],
    entityType,
    entityId:
      typeof event.entityId === 'string'
        ? uuid(event.entityId, 'entityId')
        : String(integer(event.entityId, 'entityId')),
    action,
    outcome,
    origin,
    actorType,
    actorId,
    actorRole,
    executorId,
    facultyId: context.facultyId ?? null,
    careerId: context.careerId ?? null,
    courseId: context.courseId ?? null,
    semesterId: context.semesterId ?? null,
    group: context.group ?? null,
    enrollmentId: context.enrollmentId ?? null,
    attendanceSessionId: context.attendanceSessionId ?? null,
    requestId: optionalUuid(event.requestId, 'requestId'),
    correlationId: optionalUuid(event.correlationId, 'correlationId'),
    operationId: optionalUuid(event.operationId, 'operationId'),
    idempotencyKey: uuid(event.idempotencyKey, 'idempotencyKey'),
    before,
    after,
    metadata,
    attendanceAuditEventId,
  };
}

export const auditQueryCatalog = {
  modules: [...new Set(Object.values(modules))],
  actions,
  outcomes,
  entities: Object.keys(fields),
};

export function publicAuditState(version: number, entity: string, value: AuditProjection | null) {
  if (version !== 1 || !Object.hasOwn(fields, entity) || value === null) return null;
  const rules: Readonly<Record<string, Rule>> = fields[entity as EntityType];
  const result: AuditProjection = {};
  try {
    for (const [key, rule] of Object.entries(rules)) {
      if (rule === 'digest' || !Object.hasOwn(value, key)) continue;
      let field: unknown = value[key];
      if (rule === 'criteria' && Array.isArray(field)) {
        field = field.map((item: unknown) => {
          const entry = object(
            item,
            ['detailId', 'itemId', 'percentage', 'permissionWeight', 'order', 'isActive'],
            key,
          );
          const weight = entry.permissionWeight;
          if (
            typeof weight !== 'string' ||
            (!/^(?:0|1)(?:\.\d+)?(?:e-\d+)?$/i.test(weight) &&
              !/^[1-9](?:\.\d+)?e-\d+$/i.test(weight))
          )
            invalid(key);
          return { ...entry, permissionWeight: Number(weight) };
        });
      }
      result[key] = projectValue(field, rule, key);
    }
    return result;
  } catch {
    return null;
  }
}
