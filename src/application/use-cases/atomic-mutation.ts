import {
  canScheduleReminder,
  err,
  ok,
  type Result,
  type Task,
} from '../../domain/index.ts';
import type { AppError } from '../errors.ts';
import type {
  AppSnapshot,
  Clock,
  NotificationScheduler,
  Repository,
  RepositoryDelta,
} from '../ports/index.ts';

/**
 * Shared atomic mutation executor & post-commit notification coordinator.
 * All application writes execute their read-validate-mutate cycle synchronously inside
 * Repository.atomicTransform, and trigger async NotificationScheduler effects only
 * after transaction commit succeeds.
 */

export interface AtomicMutationContext {
  readonly snapshot: AppSnapshot;
  readonly now: string;
}

export type AtomicResultDecision<TCommitted, TFinal = TCommitted> =
  | { readonly ok: false; readonly error: AppError }
  | {
      readonly ok: true;
      readonly value: TFinal;
      readonly delta?: RepositoryDelta;
      readonly postCommit?: undefined;
    }
  | {
      readonly ok: true;
      readonly value: TCommitted;
      readonly delta?: RepositoryDelta;
      readonly postCommit: (committed: TCommitted) => Promise<TFinal>;
    };

export interface AtomicValueDecision<TResult> {
  readonly delta?: RepositoryDelta;
  readonly result: TResult;
  readonly postCommit?: (result: TResult) => Promise<void>;
}

type InternalResultPayload<TCommitted, TFinal> =
  | { readonly ok: false; readonly error: AppError }
  | {
      readonly ok: true;
      readonly value: TCommitted | TFinal;
      readonly postCommit?: (committed: TCommitted) => Promise<TFinal>;
    };

export function runAtomicResult<TCommitted, TFinal = TCommitted>(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
  },
  plan: (ctx: AtomicMutationContext) => AtomicResultDecision<TCommitted, TFinal>,
): Promise<Result<TFinal, AppError>>;
export function runAtomicResult<TCommitted, TFinal = TCommitted>(
  deps: {
    readonly repository: Repository;
  },
  plan: (ctx: { readonly snapshot: AppSnapshot }) => AtomicResultDecision<TCommitted, TFinal>,
): Promise<Result<TFinal, AppError>>;
export async function runAtomicResult<TCommitted, TFinal = TCommitted>(
  deps: {
    readonly repository: Repository;
    readonly clock?: Clock;
  },
  plan: (ctx: AtomicMutationContext) => AtomicResultDecision<TCommitted, TFinal>,
): Promise<Result<TFinal, AppError>> {
  const payload = await deps.repository.atomicTransform<
    InternalResultPayload<TCommitted, TFinal>
  >((snapshot) => {
    const decision = plan({
      snapshot,
      now: deps.clock ? deps.clock.now() : '',
    });

    if (!decision.ok) {
      return {
        commit: false,
        result: { ok: false, error: decision.error },
      };
    }

    if (decision.delta === undefined) {
      return {
        commit: false,
        result: {
          ok: true,
          value: decision.value,
          postCommit: decision.postCommit,
        },
      };
    }

    return {
      commit: true,
      delta: decision.delta,
      result: {
        ok: true,
        value: decision.value,
        postCommit: decision.postCommit,
      },
    };
  });

  if (!payload.ok) {
    return err(payload.error);
  }

  if (payload.postCommit) {
    const finalValue = await payload.postCommit(payload.value as TCommitted);
    return ok(finalValue);
  }

  return ok(payload.value as TFinal);
}

export async function runAtomicValue<TResult>(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
  },
  plan: (ctx: AtomicMutationContext) => AtomicValueDecision<TResult>,
): Promise<TResult> {
  const payload = await deps.repository.atomicTransform<{
    readonly result: TResult;
    readonly postCommit?: (result: TResult) => Promise<void>;
  }>((snapshot) => {
    const decision = plan({
      snapshot,
      now: deps.clock.now(),
    });

    if (decision.delta === undefined) {
      return {
        commit: false,
        result: {
          result: decision.result,
          postCommit: decision.postCommit,
        },
      };
    }

    return {
      commit: true,
      delta: decision.delta,
      result: {
        result: decision.result,
        postCommit: decision.postCommit,
      },
    };
  });

  if (payload.postCommit) {
    await payload.postCommit(payload.result);
  }

  return payload.result;
}

export async function cancelTaskNotifications(
  scheduler: NotificationScheduler,
  taskIds: readonly string[],
): Promise<void> {
  if (taskIds.length === 0) return;
  await Promise.all(taskIds.map((taskId) => scheduler.cancel(taskId)));
}

export async function scheduleTaskRemindersIfGranted(
  scheduler: NotificationScheduler,
  tasks: readonly Task[],
  now: string,
): Promise<void> {
  const eligible = tasks.filter(
    (task): task is Task & { readonly reminderAt: string } =>
      canScheduleReminder(task, now) && task.reminderAt !== null,
  );
  if (eligible.length === 0) return;

  const permission = await scheduler.getPermission();
  if (permission !== 'granted') return;

  await Promise.all(
    eligible.map((task) => scheduler.schedule(task.id, task.reminderAt, task.title)),
  );
}
