import {
  planEmptyTrash,
  planExpiredTrashPurge,
  planRestore,
  planSingleItemPurge,
  type Result,
} from '../../domain/index.ts';
import type { AppError } from '../errors.ts';
import type { Clock, NotificationScheduler, Repository } from '../ports/index.ts';
import {
  cancelTaskNotifications,
  runAtomicResult,
  runAtomicValue,
  scheduleTaskRemindersIfGranted,
} from './atomic-mutation.ts';

/**
 * Trash, restore, and purge use cases.
 * Ref: PRODUCT.md FR-TRS-01 to FR-TRS-06, BR-04, BR-05, AC-04, AC-05.
 */

export interface RestoreOutcome {
  readonly detachedToRoot: boolean;
  readonly detachedKind: 'list' | 'task' | null;
  readonly restoredTaskIds: readonly string[];
}

export async function restoreFromTrash(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
    readonly notificationScheduler: NotificationScheduler;
  },
  input: { readonly targetType: 'group' | 'list' | 'task'; readonly targetId: string },
): Promise<Result<RestoreOutcome, AppError>> {
  return runAtomicResult(deps, ({ snapshot, now }) => {
    const plan = planRestore(input.targetType, input.targetId, snapshot, now);
    if (!plan) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    const outcome: RestoreOutcome = {
      detachedToRoot: plan.detachedToRoot,
      detachedKind: plan.detachedKind,
      restoredTaskIds: plan.restoredTaskIds,
    };

    return {
      ok: true,
      value: outcome,
      delta: {
        groups: plan.updatedGroups,
        lists: plan.updatedLists,
        tasks: plan.updatedTasks,
      },
      postCommit: async () => {
        // Reschedule future reminders on restored incomplete tasks if permission granted.
        await scheduleTaskRemindersIfGranted(
          deps.notificationScheduler,
          plan.updatedTasks,
          now,
        );
        return outcome;
      },
    };
  });
}

export async function purgeTrashItem(
  deps: {
    readonly repository: Repository;
    readonly notificationScheduler: NotificationScheduler;
  },
  input: { readonly targetType: 'group' | 'list' | 'task'; readonly targetId: string },
): Promise<Result<void, AppError>> {
  return runAtomicResult(deps, ({ snapshot }) => {
    const plan = planSingleItemPurge(input.targetType, input.targetId, snapshot);
    if (!plan) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    return {
      ok: true,
      value: undefined,
      delta: { purge: plan },
      postCommit: async () => {
        await cancelTaskNotifications(deps.notificationScheduler, plan.taskIds);
      },
    };
  });
}

export async function emptyTrash(deps: {
  readonly repository: Repository;
  readonly notificationScheduler: NotificationScheduler;
}): Promise<Result<number, AppError>> {
  return runAtomicResult(deps, ({ snapshot }) => {
    const plan = planEmptyTrash(snapshot);
    const totalRemoved =
      plan.groupIds.length + plan.listIds.length + plan.taskIds.length;

    if (totalRemoved === 0) {
      return { ok: true, value: 0 };
    }

    return {
      ok: true,
      value: totalRemoved,
      delta: { purge: plan },
      postCommit: async () => {
        await cancelTaskNotifications(deps.notificationScheduler, plan.taskIds);
        return totalRemoved;
      },
    };
  });
}

/**
 * BR-05: Automatically purges items deleted more than 30 days ago.
 */
export async function runAutoPurge(deps: {
  readonly repository: Repository;
  readonly clock: Clock;
  readonly notificationScheduler: NotificationScheduler;
}): Promise<number> {
  return runAtomicValue(deps, ({ snapshot, now }) => {
    const plan = planExpiredTrashPurge(snapshot, now);
    const totalRemoved =
      plan.groupIds.length + plan.listIds.length + plan.taskIds.length;

    if (totalRemoved === 0) {
      return { result: 0 };
    }

    return {
      delta: { purge: plan },
      result: totalRemoved,
      postCommit: async () => {
        await cancelTaskNotifications(deps.notificationScheduler, plan.taskIds);
      },
    };
  });
}
