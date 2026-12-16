import {
  compareIsoInstants,
  computeReminderPresets,
  isValidIsoUtc,
  type ReminderPresets,
  type TimeZoneProjector,
} from '../datetime/index.ts';
import type { Task } from '../entities/index.ts';
import { err, ok, type Result } from '../result.ts';

/**
 * Reminder validation, scheduling eligibility, and missed-reminder rules.
 * Ref: PRODUCT.md BR-06, BR-07, BR-08, BR-15, AC-07, AC-08, AC-09.
 */

export type ReminderValidationError = 'INVALID_REMINDER_AT' | 'REMINDER_IN_PAST';

export function getReminderPresets(
  nowIso: string,
  timeZone: string,
  projector: TimeZoneProjector,
): ReminderPresets {
  return computeReminderPresets(nowIso, timeZone, projector);
}

export function validateReminderInstant(
  reminderAt: string,
  nowIso: string,
): Result<string, ReminderValidationError> {
  if (!isValidIsoUtc(reminderAt)) {
    return err('INVALID_REMINDER_AT');
  }
  if (compareIsoInstants(reminderAt, nowIso) <= 0) {
    return err('REMINDER_IN_PAST');
  }
  return ok(reminderAt);
}

export function isReminderMissed(
  task: Pick<Task, 'deletedAt' | 'isCompleted' | 'reminderAt' | 'reminderFiredAt'>,
  nowIso: string,
): boolean {
  if (
    task.deletedAt !== null ||
    task.isCompleted ||
    task.reminderAt === null ||
    task.reminderFiredAt !== null
  ) {
    return false;
  }
  return compareIsoInstants(task.reminderAt, nowIso) <= 0;
}

export function canScheduleReminder(
  task: Pick<Task, 'deletedAt' | 'isCompleted' | 'reminderAt' | 'reminderFiredAt'>,
  nowIso: string,
): boolean {
  if (
    task.deletedAt !== null ||
    task.isCompleted ||
    task.reminderAt === null ||
    task.reminderFiredAt !== null
  ) {
    return false;
  }
  return compareIsoInstants(task.reminderAt, nowIso) > 0;
}
