import type { Group, List, Task } from '../../entities/index.ts';
import { appendPosition } from '../ordering.ts';
import type { DomainCollectionState, RestorePlan } from './types.ts';

/**
 * Restores an item from Trash along with all entities sharing its deletionBatchId.
 * Detaches restored lists/tasks to root/standalone when their parent remains deleted.
 * Ref: PRODUCT.md BR-04, AC-04, AC-05.
 */

export function planRestore(
  targetType: 'group' | 'list' | 'task',
  targetId: string,
  state: DomainCollectionState,
  nowIso: string,
): RestorePlan | null {
  let batchId: string | null = null;
  let found = false;

  if (targetType === 'group') {
    const g = state.groups.find((item) => item.id === targetId && item.deletedAt !== null);
    if (g) {
      found = true;
      batchId = g.deletionBatchId;
    }
  } else if (targetType === 'list') {
    const l = state.lists.find((item) => item.id === targetId && item.deletedAt !== null);
    if (l) {
      found = true;
      batchId = l.deletionBatchId;
    }
  } else {
    const t = state.tasks.find((item) => item.id === targetId && item.deletedAt !== null);
    if (t) {
      found = true;
      batchId = t.deletionBatchId;
    }
  }

  if (!found) return null;

  const groupsToRestore =
    batchId !== null
      ? state.groups.filter((g) => g.deletedAt !== null && g.deletionBatchId === batchId)
      : targetType === 'group'
        ? state.groups.filter((g) => g.id === targetId && g.deletedAt !== null)
        : [];

  const listsToRestore =
    batchId !== null
      ? state.lists.filter((l) => l.deletedAt !== null && l.deletionBatchId === batchId)
      : targetType === 'list'
        ? state.lists.filter((l) => l.id === targetId && l.deletedAt !== null)
        : [];

  const tasksToRestore =
    batchId !== null
      ? state.tasks.filter((t) => t.deletedAt !== null && t.deletionBatchId === batchId)
      : targetType === 'task'
        ? state.tasks.filter((t) => t.id === targetId && t.deletedAt !== null)
        : [];

  const activeGroupIds = new Set(
    state.groups.filter((g) => g.deletedAt === null).map((g) => g.id),
  );
  for (const g of groupsToRestore) {
    activeGroupIds.add(g.id);
  }

  const activeListIds = new Set(
    state.lists.filter((l) => l.deletedAt === null).map((l) => l.id),
  );
  for (const l of listsToRestore) {
    activeListIds.add(l.id);
  }

  let detachedToRoot = false;
  let detachedKind: 'list' | 'task' | null = null;

  const rootPositions: number[] = [
    ...state.groups.filter((g) => g.deletedAt === null).map((g) => g.position),
    ...state.lists
      .filter((l) => l.deletedAt === null && l.groupId === null)
      .map((l) => l.position),
  ];

  const updatedGroups: Group[] = groupsToRestore.map((g) => {
    const nextPos = appendPosition(rootPositions);
    rootPositions.push(nextPos);
    return {
      ...g,
      position: nextPos,
      deletedAt: null,
      deletionBatchId: null,
      updatedAt: nowIso,
    };
  });

  const listPositionsByGroup = new Map<string, number[]>();
  const getListPositions = (gId: string | null): number[] => {
    if (gId === null) return rootPositions;
    let arr = listPositionsByGroup.get(gId);
    if (!arr) {
      arr = state.lists
        .filter((l) => l.deletedAt === null && l.groupId === gId)
        .map((l) => l.position);
      listPositionsByGroup.set(gId, arr);
    }
    return arr;
  };

  const updatedLists: List[] = listsToRestore.map((l) => {
    let nextGroupId = l.groupId;
    if (nextGroupId !== null && !activeGroupIds.has(nextGroupId)) {
      nextGroupId = null;
      detachedToRoot = true;
      if (detachedKind === null) detachedKind = 'list';
    }
    const pool = getListPositions(nextGroupId);
    const nextPos = appendPosition(pool);
    pool.push(nextPos);
    return {
      ...l,
      groupId: nextGroupId,
      position: nextPos,
      deletedAt: null,
      deletionBatchId: null,
      updatedAt: nowIso,
    };
  });

  const taskPositionsByList = new Map<string, number[]>();
  const getTaskPositions = (lId: string | null): number[] => {
    const key = lId ?? '__standalone__';
    let arr = taskPositionsByList.get(key);
    if (!arr) {
      arr = state.tasks
        .filter((t) => t.deletedAt === null && t.listId === lId)
        .map((t) => t.position);
      taskPositionsByList.set(key, arr);
    }
    return arr;
  };

  const updatedTasks: Task[] = tasksToRestore.map((t) => {
    let nextListId = t.listId;
    if (nextListId !== null && !activeListIds.has(nextListId)) {
      nextListId = null;
      detachedToRoot = true;
      if (detachedKind === null) detachedKind = 'task';
    }
    const pool = getTaskPositions(nextListId);
    const nextPos = appendPosition(pool);
    pool.push(nextPos);
    return {
      ...t,
      listId: nextListId,
      position: nextPos,
      deletedAt: null,
      deletionBatchId: null,
      updatedAt: nowIso,
    };
  });

  return {
    updatedGroups,
    updatedLists,
    updatedTasks,
    detachedToRoot,
    detachedKind,
    restoredTaskIds: updatedTasks.map((t) => t.id),
  };
}
