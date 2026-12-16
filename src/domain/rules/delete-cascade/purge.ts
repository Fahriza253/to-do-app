import { addDaysUtc, compareIsoInstants } from '../../datetime/index.ts';
import {
  TRASH_RETENTION_DAYS,
  type DomainCollectionState,
  type PurgePlan,
} from './types.ts';

/**
 * Permanent Trash purge planning (single-item, empty-trash, and 30-day auto-purge).
 * Ref: PRODUCT.md BR-05, FR-TRS-04, FR-TRS-05.
 */

function collectCascadePurge(
  seedGroupIds: ReadonlySet<string>,
  seedListIds: ReadonlySet<string>,
  seedTaskIds: ReadonlySet<string>,
  state: DomainCollectionState,
): PurgePlan {
  const groupIds = new Set<string>(seedGroupIds);
  const listIds = new Set<string>(seedListIds);
  const taskIds = new Set<string>(seedTaskIds);

  for (const list of state.lists) {
    if (list.groupId !== null && groupIds.has(list.groupId)) {
      listIds.add(list.id);
    }
  }

  for (const task of state.tasks) {
    if (task.listId !== null && listIds.has(task.listId)) {
      taskIds.add(task.id);
    }
  }

  const stepIds: string[] = [];
  for (const step of state.steps) {
    if (taskIds.has(step.taskId)) {
      stepIds.push(step.id);
    }
  }

  return {
    groupIds: Array.from(groupIds),
    listIds: Array.from(listIds),
    taskIds: Array.from(taskIds),
    stepIds,
  };
}

export function planSingleItemPurge(
  targetType: 'group' | 'list' | 'task',
  targetId: string,
  state: DomainCollectionState,
): PurgePlan | null {
  if (targetType === 'group') {
    const exists = state.groups.some((g) => g.id === targetId && g.deletedAt !== null);
    if (!exists) return null;
    return collectCascadePurge(new Set([targetId]), new Set(), new Set(), state);
  }
  if (targetType === 'list') {
    const exists = state.lists.some((l) => l.id === targetId && l.deletedAt !== null);
    if (!exists) return null;
    return collectCascadePurge(new Set(), new Set([targetId]), new Set(), state);
  }
  const exists = state.tasks.some((t) => t.id === targetId && t.deletedAt !== null);
  if (!exists) return null;
  return collectCascadePurge(new Set(), new Set(), new Set([targetId]), state);
}

export function planEmptyTrash(state: DomainCollectionState): PurgePlan {
  const deletedGroups = new Set(
    state.groups.filter((g) => g.deletedAt !== null).map((g) => g.id),
  );
  const deletedLists = new Set(
    state.lists.filter((l) => l.deletedAt !== null).map((l) => l.id),
  );
  const deletedTasks = new Set(
    state.tasks.filter((t) => t.deletedAt !== null).map((t) => t.id),
  );
  return collectCascadePurge(deletedGroups, deletedLists, deletedTasks, state);
}

export function planExpiredTrashPurge(
  state: DomainCollectionState,
  nowIso: string,
): PurgePlan {
  const cutoffIso = addDaysUtc(nowIso, -TRASH_RETENTION_DAYS);

  const expiredGroupIds = new Set(
    state.groups
      .filter((g) => g.deletedAt !== null && compareIsoInstants(g.deletedAt, cutoffIso) <= 0)
      .map((g) => g.id),
  );
  const expiredListIds = new Set(
    state.lists
      .filter((l) => l.deletedAt !== null && compareIsoInstants(l.deletedAt, cutoffIso) <= 0)
      .map((l) => l.id),
  );
  const expiredTaskIds = new Set(
    state.tasks
      .filter((t) => t.deletedAt !== null && compareIsoInstants(t.deletedAt, cutoffIso) <= 0)
      .map((t) => t.id),
  );

  return collectCascadePurge(expiredGroupIds, expiredListIds, expiredTaskIds, state);
}
