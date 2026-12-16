import type { Group, List, Task } from '../../entities/index.ts';
import type { DomainCollectionState, SoftDeletePlan } from './types.ts';

/**
 * Soft-delete cascade planning for groups, lists, and tasks.
 * Ref: PRODUCT.md BR-03, FR-GRP-03, FR-LST-05, FR-TSK-07.
 */

export function planGroupSoftDelete(
  groupId: string,
  state: DomainCollectionState,
  nowIso: string,
  batchId: string,
): SoftDeletePlan | null {
  const group = state.groups.find((g) => g.id === groupId && g.deletedAt === null);
  if (!group) return null;

  const updatedGroup: Group = {
    ...group,
    deletedAt: nowIso,
    updatedAt: nowIso,
    deletionBatchId: batchId,
  };

  // BR-03: Only active lists in this group are soft-deleted; lists already in Trash keep their earlier batch.
  const activeLists = state.lists.filter(
    (l) => l.groupId === groupId && l.deletedAt === null,
  );
  const activeListIds = new Set(activeLists.map((l) => l.id));

  const updatedLists: List[] = activeLists.map((l) => ({
    ...l,
    deletedAt: nowIso,
    updatedAt: nowIso,
    deletionBatchId: batchId,
  }));

  // BR-03: Only active tasks inside those active lists are soft-deleted.
  const activeTasks = state.tasks.filter(
    (t) => t.listId !== null && activeListIds.has(t.listId) && t.deletedAt === null,
  );

  const updatedTasks: Task[] = activeTasks.map((t) => ({
    ...t,
    deletedAt: nowIso,
    updatedAt: nowIso,
    deletionBatchId: batchId,
  }));

  return {
    updatedGroups: [updatedGroup],
    updatedLists,
    updatedTasks,
    affectedListCount: updatedLists.length,
    affectedTaskCount: updatedTasks.length,
    cancelledTaskIds: updatedTasks.map((t) => t.id),
  };
}

export function planListSoftDelete(
  listId: string,
  state: DomainCollectionState,
  nowIso: string,
  batchId: string,
): SoftDeletePlan | null {
  const list = state.lists.find((l) => l.id === listId && l.deletedAt === null);
  if (!list) return null;

  const updatedList: List = {
    ...list,
    deletedAt: nowIso,
    updatedAt: nowIso,
    deletionBatchId: batchId,
  };

  const activeTasks = state.tasks.filter(
    (t) => t.listId === listId && t.deletedAt === null,
  );
  const updatedTasks: Task[] = activeTasks.map((t) => ({
    ...t,
    deletedAt: nowIso,
    updatedAt: nowIso,
    deletionBatchId: batchId,
  }));

  return {
    updatedGroups: [],
    updatedLists: [updatedList],
    updatedTasks,
    affectedListCount: 1,
    affectedTaskCount: updatedTasks.length,
    cancelledTaskIds: updatedTasks.map((t) => t.id),
  };
}

export function planTaskSoftDelete(
  taskId: string,
  state: DomainCollectionState,
  nowIso: string,
  batchId: string,
): SoftDeletePlan | null {
  const task = state.tasks.find((t) => t.id === taskId && t.deletedAt === null);
  if (!task) return null;

  const updatedTask: Task = {
    ...task,
    deletedAt: nowIso,
    updatedAt: nowIso,
    deletionBatchId: batchId,
  };

  return {
    updatedGroups: [],
    updatedLists: [],
    updatedTasks: [updatedTask],
    affectedListCount: 0,
    affectedTaskCount: 1,
    cancelledTaskIds: [updatedTask.id],
  };
}
