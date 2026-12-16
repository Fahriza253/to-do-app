import {
  applyTaskCompletion,
  planTaskSoftDelete,
  type Result,
  type Task,
} from '../../../domain/index.ts';
import type { AppError } from '../../errors.ts';
import type {
  AppSnapshot,
  Clock,
  IdGenerator,
  NotificationScheduler,
  Repository,
} from '../../ports/index.ts';
import {
  cancelTaskNotifications,
  runAtomicResult,
  scheduleTaskRemindersIfGranted,
  type AtomicResultDecision,
} from '../atomic-mutation.ts';
import { reorderInScope } from '../reorder.ts';

/**
 * Task completion, soft-delete, move, and reorder use cases.
 * Ref: PRODUCT.md FR-TSK-05 to FR-TSK-11, FR-REM-08, BR-06, BR-11, BR-12.
 */

export async function toggleTaskCompletion(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
    readonly notificationScheduler: NotificationScheduler;
  },
  input: { readonly taskId: string; readonly isCompleted?: boolean },
): Promise<Result<Task, AppError>> {
  return runAtomicResult(deps, ({ snapshot, now }) => {
    const existing = snapshot.tasks.find((t) => t.id === input.taskId);
    if (!existing || existing.deletedAt !== null) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    const targetCompleted = input.isCompleted ?? !existing.isCompleted;
    const updated = applyTaskCompletion(existing, targetCompleted, now);

    return {
      ok: true,
      value: updated,
      delta: { tasks: [updated] },
      postCommit: async () => {
        if (updated.isCompleted) {
          // FR-REM-08 / BR-06 / AC-09: cancel pending notification when completed.
          await cancelTaskNotifications(deps.notificationScheduler, [updated.id]);
        } else {
          await scheduleTaskRemindersIfGranted(
            deps.notificationScheduler,
            [updated],
            now,
          );
        }
        return updated;
      },
    };
  });
}

export interface DeleteTaskOutcome {
  readonly batchId: string;
}

export async function deleteTask(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
    readonly idGenerator: IdGenerator;
    readonly notificationScheduler: NotificationScheduler;
  },
  input: { readonly taskId: string },
): Promise<Result<DeleteTaskOutcome, AppError>> {
  return runAtomicResult(deps, ({ snapshot, now }) => {
    const existing = snapshot.tasks.find((t) => t.id === input.taskId);
    if (!existing || existing.deletedAt !== null) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    const batchId = deps.idGenerator.nextId();
    const plan = planTaskSoftDelete(
      input.taskId,
      { groups: [], lists: [], tasks: [existing], steps: [] },
      now,
      batchId,
    );
    if (!plan) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    return {
      ok: true,
      value: { batchId },
      delta: { tasks: plan.updatedTasks },
      postCommit: async () => {
        await cancelTaskNotifications(deps.notificationScheduler, [input.taskId]);
        return { batchId };
      },
    };
  });
}

export interface MoveTaskOutcome {
  readonly task: Task;
  readonly targetListName: string | null;
}

function planTaskMove(
  snapshot: AppSnapshot,
  now: string,
  input: {
    readonly taskId: string;
    readonly targetListId: string | null;
    readonly targetIndex?: number;
  },
): AtomicResultDecision<MoveTaskOutcome> {
  const task = snapshot.tasks.find((t) => t.id === input.taskId);
  if (!task || task.deletedAt !== null) {
    return { ok: false, error: { code: 'NOT_FOUND' } };
  }

  let targetListName: string | null = null;
  if (input.targetListId !== null) {
    const targetList = snapshot.lists.find((l) => l.id === input.targetListId);
    if (!targetList) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }
    if (targetList.deletedAt !== null) {
      return { ok: false, error: { code: 'CONTAINER_DELETED' } };
    }
    targetListName = targetList.name;
  }

  const siblings = snapshot.tasks.filter(
    (t) =>
      t.deletedAt === null &&
      t.listId === input.targetListId &&
      t.id !== task.id,
  );

  const { updatedSiblings, movingPosition } = reorderInScope(
    siblings,
    task.id,
    task.position,
    input.targetIndex,
    now,
    (sibling, position, updatedAt) => ({ ...sibling, position, updatedAt }),
  );

  const movedTask: Task = {
    ...task,
    listId: input.targetListId,
    position: movingPosition,
    updatedAt: now,
  };

  return {
    ok: true,
    value: { task: movedTask, targetListName },
    delta: {
      tasks: [...updatedSiblings, movedTask],
    },
  };
}

export async function moveTask(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
  },
  input: {
    readonly taskId: string;
    readonly targetListId: string | null;
    readonly targetIndex?: number;
  },
): Promise<Result<MoveTaskOutcome, AppError>> {
  return runAtomicResult(deps, ({ snapshot, now }) => planTaskMove(snapshot, now, input));
}

export async function reorderTask(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
  },
  input: { readonly taskId: string; readonly targetIndex: number },
): Promise<Result<Task, AppError>> {
  return runAtomicResult(deps, ({ snapshot, now }) => {
    const task = snapshot.tasks.find((t) => t.id === input.taskId);
    if (!task || task.deletedAt !== null) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    const decision = planTaskMove(snapshot, now, {
      taskId: task.id,
      targetListId: task.listId,
      targetIndex: input.targetIndex,
    });
    if (!decision.ok) {
      return decision;
    }

    return {
      ok: true,
      value: decision.value.task,
      delta: decision.delta,
    };
  });
}
