import { err, ok, type Result } from '../../domain/index.ts';
import type { AppError } from '../errors.ts';
import type { Clock, NotificationScheduler, Repository } from '../ports/index.ts';
import { reconcileReminderEffects } from './atomic-mutation.ts';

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
  const res = await deps.repository.execute({
    type: 'trash.restore',
    targetType: input.targetType,
    targetId: input.targetId,
    nowIso: deps.clock.now(),
  });
  if (!res.ok) {
    return err(res.error);
  }

  // Reschedule future reminders on restored incomplete tasks if permission granted.
  await reconcileReminderEffects(deps.notificationScheduler, res.value.effects);
  return ok(res.value.value);
}

export async function purgeTrashItem(
  deps: {
    readonly repository: Repository;
    readonly notificationScheduler: NotificationScheduler;
  },
  input: { readonly targetType: 'group' | 'list' | 'task'; readonly targetId: string },
): Promise<Result<void, AppError>> {
  const res = await deps.repository.execute({
    type: 'trash.purgeItem',
    targetType: input.targetType,
    targetId: input.targetId,
  });
  if (!res.ok) {
    return err(res.error);
  }

  await reconcileReminderEffects(deps.notificationScheduler, res.value.effects);
  return ok(undefined);
}

export async function emptyTrash(deps: {
  readonly repository: Repository;
  readonly notificationScheduler: NotificationScheduler;
}): Promise<Result<number, AppError>> {
  const res = await deps.repository.execute({ type: 'trash.empty' });
  if (!res.ok) {
    return err(res.error);
  }

  await reconcileReminderEffects(deps.notificationScheduler, res.value.effects);
  return ok(res.value.value);
}

/**
 * BR-05: Automatically purges items deleted more than 30 days ago.
 */
export async function runAutoPurge(deps: {
  readonly repository: Repository;
  readonly clock: Clock;
  readonly notificationScheduler: NotificationScheduler;
}): Promise<number> {
  const res = await deps.repository.execute({
    type: 'trash.autoPurge',
    nowIso: deps.clock.now(),
  });
  if (!res.ok) {
    return 0;
  }

  await reconcileReminderEffects(deps.notificationScheduler, res.value.effects);
  return res.value.value;
}

