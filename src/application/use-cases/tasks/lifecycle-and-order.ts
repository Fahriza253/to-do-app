import { err, ok, type Result, type Task } from '../../../domain/index.ts';
import type { AppError } from '../../errors.ts';
import type {
  Clock,
  IdGenerator,
  NotificationScheduler,
  Repository,
} from '../../ports/index.ts';
import { reconcileReminderEffects } from '../atomic-mutation.ts';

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
  const res = await deps.repository.execute({
    type: 'task.toggleCompletion',
    taskId: input.taskId,
    isCompleted: input.isCompleted,
    nowIso: deps.clock.now(),
  });
  if (!res.ok) {
    return err(res.error);
  }

  // FR-REM-08 / BR-06 / AC-09: cancel pending notification when completed, reschedule if reopened.
  await reconcileReminderEffects(deps.notificationScheduler, res.value.effects);
  return ok(res.value.value);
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
  const res = await deps.repository.execute({
    type: 'task.delete',
    taskId: input.taskId,
    batchId: deps.idGenerator.nextId(),
    nowIso: deps.clock.now(),
  });
  if (!res.ok) {
    return err(res.error);
  }

  await reconcileReminderEffects(deps.notificationScheduler, res.value.effects);
  return ok(res.value.value);
}

export interface MoveTaskOutcome {
  readonly task: Task;
  readonly targetListName: string | null;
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
  const res = await deps.repository.execute({
    type: 'task.move',
    taskId: input.taskId,
    targetListId: input.targetListId,
    targetIndex: input.targetIndex,
    nowIso: deps.clock.now(),
  });
  return res.ok ? ok(res.value.value) : err(res.error);
}

export async function reorderTask(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
  },
  input: { readonly taskId: string; readonly targetIndex: number },
): Promise<Result<Task, AppError>> {
  const res = await deps.repository.execute({
    type: 'task.reorder',
    taskId: input.taskId,
    targetIndex: input.targetIndex,
    nowIso: deps.clock.now(),
  });
  return res.ok ? ok(res.value.value) : err(res.error);
}

