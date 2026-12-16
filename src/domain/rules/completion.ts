import { compareIsoInstants } from '../datetime/index.ts';
import type { Step, Task } from '../entities/index.ts';

/**
 * Task and step completion transition rules.
 * Ref: PRODUCT.md BR-06, BR-16, FR-STP-07, FR-STP-08, AC-09.
 */

export function applyTaskCompletion(
  task: Task,
  isCompleted: boolean,
  nowIso: string,
): Task {
  if (isCompleted) {
    return {
      ...task,
      isCompleted: true,
      completedAt: nowIso,
      updatedAt: nowIso,
    };
  }

  // BR-06: If un-completed and reminderAt is already in the past, mark as fired so it does not re-deliver.
  const pastReminder =
    task.reminderAt !== null && compareIsoInstants(task.reminderAt, nowIso) <= 0;

  return {
    ...task,
    isCompleted: false,
    completedAt: null,
    reminderFiredAt: pastReminder ? (task.reminderFiredAt ?? nowIso) : task.reminderFiredAt,
    updatedAt: nowIso,
  };
}

export function applyStepCompletion(
  step: Step,
  isCompleted: boolean,
  nowIso: string,
): Step {
  return {
    ...step,
    isCompleted,
    updatedAt: nowIso,
  };
}
