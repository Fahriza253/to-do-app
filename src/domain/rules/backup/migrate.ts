import { CURRENT_SCHEMA_VERSION } from '../../entities/index.ts';
import { isPlainRecord, type ExportPayload, type FullAppData } from './types.ts';

/**
 * Backup payload serialization and forward schema migrations.
 * Ref: PRODUCT.md FR-DAT-01, FR-DAT-06, Appendix A.
 */

export function createExportPayload(
  data: FullAppData,
  exportedAt: string,
): ExportPayload {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt,
    settings: {
      locale: data.settings.locale,
      theme: data.settings.theme,
    },
    groups: data.groups,
    lists: data.lists,
    tasks: data.tasks,
    steps: data.steps,
  };
}

function migrateV0ToV1(raw: Record<string, unknown>): Record<string, unknown> {
  const rawSettings = raw['settings'];
  const settings =
    rawSettings === undefined
      ? { locale: 'en', theme: 'system' }
      : isPlainRecord(rawSettings)
        ? {
            locale: rawSettings['locale'] ?? 'en',
            theme: rawSettings['theme'] ?? 'system',
          }
        : rawSettings;

  const groups = Array.isArray(raw['groups'])
    ? raw['groups'].map((g) =>
        isPlainRecord(g)
          ? {
              ...g,
              deletedAt: g['deletedAt'] === undefined ? null : g['deletedAt'],
              deletionBatchId:
                g['deletionBatchId'] === undefined ? null : g['deletionBatchId'],
            }
          : g,
      )
    : raw['groups'];

  const lists = Array.isArray(raw['lists'])
    ? raw['lists'].map((l) =>
        isPlainRecord(l)
          ? {
              ...l,
              groupId: l['groupId'] === undefined ? null : l['groupId'],
              deletedAt: l['deletedAt'] === undefined ? null : l['deletedAt'],
              deletionBatchId:
                l['deletionBatchId'] === undefined ? null : l['deletionBatchId'],
            }
          : l,
      )
    : raw['lists'];

  const tasks = Array.isArray(raw['tasks'])
    ? raw['tasks'].map((t) =>
        isPlainRecord(t)
          ? {
              ...t,
              listId: t['listId'] === undefined ? null : t['listId'],
              completedAt: t['completedAt'] === undefined ? null : t['completedAt'],
              note: t['note'] === undefined ? '' : t['note'],
              dueDate: t['dueDate'] === undefined ? null : t['dueDate'],
              dueTime: t['dueTime'] === undefined ? null : t['dueTime'],
              reminderAt: t['reminderAt'] === undefined ? null : t['reminderAt'],
              reminderFiredAt:
                t['reminderFiredAt'] === undefined ? null : t['reminderFiredAt'],
              deletedAt: t['deletedAt'] === undefined ? null : t['deletedAt'],
              deletionBatchId:
                t['deletionBatchId'] === undefined ? null : t['deletionBatchId'],
            }
          : t,
      )
    : raw['tasks'];

  return {
    ...raw,
    schemaVersion: 1,
    settings,
    groups,
    lists,
    tasks,
  };
}

/**
 * Migrates older schema versions forward before validation.
 * Ref: PRODUCT.md FR-DAT-06.
 */
export function migrateRawPayload(
  raw: Record<string, unknown>,
  schemaVersion: number,
): Record<string, unknown> {
  let current = raw;
  let version = schemaVersion;

  if (version === 0) {
    current = migrateV0ToV1(current);
    version = 1;
  }

  if (version === CURRENT_SCHEMA_VERSION) {
    return current;
  }
  return {
    ...current,
    schemaVersion: CURRENT_SCHEMA_VERSION,
  };
}
