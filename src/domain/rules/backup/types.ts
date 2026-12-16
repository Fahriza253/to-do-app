import { formatEpochMsAsUtcIso, parseIsoToEpochMs } from '../../datetime/index.ts';
import type {
  Group,
  List,
  Locale,
  Settings,
  Step,
  Task,
  ThemeMode,
} from '../../entities/index.ts';
import type { DomainCollectionState } from '../delete-cascade/index.ts';

/**
 * Backup export, validation, migration, and merge types and shared field helpers.
 * Ref: PRODUCT.md FR-DAT-01 to FR-DAT-06, Appendix A.
 */

export interface ExportSettings {
  readonly locale: Locale;
  readonly theme: ThemeMode;
}

export interface ExportPayload {
  readonly schemaVersion: number;
  readonly exportedAt: string;
  readonly settings: ExportSettings;
  readonly groups: readonly Group[];
  readonly lists: readonly List[];
  readonly tasks: readonly Task[];
  readonly steps: readonly Step[];
}

export type BackupProblemReason =
  | 'ROOT_NOT_OBJECT'
  | 'INVALID_SCHEMA_VERSION'
  | 'NEWER_SCHEMA_VERSION'
  | 'INVALID_EXPORTED_AT'
  | 'INVALID_COLLECTION'
  | 'INVALID_SETTINGS'
  | 'INVALID_SETTINGS_LOCALE'
  | 'INVALID_SETTINGS_THEME'
  | 'ENTITY_NOT_OBJECT'
  | 'INVALID_ENTITY_ID'
  | 'DUPLICATE_ENTITY_ID'
  | 'INVALID_CONTAINER_NAME'
  | 'INVALID_POSITION'
  | 'INVALID_REFERENCE_FIELD'
  | 'INVALID_TITLE'
  | 'INVALID_BOOLEAN_FIELD'
  | 'INVALID_TIMESTAMP_FIELD'
  | 'INVALID_AUDIT_FIELD'
  | 'INVALID_NOTE'
  | 'INVALID_DUE_DATE_TYPE'
  | 'INVALID_DUE_TIME_TYPE'
  | 'INVALID_DUE_DATE_TIME'
  | 'INCONSISTENT_COMPLETION'
  | 'MISSING_PARENT_REFERENCE'
  | 'ACTIVE_CHILD_DELETED_PARENT'
  | 'MERGED_ACTIVE_CHILD_DELETED_PARENT';

export interface BackupProblem {
  readonly path: string;
  readonly code:
    | 'INVALID_JSON'
    | 'INVALID_STRUCTURE'
    | 'NEWER_SCHEMA_VERSION'
    | 'INVALID_FIELD'
    | 'DUPLICATE_ID'
    | 'BROKEN_REFERENCE'
    | 'ACTIVE_CHILD_DELETED_PARENT'
    | 'INVARIANT_VIOLATION';
  readonly reason: BackupProblemReason;
  readonly params?: Readonly<Record<string, string | number>>;
  readonly detail: string;
}

export interface FullAppData extends DomainCollectionState {
  readonly settings: Settings;
}

export interface SoftDeleteAuditFields {
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
  readonly deletionBatchId: string | null;
}

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function normalizeIsoUtc(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const epochMs = parseIsoToEpochMs(value);
  return epochMs === null ? null : formatEpochMsAsUtcIso(epochMs);
}

export function validateSoftDeleteAuditFields(
  item: Record<string, unknown>,
  path: string,
  entity: 'group' | 'list' | 'task',
  entityId: string,
  label: string,
  problems: BackupProblem[],
): SoftDeleteAuditFields | null {
  const createdAtRaw = item['createdAt'];
  const updatedAtRaw = item['updatedAt'];
  const deletedAtRaw = item['deletedAt'];
  const deletionBatchId = item['deletionBatchId'];

  const createdAt = normalizeIsoUtc(createdAtRaw);
  if (createdAt === null) {
    problems.push({
      path: `${path}.createdAt`,
      code: 'INVALID_FIELD',
      reason: 'INVALID_AUDIT_FIELD',
      params: { entity, id: entityId, field: 'createdAt' },
      detail: `${label} createdAt must be ISO UTC.`,
    });
  }
  const updatedAt = normalizeIsoUtc(updatedAtRaw);
  if (updatedAt === null) {
    problems.push({
      path: `${path}.updatedAt`,
      code: 'INVALID_FIELD',
      reason: 'INVALID_AUDIT_FIELD',
      params: { entity, id: entityId, field: 'updatedAt' },
      detail: `${label} updatedAt must be ISO UTC.`,
    });
  }
  const normalizedDeletedAt =
    deletedAtRaw === null ? null : normalizeIsoUtc(deletedAtRaw);
  const validDeletedAt = deletedAtRaw === null || normalizedDeletedAt !== null;
  if (!validDeletedAt) {
    problems.push({
      path: `${path}.deletedAt`,
      code: 'INVALID_FIELD',
      reason: 'INVALID_AUDIT_FIELD',
      params: { entity, id: entityId, field: 'deletedAt' },
      detail: `${label} deletedAt must be null or ISO UTC.`,
    });
  }
  const validBatchId = isNullableString(deletionBatchId);
  if (!validBatchId) {
    problems.push({
      path: `${path}.deletionBatchId`,
      code: 'INVALID_FIELD',
      reason: 'INVALID_AUDIT_FIELD',
      params: { entity, id: entityId, field: 'deletionBatchId' },
      detail: `${label} deletionBatchId must be null or string.`,
    });
  }

  if (createdAt === null || updatedAt === null || !validDeletedAt || !validBatchId) {
    return null;
  }

  return {
    createdAt,
    updatedAt,
    deletedAt: normalizedDeletedAt,
    deletionBatchId,
  };
}
