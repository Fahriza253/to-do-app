import { canScheduleReminder, ok, type Result, type Task } from '../../domain/index.ts';
import type { AppError } from '../errors.ts';
import type { Clock, NotificationScheduler, Repository } from '../ports/index.ts';
import { runAtomicResult } from './atomic-mutation.ts';

/**
 * Reminder acknowledgement and startup rescheduling use cases.
 * Ref: PRODUCT.md FR-REM-05, FR-REM-06, BR-15, NFR-REM, AC-08.
 */

export async function markReminderFired(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
  },
  input: { readonly taskIds: readonly string[] },
): Promise<Result<readonly Task[], AppError>> {
  if (input.taskIds.length === 0) {
    return ok([]);
  }

  const uniqueIds = Array.from(new Set(input.taskIds));

  return runAtomicResult(deps, ({ snapshot, now }) => {
    const tasksById = new Map(snapshot.tasks.map((t) => [t.id, t]));
    const updated: Task[] = [];

    for (const id of uniqueIds) {
      const task = tasksById.get(id);
      if (task && task.deletedAt === null && task.reminderFiredAt === null) {
        updated.push({
          ...task,
          reminderFiredAt: now,
          updatedAt: now,
        });
      }
    }

    if (updated.length === 0) {
      return { ok: true, value: updated };
    }

    return {
      ok: true,
      value: updated,
      delta: { tasks: updated },
    };
  });
}

/**
 * Re-registers pending future notifications with the scheduler on app startup
 * when notification permission is granted (FR-REM-05, NFR-REM).
 */
export async function reschedulePendingReminders(deps: {
  readonly repository: Repository;
  readonly clock: Clock;
  readonly notificationScheduler: NotificationScheduler;
}): Promise<number> {
  const permission = await deps.notificationScheduler.getPermission();
  if (permission !== 'granted') {
    return 0;
  }

  const activeTasks = await deps.repository.listActiveTasks();
  const now = deps.clock.now();
  const tasksToSchedule = activeTasks.filter(
    (task): task is Task & { readonly reminderAt: string } =>
      canScheduleReminder(task, now) && task.reminderAt !== null,
  );

  await Promise.all(
    tasksToSchedule.map((task) =>
      deps.notificationScheduler.schedule(task.id, task.reminderAt, task.title),
    ),
  );

  return tasksToSchedule.length;
}
