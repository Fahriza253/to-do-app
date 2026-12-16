import { compareIsoInstants } from '../../datetime/index.ts';
import { CURRENT_SCHEMA_VERSION } from '../../entities/index.ts';
import { err, ok, type Result } from '../../result.ts';
import type { DomainCollectionState } from '../delete-cascade/index.ts';
import { migrateRawPayload } from './migrate.ts';
import {
  isPlainRecord,
  normalizeIsoUtc,
  type BackupProblem,
  type FullAppData,
} from './types.ts';
import {
  validateGroupRecords,
  validateListRecords,
  validateSettingsRecord,
  validateStepRecords,
} from './validate-entities.ts';
import { validateMergedIntegrity, validateReferentialIntegrity } from './validate-integrity.ts';
import { validateTaskRecords } from './validate-task-records.ts';

/**
 * Backup validation orchestrator and timestamp-winning merge rules.
 * Ref: PRODUCT.md FR-DAT-04 to FR-DAT-06.
 */

function mergeEntitiesById<T extends { readonly id: string; readonly updatedAt: string }>(
  existing: readonly T[],
  incoming: readonly T[],
): readonly T[] {
  const map = new Map<string, T>();
  for (const item of existing) {
    map.set(item.id, item);
  }
  for (const item of incoming) {
    const current = map.get(item.id);
    if (!current || compareIsoInstants(item.updatedAt, current.updatedAt) >= 0) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}

export function validateAndMigrateBackup(
  rawInput: unknown,
  existingState: DomainCollectionState,
  mode: 'merge' | 'replace',
): Result<FullAppData, readonly BackupProblem[]> {
  if (!isPlainRecord(rawInput)) {
    return err([
      {
        path: '$',
        code: 'INVALID_STRUCTURE',
        reason: 'ROOT_NOT_OBJECT',
        detail: 'Root backup payload must be an object.',
      },
    ]);
  }

  const problems: BackupProblem[] = [];

  const rawSchemaVersion = rawInput['schemaVersion'];
  if (
    typeof rawSchemaVersion !== 'number' ||
    !Number.isInteger(rawSchemaVersion) ||
    rawSchemaVersion < 0
  ) {
    problems.push({
      path: '$.schemaVersion',
      code: 'INVALID_FIELD',
      reason: 'INVALID_SCHEMA_VERSION',
      detail: 'schemaVersion must be a non-negative integer.',
    });
    return err(problems);
  }

  if (rawSchemaVersion > CURRENT_SCHEMA_VERSION) {
    return err([
      {
        path: '$.schemaVersion',
        code: 'NEWER_SCHEMA_VERSION',
        reason: 'NEWER_SCHEMA_VERSION',
        params: { version: rawSchemaVersion },
        detail: `Unsupported schemaVersion ${rawSchemaVersion}.`,
      },
    ]);
  }

  const migrated = migrateRawPayload(rawInput, rawSchemaVersion);

  const normalizedExportedAt = normalizeIsoUtc(migrated['exportedAt']);
  if (normalizedExportedAt === null) {
    problems.push({
      path: '$.exportedAt',
      code: 'INVALID_FIELD',
      reason: 'INVALID_EXPORTED_AT',
      detail: 'exportedAt must be a valid ISO 8601 UTC timestamp.',
    });
  }

  const settings = validateSettingsRecord(migrated['settings'], problems);

  const rawGroups = migrated['groups'];
  const rawLists = migrated['lists'];
  const rawTasks = migrated['tasks'];
  const rawSteps = migrated['steps'];

  if (!Array.isArray(rawGroups)) {
    problems.push({
      path: '$.groups',
      code: 'INVALID_FIELD',
      reason: 'INVALID_COLLECTION',
      params: { field: 'groups' },
      detail: 'groups must be an array.',
    });
  }
  if (!Array.isArray(rawLists)) {
    problems.push({
      path: '$.lists',
      code: 'INVALID_FIELD',
      reason: 'INVALID_COLLECTION',
      params: { field: 'lists' },
      detail: 'lists must be an array.',
    });
  }
  if (!Array.isArray(rawTasks)) {
    problems.push({
      path: '$.tasks',
      code: 'INVALID_FIELD',
      reason: 'INVALID_COLLECTION',
      params: { field: 'tasks' },
      detail: 'tasks must be an array.',
    });
  }
  if (!Array.isArray(rawSteps)) {
    problems.push({
      path: '$.steps',
      code: 'INVALID_FIELD',
      reason: 'INVALID_COLLECTION',
      params: { field: 'steps' },
      detail: 'steps must be an array.',
    });
  }

  if (
    !Array.isArray(rawGroups) ||
    !Array.isArray(rawLists) ||
    !Array.isArray(rawTasks) ||
    !Array.isArray(rawSteps)
  ) {
    return err(problems);
  }

  const { groups, groupById } = validateGroupRecords(rawGroups, problems);
  const { lists, listById } = validateListRecords(rawLists, problems);
  const { tasks, taskById } = validateTaskRecords(rawTasks, problems);
  const steps = validateStepRecords(rawSteps, problems);

  validateReferentialIntegrity(
    lists,
    tasks,
    steps,
    groupById,
    listById,
    taskById,
    existingState,
    mode,
    problems,
  );

  if (problems.length === 0 && mode === 'merge') {
    const mergedGroups = mergeEntitiesById(existingState.groups, groups);
    const mergedLists = mergeEntitiesById(existingState.lists, lists);
    const mergedTasks = mergeEntitiesById(existingState.tasks, tasks);
    validateMergedIntegrity(mergedGroups, mergedLists, mergedTasks, problems);
  }

  if (problems.length > 0) {
    return err(problems);
  }

  return ok({ settings, groups, lists, tasks, steps });
}

/**
 * Merges validated backup data with existing app data (FR-DAT-04: later updatedAt wins).
 */
export function mergeBackupData(
  existing: FullAppData,
  incoming: FullAppData,
): FullAppData {
  return {
    settings: existing.settings,
    groups: mergeEntitiesById(existing.groups, incoming.groups),
    lists: mergeEntitiesById(existing.lists, incoming.lists),
    tasks: mergeEntitiesById(existing.tasks, incoming.tasks),
    steps: mergeEntitiesById(existing.steps, incoming.steps),
  };
}
