import type { Task } from '../../domain/index.ts';
import type {
  NotificationPermissionState,
  NotificationScheduler,
  ReminderEffects,
} from '../ports/index.ts';

/**
 * Post-commit notification coordinator for Repository.execute() results.
 * Consumes plain serializable ReminderEffects returned by write commands.
 * Ref: docs/adr/0001-command-based-repository-seam.md
 */

export async function cancelTaskNotifications(
  scheduler: NotificationScheduler,
  taskIds: readonly string[],
): Promise<void> {
  if (taskIds.length === 0) return;
  await Promise.all(taskIds.map((taskId) => scheduler.cancel(taskId)));
}

/**
 * Reconciles plain serializable ReminderEffects after a Repository.execute() commit.
 */
export async function reconcileReminderEffects(
  scheduler: NotificationScheduler,
  effects: ReminderEffects,
  options?: { readonly readPermission?: boolean },
): Promise<NotificationPermissionState | undefined> {
  if (effects.cancelTaskIds.length > 0) {
    await cancelTaskNotifications(scheduler, effects.cancelTaskIds);
  }

  const schedulable = effects.scheduleTasks.filter(
    (task): task is Task & { readonly reminderAt: string } => task.reminderAt !== null,
  );
  if (schedulable.length === 0 && !options?.readPermission) {
    return undefined;
  }

  let permission = await scheduler.getPermission();
  if (schedulable.length > 0) {
    if (effects.requestPermissionOnSchedule && permission === 'default') {
      permission = await scheduler.requestPermission();
    }
    if (permission === 'granted') {
      await Promise.all(
        schedulable.map((task) =>
          scheduler.schedule(task.id, task.reminderAt, task.title),
        ),
      );
    }
  }

  return permission;
}
