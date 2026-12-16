import type { Group, List, Step, Task } from '../../entities/index.ts';
import type { DomainCollectionState } from '../delete-cascade/index.ts';
import type { BackupProblem } from './types.ts';

/**
 * Referential integrity and INV-1 (active child vs deleted parent) validation.
 * Ref: PRODUCT.md FR-DAT-05, INV-1.
 */

export function validateReferentialIntegrity(
  lists: readonly List[],
  tasks: readonly Task[],
  steps: readonly Step[],
  groupById: ReadonlyMap<string, Group>,
  listById: ReadonlyMap<string, List>,
  taskById: ReadonlyMap<string, Task>,
  existingState: DomainCollectionState,
  mode: 'merge' | 'replace',
  problems: BackupProblem[],
): void {
  const existingGroupsById = new Map(existingState.groups.map((g) => [g.id, g]));
  const existingListsById = new Map(existingState.lists.map((l) => [l.id, l]));
  const existingTasksById = new Map(existingState.tasks.map((t) => [t.id, t]));

  for (let i = 0; i < lists.length; i++) {
    const l = lists[i]!;
    if (l.groupId !== null) {
      const parent =
        groupById.get(l.groupId) ??
        (mode === 'merge' ? existingGroupsById.get(l.groupId) : undefined);
      if (!parent) {
        problems.push({
          path: `$.lists[${i}].groupId`,
          code: 'BROKEN_REFERENCE',
          reason: 'MISSING_PARENT_REFERENCE',
          params: { entity: 'list', id: l.id, parentEntity: 'group', parentId: l.groupId },
          detail: `List "${l.id}" references missing group "${l.groupId}".`,
        });
      } else if (l.deletedAt === null && parent.deletedAt !== null) {
        problems.push({
          path: `$.lists[${i}].groupId`,
          code: 'ACTIVE_CHILD_DELETED_PARENT',
          reason: 'ACTIVE_CHILD_DELETED_PARENT',
          params: { entity: 'list', id: l.id, parentEntity: 'group', parentId: l.groupId },
          detail: `Active list "${l.id}" cannot reference deleted group "${l.groupId}".`,
        });
      }
    }
  }

  for (let i = 0; i < tasks.length; i++) {
    const t = tasks[i]!;
    if (t.listId !== null) {
      const parent =
        listById.get(t.listId) ??
        (mode === 'merge' ? existingListsById.get(t.listId) : undefined);
      if (!parent) {
        problems.push({
          path: `$.tasks[${i}].listId`,
          code: 'BROKEN_REFERENCE',
          reason: 'MISSING_PARENT_REFERENCE',
          params: { entity: 'task', id: t.id, parentEntity: 'list', parentId: t.listId },
          detail: `Task "${t.id}" references missing list "${t.listId}".`,
        });
      } else if (t.deletedAt === null && parent.deletedAt !== null) {
        problems.push({
          path: `$.tasks[${i}].listId`,
          code: 'ACTIVE_CHILD_DELETED_PARENT',
          reason: 'ACTIVE_CHILD_DELETED_PARENT',
          params: { entity: 'task', id: t.id, parentEntity: 'list', parentId: t.listId },
          detail: `Active task "${t.id}" cannot reference deleted list "${t.listId}".`,
        });
      }
    }
  }

  for (let i = 0; i < steps.length; i++) {
    const s = steps[i]!;
    const parentInFile = taskById.get(s.taskId);
    const parentExisting = mode === 'merge' ? existingTasksById.get(s.taskId) : undefined;
    if (!parentInFile && !parentExisting) {
      problems.push({
        path: `$.steps[${i}].taskId`,
        code: 'BROKEN_REFERENCE',
        reason: 'MISSING_PARENT_REFERENCE',
        params: { entity: 'step', id: s.id, parentEntity: 'task', parentId: s.taskId },
        detail: `Step "${s.id}" references missing task "${s.taskId}".`,
      });
    }
  }
}

export function validateMergedIntegrity(
  mergedGroups: readonly Group[],
  mergedLists: readonly List[],
  mergedTasks: readonly Task[],
  problems: BackupProblem[],
): void {
  const mergedGroupById = new Map(mergedGroups.map((g) => [g.id, g]));
  const mergedListById = new Map(mergedLists.map((l) => [l.id, l]));

  for (const l of mergedLists) {
    if (l.deletedAt === null && l.groupId !== null) {
      const parent = mergedGroupById.get(l.groupId);
      if (parent && parent.deletedAt !== null) {
        problems.push({
          path: '$.lists',
          code: 'ACTIVE_CHILD_DELETED_PARENT',
          reason: 'MERGED_ACTIVE_CHILD_DELETED_PARENT',
          params: { entity: 'list', id: l.id, parentEntity: 'group', parentId: l.groupId },
          detail: `Merged list "${l.id}" would remain active under deleted group "${l.groupId}".`,
        });
      }
    }
  }

  for (const t of mergedTasks) {
    if (t.deletedAt === null && t.listId !== null) {
      const parent = mergedListById.get(t.listId);
      if (parent && parent.deletedAt !== null) {
        problems.push({
          path: '$.tasks',
          code: 'ACTIVE_CHILD_DELETED_PARENT',
          reason: 'MERGED_ACTIVE_CHILD_DELETED_PARENT',
          params: { entity: 'task', id: t.id, parentEntity: 'list', parentId: t.listId },
          detail: `Merged task "${t.id}" would remain active under deleted list "${t.listId}".`,
        });
      }
    }
  }
}
