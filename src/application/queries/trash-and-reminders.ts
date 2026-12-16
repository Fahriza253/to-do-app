import {
  computeDueDatePresetsFromParts,
  getReminderPresets,
  isReminderMissed,
  type Group,
  type List,
  type Task,
} from '../../domain/index.ts';
import type { AppSnapshot, Clock } from '../ports/index.ts';
import type { MissedReminderItem, SchedulePresets, TrashEntry } from './types.ts';

/**
 * Trash aggregation, missed-reminder projection, and schedule presets.
 * Ref: PRODUCT.md FR-TRS-02, FR-REM-01..06, AC-07, AC-08.
 */

export function projectTrashEntries(
  groups: readonly Group[],
  lists: readonly List[],
  tasks: readonly Task[],
): readonly TrashEntry[] {
  const deletedGroups = groups.filter((g) => g.deletedAt !== null);
  const deletedLists = lists.filter((l) => l.deletedAt !== null);
  const deletedTasks = tasks.filter((t) => t.deletedAt !== null);

  if (
    deletedGroups.length === 0 &&
    deletedLists.length === 0 &&
    deletedTasks.length === 0
  ) {
    return [];
  }

  const listsByBatch = new Map<string, List[]>();
  for (const l of deletedLists) {
    if (l.deletionBatchId === null) continue;
    const bucket = listsByBatch.get(l.deletionBatchId) ?? [];
    bucket.push(l);
    listsByBatch.set(l.deletionBatchId, bucket);
  }

  const tasksByBatch = new Map<string, Task[]>();
  for (const t of deletedTasks) {
    if (t.deletionBatchId === null) continue;
    const bucket = tasksByBatch.get(t.deletionBatchId) ?? [];
    bucket.push(t);
    tasksByBatch.set(t.deletionBatchId, bucket);
  }

  const entries: TrashEntry[] = [];
  const consumedListIds = new Set<string>();
  const consumedTaskIds = new Set<string>();

  for (const g of deletedGroups) {
    const batchLists =
      g.deletionBatchId !== null ? (listsByBatch.get(g.deletionBatchId) ?? []) : [];
    const batchTasks =
      g.deletionBatchId !== null ? (tasksByBatch.get(g.deletionBatchId) ?? []) : [];
    for (const l of batchLists) consumedListIds.add(l.id);
    for (const t of batchTasks) consumedTaskIds.add(t.id);

    entries.push({
      id: g.id,
      kind: 'group',
      name: g.name,
      deletedAt: g.deletedAt!,
      childListCount: batchLists.length,
      childTaskCount: batchTasks.length,
    });
  }

  for (const l of deletedLists) {
    if (consumedListIds.has(l.id)) continue;
    const batchTasks =
      l.deletionBatchId !== null ? (tasksByBatch.get(l.deletionBatchId) ?? []) : [];
    for (const t of batchTasks) consumedTaskIds.add(t.id);

    entries.push({
      id: l.id,
      kind: 'list',
      name: l.name,
      deletedAt: l.deletedAt!,
      childListCount: 0,
      childTaskCount: batchTasks.length,
    });
  }

  for (const t of deletedTasks) {
    if (consumedTaskIds.has(t.id)) continue;
    entries.push({
      id: t.id,
      kind: 'task',
      name: t.title,
      deletedAt: t.deletedAt!,
      childListCount: 0,
      childTaskCount: 0,
    });
  }

  entries.sort((a, b) =>
    a.deletedAt > b.deletedAt ? -1 : a.deletedAt < b.deletedAt ? 1 : 0,
  );
  return entries;
}

export function getTrashEntries(snapshot: AppSnapshot): readonly TrashEntry[] {
  return projectTrashEntries(snapshot.groups, snapshot.lists, snapshot.tasks);
}

export function projectMissedReminders(
  tasks: readonly Task[],
  clock: Clock,
): readonly MissedReminderItem[] {
  const nowIso = clock.now();
  const missed = tasks
    .filter((t) => isReminderMissed(t, nowIso))
    .sort((a, b) =>
      (a.reminderAt ?? '') < (b.reminderAt ?? '')
        ? -1
        : (a.reminderAt ?? '') > (b.reminderAt ?? '')
          ? 1
          : 0,
    );

  return missed.map((task) => ({
    task,
    reminderLocalDate:
      task.reminderAt !== null ? clock.toLocalParts(task.reminderAt).date : null,
  }));
}

/**
 * Legacy synchronous missed-reminder projection kept temporarily until Ticket 06
 * switches AppServices and UI components to MissedReminderItem[].
 */
export function getMissedReminders(
  snapshot: AppSnapshot,
  nowIso: string,
): readonly Task[] {
  return snapshot.tasks
    .filter((t) => isReminderMissed(t, nowIso))
    .sort((a, b) =>
      (a.reminderAt ?? '') < (b.reminderAt ?? '')
        ? -1
        : (a.reminderAt ?? '') > (b.reminderAt ?? '')
          ? 1
          : 0,
    );
}

export function getSchedulePresets(clock: Clock): SchedulePresets {
  const nowIso = clock.now();
  const timeZone = clock.timeZone();
  const nowParts = clock.toLocalParts(nowIso);
  return {
    todayDate: nowParts.date,
    due: computeDueDatePresetsFromParts(nowParts),
    reminder: getReminderPresets(nowIso, timeZone, clock),
  };
}
