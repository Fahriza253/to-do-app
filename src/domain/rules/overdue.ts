import {
  getLocalDateTimeParts,
  type LocalDateTimeParts,
  type TimeZoneProjector,
} from '../datetime/index.ts';
import type { Task } from '../entities/index.ts';

/**
 * Overdue evaluation and view sorting rules.
 * Ref: PRODUCT.md BR-10, BR-17, AC-10.
 */

export function isTaskOverdueAtParts(
  task: Pick<Task, 'deletedAt' | 'isCompleted' | 'dueDate' | 'dueTime'>,
  nowParts: Pick<LocalDateTimeParts, 'date' | 'time'>,
): boolean {
  if (task.deletedAt !== null || task.isCompleted || task.dueDate === null) {
    return false;
  }
  if (task.dueDate < nowParts.date) {
    return true;
  }
  if (task.dueDate > nowParts.date) {
    return false;
  }
  // Due date is today: overdue only if dueTime is set and earlier than current local time.
  return task.dueTime !== null && task.dueTime < nowParts.time;
}

export function isTaskOverdue(
  task: Pick<Task, 'deletedAt' | 'isCompleted' | 'dueDate' | 'dueTime'>,
  nowIso: string,
  timeZone: string,
  projector: TimeZoneProjector,
): boolean {
  if (task.deletedAt !== null || task.isCompleted || task.dueDate === null) {
    return false;
  }
  return isTaskOverdueAtParts(task, getLocalDateTimeParts(nowIso, timeZone, projector));
}

export function compareTasksByPosition(
  a: Pick<Task, 'position' | 'id'>,
  b: Pick<Task, 'position' | 'id'>,
): number {
  if (a.position !== b.position) {
    return a.position - b.position;
  }
  return a.id.localeCompare(b.id);
}

/**
 * BR-17: Sorted by dueDate, then dueTime (tasks without time last), then position.
 */
export function compareTasksByDueAndPosition(
  a: Pick<Task, 'dueDate' | 'dueTime' | 'position' | 'id'>,
  b: Pick<Task, 'dueDate' | 'dueTime' | 'position' | 'id'>,
): number {
  const dateA = a.dueDate ?? '9999-99-99';
  const dateB = b.dueDate ?? '9999-99-99';
  if (dateA !== dateB) {
    return dateA < dateB ? -1 : 1;
  }

  if (a.dueTime !== b.dueTime) {
    if (a.dueTime === null) return 1;
    if (b.dueTime === null) return -1;
    return a.dueTime < b.dueTime ? -1 : 1;
  }

  return compareTasksByPosition(a, b);
}
