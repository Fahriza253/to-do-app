import {
  err,
  validateListName,
  type Group,
  type List,
  type Result,
} from '../../../domain/index.ts';
import type { AppError } from '../../errors.ts';
import type { Clock, IdGenerator, Repository } from '../../ports/index.ts';
import { runAtomicResult } from '../atomic-mutation.ts';
import { reorderInRootScope, reorderInScope } from '../reorder.ts';

/**
 * List organization (move and group-on-drop) use cases.
 * Ref: PRODUCT.md FR-LST-06 to FR-LST-08, BR-11, BR-12.
 */

export interface MoveListOutcome {
  readonly list: List;
  readonly targetGroupName: string | null;
}

export async function moveList(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
  },
  input: {
    readonly listId: string;
    readonly targetGroupId: string | null;
    readonly targetIndex?: number;
  },
): Promise<Result<MoveListOutcome, AppError>> {
  return runAtomicResult(deps, ({ snapshot, now }) => {
    const list = snapshot.lists.find((l) => l.id === input.listId);
    if (!list || list.deletedAt !== null) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    let targetGroupName: string | null = null;
    if (input.targetGroupId !== null) {
      const targetGroup = snapshot.groups.find((g) => g.id === input.targetGroupId);
      if (!targetGroup) {
        return { ok: false, error: { code: 'NOT_FOUND' } };
      }
      if (targetGroup.deletedAt !== null) {
        return { ok: false, error: { code: 'CONTAINER_DELETED' } };
      }
      targetGroupName = targetGroup.name;
    }

    if (input.targetGroupId === null) {
      const { updatedGroups, updatedLists, movingPosition } = reorderInRootScope(
        snapshot.groups,
        snapshot.lists,
        { kind: 'list', entity: list },
        input.targetIndex,
        now,
      );

      const movedList =
        updatedLists.find((l) => l.id === list.id) ?? {
          ...list,
          groupId: null,
          position: movingPosition,
          updatedAt: now,
        };

      return {
        ok: true,
        value: { list: movedList, targetGroupName: null },
        delta: {
          groups: updatedGroups,
          lists: updatedLists,
        },
      };
    }

    const groupSiblings = snapshot.lists.filter(
      (l) =>
        l.deletedAt === null &&
        l.groupId === input.targetGroupId &&
        l.id !== list.id,
    );

    const { updatedSiblings, movingPosition } = reorderInScope(
      groupSiblings,
      list.id,
      list.position,
      input.targetIndex,
      now,
      (sibling, position, updatedAt) => ({ ...sibling, position, updatedAt }),
    );

    const movedList: List = {
      ...list,
      groupId: input.targetGroupId,
      position: movingPosition,
      updatedAt: now,
    };

    return {
      ok: true,
      value: { list: movedList, targetGroupName },
      delta: {
        lists: [...updatedSiblings, movedList],
      },
    };
  });
}

/**
 * FR-LST-08: Dragging an ungrouped list onto another ungrouped list creates
 * a new group containing both.
 */
export async function groupUngroupedLists(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
    readonly idGenerator: IdGenerator;
  },
  input: {
    readonly sourceListId: string;
    readonly targetListId: string;
    readonly groupName: string;
  },
): Promise<Result<{ readonly group: Group; readonly lists: readonly List[] }, AppError>> {
  if (input.sourceListId === input.targetListId) {
    return err({ code: 'INVALID_MOVE_TARGET' });
  }

  const validName = validateListName(input.groupName);
  if (!validName.ok) {
    return err({ code: validName.error });
  }

  return runAtomicResult(deps, ({ snapshot, now }) => {
    const source = snapshot.lists.find((l) => l.id === input.sourceListId);
    const target = snapshot.lists.find((l) => l.id === input.targetListId);
    if (
      !source ||
      source.deletedAt !== null ||
      source.groupId !== null ||
      !target ||
      target.deletedAt !== null ||
      target.groupId !== null
    ) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    const group: Group = {
      id: deps.idGenerator.nextId(),
      name: validName.value,
      position: target.position,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      deletionBatchId: null,
    };

    const updatedTarget: List = {
      ...target,
      groupId: group.id,
      position: 1024,
      updatedAt: now,
    };
    const updatedSource: List = {
      ...source,
      groupId: group.id,
      position: 2048,
      updatedAt: now,
    };

    return {
      ok: true,
      value: { group, lists: [updatedTarget, updatedSource] },
      delta: {
        groups: [group],
        lists: [updatedTarget, updatedSource],
      },
    };
  });
}
