import {
  appendPosition,
  err,
  planListSoftDelete,
  validateListName,
  type List,
  type Result,
} from '../../../domain/index.ts';
import type { AppError } from '../../errors.ts';
import type {
  Clock,
  IdGenerator,
  NotificationScheduler,
  Repository,
} from '../../ports/index.ts';
import { cancelTaskNotifications, runAtomicResult } from '../atomic-mutation.ts';

/**
 * List CRUD use cases.
 * Ref: PRODUCT.md FR-LST-01 to FR-LST-05, BR-01, BR-02, BR-03, BR-11.
 */

export async function createList(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
    readonly idGenerator: IdGenerator;
  },
  input: { readonly name: string; readonly groupId?: string | null },
): Promise<Result<List, AppError>> {
  const validName = validateListName(input.name);
  if (!validName.ok) {
    return err({ code: validName.error });
  }

  const targetGroupId = input.groupId ?? null;

  return runAtomicResult(deps, ({ snapshot, now }) => {
    let siblingPositions: number[];

    if (targetGroupId !== null) {
      const parentGroup = snapshot.groups.find((g) => g.id === targetGroupId);
      if (!parentGroup) {
        return { ok: false, error: { code: 'NOT_FOUND' } };
      }
      if (parentGroup.deletedAt !== null) {
        return { ok: false, error: { code: 'CONTAINER_DELETED' } };
      }
      siblingPositions = snapshot.lists
        .filter((l) => l.deletedAt === null && l.groupId === targetGroupId)
        .map((l) => l.position);
    } else {
      siblingPositions = [
        ...snapshot.groups.filter((g) => g.deletedAt === null).map((g) => g.position),
        ...snapshot.lists
          .filter((l) => l.deletedAt === null && l.groupId === null)
          .map((l) => l.position),
      ];
    }

    const list: List = {
      id: deps.idGenerator.nextId(),
      groupId: targetGroupId,
      name: validName.value,
      position: appendPosition(siblingPositions),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      deletionBatchId: null,
    };

    return {
      ok: true,
      value: list,
      delta: { lists: [list] },
    };
  });
}

export async function renameList(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
  },
  input: { readonly listId: string; readonly name: string },
): Promise<Result<List, AppError>> {
  const validName = validateListName(input.name);
  if (!validName.ok) {
    return err({ code: validName.error });
  }

  return runAtomicResult(deps, ({ snapshot, now }) => {
    const existing = snapshot.lists.find((l) => l.id === input.listId);
    if (!existing || existing.deletedAt !== null) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    const updated: List = {
      ...existing,
      name: validName.value,
      updatedAt: now,
    };

    return {
      ok: true,
      value: updated,
      delta: { lists: [updated] },
    };
  });
}

export interface DeleteListOutcome {
  readonly batchId: string;
  readonly affectedTaskCount: number;
}

export async function deleteList(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
    readonly idGenerator: IdGenerator;
    readonly notificationScheduler: NotificationScheduler;
  },
  input: { readonly listId: string },
): Promise<Result<DeleteListOutcome, AppError>> {
  return runAtomicResult(deps, ({ snapshot, now }) => {
    const exists = snapshot.lists.some(
      (l) => l.id === input.listId && l.deletedAt === null,
    );
    if (!exists) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    const batchId = deps.idGenerator.nextId();
    const plan = planListSoftDelete(input.listId, snapshot, now, batchId);
    if (!plan) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    return {
      ok: true,
      value: {
        batchId,
        affectedTaskCount: plan.affectedTaskCount,
      },
      delta: {
        lists: plan.updatedLists,
        tasks: plan.updatedTasks,
      },
      postCommit: async () => {
        await cancelTaskNotifications(deps.notificationScheduler, plan.cancelledTaskIds);
        return {
          batchId,
          affectedTaskCount: plan.affectedTaskCount,
        };
      },
    };
  });
}
