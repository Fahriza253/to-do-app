import {
  isTaskOverdueAtParts,
  type List,
  type LocalDateTimeParts,
  type Step,
  type Task,
} from '../../domain/index.ts';
import type { Clock } from '../ports/index.ts';
import type { StepSummary, TaskListItem } from './types.ts';

/**
 * Shared pure projection helpers used across view and search queries.
 */

export function buildStepSummaryMap(steps: readonly Step[]): Map<string, StepSummary> {
  const counts = new Map<string, { completed: number; total: number }>();
  for (const step of steps) {
    const prev = counts.get(step.taskId) ?? { completed: 0, total: 0 };
    counts.set(step.taskId, {
      completed: prev.completed + (step.isCompleted ? 1 : 0),
      total: prev.total + 1,
    });
  }
  return counts;
}

export function buildActiveListNameMap(lists: readonly List[]): Map<string, string> {
  const map = new Map<string, string>();
  for (const l of lists) {
    if (l.deletedAt === null) {
      map.set(l.id, l.name);
    }
  }
  return map;
}

export function toTaskListItem(
  task: Task,
  stepMap: Map<string, StepSummary>,
  listNames: Map<string, string>,
  nowParts: LocalDateTimeParts,
  clock: Clock,
): TaskListItem {
  const overdue = isTaskOverdueAtParts(task, nowParts);
  const dueToday =
    !overdue &&
    task.deletedAt === null &&
    !task.isCompleted &&
    task.dueDate === nowParts.date;

  return {
    task,
    steps: stepMap.get(task.id) ?? { completed: 0, total: 0 },
    listName: task.listId !== null ? (listNames.get(task.listId) ?? null) : null,
    isOverdue: overdue,
    isDueToday: dueToday,
    reminderLocalDate:
      task.reminderAt !== null ? clock.toLocalParts(task.reminderAt).date : null,
  };
}
