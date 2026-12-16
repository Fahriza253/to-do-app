import {
  appendPosition,
  err,
  planGroupSoftDelete,
  validateGroupName,
  type Group,
  type Result,
} from '../../domain/index.ts';
import type { AppError } from '../errors.ts';
import type {
  Clock,
  IdGenerator,
  NotificationScheduler,
  Repository,
} from '../ports/index.ts';
import { cancelTaskNotifications, runAtomicResult } from './atomic-mutation.ts';
import { reorderInRootScope } from './reorder.ts';

/**
 * Group use cases.
 * Ref: PRODUCT.md FR-GRP-01 to FR-GRP-05, BR-02, BR-03, BR-11.
 */

export async function createGroup(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
    readonly idGenerator: IdGenerator;
  },
  input: { readonly name: string },
): Promise<Result<Group, AppError>> {
  const validName = validateGroupName(input.name);
  if (!validName.ok) {
    return err({ code: validName.error });
  }

  return runAtomicResult(deps, ({ snapshot, now }) => {
    const rootPositions = [
      ...snapshot.groups.filter((g) => g.deletedAt === null).map((g) => g.position),
      ...snapshot.lists
        .filter((l) => l.deletedAt === null && l.groupId === null)
        .map((l) => l.position),
    ];

    const group: Group = {
      id: deps.idGenerator.nextId(),
      name: validName.value,
      position: appendPosition(rootPositions),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      deletionBatchId: null,
    };

    return {
      ok: true,
      value: group,
      delta: { groups: [group] },
    };
  });
}

export async function renameGroup(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
  },
  input: { readonly groupId: string; readonly name: string },
): Promise<Result<Group, AppError>> {
  const validName = validateGroupName(input.name);
  if (!validName.ok) {
    return err({ code: validName.error });
  }

  return runAtomicResult(deps, ({ snapshot, now }) => {
    const existing = snapshot.groups.find((g) => g.id === input.groupId);
    if (!existing || existing.deletedAt !== null) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    const updated: Group = {
      ...existing,
      name: validName.value,
      updatedAt: now,
    };

    return {
      ok: true,
      value: updated,
      delta: { groups: [updated] },
    };
  });
}

export interface DeleteGroupOutcome {
  readonly batchId: string;
  readonly affectedListCount: number;
  readonly affectedTaskCount: number;
}

export async function deleteGroup(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
    readonly idGenerator: IdGenerator;
    readonly notificationScheduler: NotificationScheduler;
  },
  input: { readonly groupId: string },
): Promise<Result<DeleteGroupOutcome, AppError>> {
  return runAtomicResult(deps, ({ snapshot, now }) => {
    const exists = snapshot.groups.some(
      (g) => g.id === input.groupId && g.deletedAt === null,
    );
    if (!exists) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    const batchId = deps.idGenerator.nextId();
    const plan = planGroupSoftDelete(input.groupId, snapshot, now, batchId);
    if (!plan) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    return {
      ok: true,
      value: {
        batchId,
        affectedListCount: plan.affectedListCount,
        affectedTaskCount: plan.affectedTaskCount,
      },
      delta: {
        groups: plan.updatedGroups,
        lists: plan.updatedLists,
        tasks: plan.updatedTasks,
      },
      postCommit: async () => {
        // FR-REM-08 / BR-06: cancel pending notifications for soft-deleted tasks.
        await cancelTaskNotifications(deps.notificationScheduler, plan.cancelledTaskIds);
        return {
          batchId,
          affectedListCount: plan.affectedListCount,
          affectedTaskCount: plan.affectedTaskCount,
        };
      },
    };
  });
}

/**
 * Reorders a root sidebar item (either a Group or an ungrouped List) in the shared
 * root position space (BR-11, FR-GRP-05, FR-LST-07).
 */
export async function reorderRootItem(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
  },
  input: {
    readonly itemType: 'group' | 'list';
    readonly itemId: string;
    readonly targetIndex: number;
  },
): Promise<Result<void, AppError>> {
  return runAtomicResult(deps, ({ snapshot, now }) => {
    const movingItem =
      input.itemType === 'group'
        ? (() => {
            const entity = snapshot.groups.find(
              (g) => g.id === input.itemId && g.deletedAt === null,
            );
            return entity ? { kind: 'group' as const, entity } : null;
          })()
        : (() => {
            const entity = snapshot.lists.find(
              (l) =>
                l.id === input.itemId && l.deletedAt === null && l.groupId === null,
            );
            return entity ? { kind: 'list' as const, entity } : null;
          })();

    if (!movingItem) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    const { updatedGroups, updatedLists } = reorderInRootScope(
      snapshot.groups,
      snapshot.lists,
      movingItem,
      input.targetIndex,
      now,
    );

    return {
      ok: true,
      value: undefined,
      delta: {
        groups: updatedGroups,
        lists: updatedLists,
      },
    };
  });
}
