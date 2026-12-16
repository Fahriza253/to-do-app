import {
  compareTasksByPosition,
  isTaskOverdueAtParts,
  type List,
  type Step,
  type Task,
} from '../../domain/index.ts';
import type { AppSnapshot, Clock } from '../ports/index.ts';
import { buildActiveListNameMap } from './helpers.ts';
import { defaultTextNormalizer, type TextNormalizer } from './text-normalizer.ts';
import type { SearchMatchField, SearchResultItem } from './types.ts';

/**
 * Global search query across task titles, step titles, and notes.
 * Ref: PRODUCT.md FR-SRC-01, FR-SRC-02, FR-TRS-06, NFR-PERF-01.
 */

export function projectSearchResults(
  tasks: readonly Task[],
  lists: readonly List[],
  steps: readonly Step[],
  rawQuery: string,
  clock: Clock,
  normalizer: TextNormalizer = defaultTextNormalizer,
): readonly SearchResultItem[] {
  const normalizedQuery = normalizer.normalize(rawQuery.trim());
  if (normalizedQuery.length === 0) {
    return [];
  }

  const nowParts = clock.toLocalParts(clock.now());

  const stepsByTask = new Map<string, Step[]>();
  for (const step of steps) {
    let arr = stepsByTask.get(step.taskId);
    if (!arr) {
      arr = [];
      stepsByTask.set(step.taskId, arr);
    }
    arr.push(step);
  }

  const listNames = buildActiveListNameMap(lists);
  const incomplete: SearchResultItem[] = [];
  const completed: SearchResultItem[] = [];

  for (const task of tasks) {
    if (task.deletedAt !== null) continue;

    const matchedIn: SearchMatchField[] = [];
    if (normalizer.normalize(task.title).includes(normalizedQuery)) {
      matchedIn.push('title');
    }

    const taskSteps = stepsByTask.get(task.id);
    if (
      taskSteps &&
      taskSteps.some((s) => normalizer.normalize(s.title).includes(normalizedQuery))
    ) {
      matchedIn.push('step');
    }

    if (
      task.note.length > 0 &&
      normalizer.normalize(task.note).includes(normalizedQuery)
    ) {
      matchedIn.push('note');
    }

    if (matchedIn.length === 0) continue;

    let completedSteps = 0;
    let totalSteps = 0;
    if (taskSteps) {
      totalSteps = taskSteps.length;
      for (const s of taskSteps) {
        if (s.isCompleted) completedSteps += 1;
      }
    }

    const overdue = isTaskOverdueAtParts(task, nowParts);
    const dueToday =
      !overdue && !task.isCompleted && task.dueDate === nowParts.date;

    const item: SearchResultItem = {
      task,
      matchedIn,
      listName: task.listId !== null ? (listNames.get(task.listId) ?? null) : null,
      isOverdue: overdue,
      isDueToday: dueToday,
      reminderLocalDate:
        task.reminderAt !== null ? clock.toLocalParts(task.reminderAt).date : null,
      stepCount: { completed: completedSteps, total: totalSteps },
    };

    if (task.isCompleted) completed.push(item);
    else incomplete.push(item);
  }

  incomplete.sort((a, b) => compareTasksByPosition(a.task, b.task));
  completed.sort((a, b) => compareTasksByPosition(a.task, b.task));

  return [...incomplete, ...completed];
}

export function searchTasks(
  snapshot: AppSnapshot,
  rawQuery: string,
  clock: Clock,
  normalizer: TextNormalizer = defaultTextNormalizer,
): readonly SearchResultItem[] {
  return projectSearchResults(
    snapshot.tasks,
    snapshot.lists,
    snapshot.steps,
    rawQuery,
    clock,
    normalizer,
  );
}
