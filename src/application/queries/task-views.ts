import {
  compareTasksByDueAndPosition,
  compareTasksByPosition,
  isTaskOverdueAtParts,
  type List,
  type Step,
  type Task,
} from '../../domain/index.ts';
import type { AppSnapshot, Clock } from '../ports/index.ts';
import {
  buildActiveListNameMap,
  buildStepSummaryMap,
  toTaskListItem,
} from './helpers.ts';
import type {
  ListViewData,
  TaskDetailData,
  TaskListItem,
  TodayViewData,
  UpcomingGroup,
  UpcomingViewData,
} from './types.ts';

/**
 * Pure projections for Tasks, List, Today, Upcoming, and TaskDetail views.
 * Ref: PRODUCT.md FR-VEW-01 to FR-VEW-06, FR-LST-09, FR-TSK-04, BR-10, BR-17.
 */

export function projectTasksViewData(
  tasks: readonly Task[],
  lists: readonly List[],
  steps: readonly Step[],
  clock: Clock,
): ListViewData {
  const nowParts = clock.toLocalParts(clock.now());
  const stepMap = buildStepSummaryMap(steps);
  const listNames = buildActiveListNameMap(lists);

  const standalone = tasks
    .filter((t) => t.deletedAt === null && t.listId === null)
    .sort(compareTasksByPosition);

  const incomplete: TaskListItem[] = [];
  const completed: TaskListItem[] = [];

  for (const task of standalone) {
    const item = toTaskListItem(task, stepMap, listNames, nowParts, clock);
    if (task.isCompleted) completed.push(item);
    else incomplete.push(item);
  }

  return { list: null, incomplete, completed };
}

export function getTasksViewData(
  snapshot: AppSnapshot,
  clock: Clock,
): ListViewData {
  return projectTasksViewData(snapshot.tasks, snapshot.lists, snapshot.steps, clock);
}

export function projectListViewData(
  list: List | null,
  tasks: readonly Task[],
  lists: readonly List[],
  steps: readonly Step[],
  clock: Clock,
  listId?: string,
): ListViewData {
  const resolvedList = list && list.deletedAt === null ? list : null;
  const targetListId = listId ?? resolvedList?.id;
  if (!targetListId) {
    return { list: null, incomplete: [], completed: [] };
  }

  const nowParts = clock.toLocalParts(clock.now());
  const stepMap = buildStepSummaryMap(steps);
  const listNames = buildActiveListNameMap(lists);

  const inList = tasks
    .filter((t) => t.deletedAt === null && t.listId === targetListId)
    .sort(compareTasksByPosition);

  const incomplete: TaskListItem[] = [];
  const completed: TaskListItem[] = [];

  for (const task of inList) {
    const item = toTaskListItem(task, stepMap, listNames, nowParts, clock);
    if (task.isCompleted) completed.push(item);
    else incomplete.push(item);
  }

  return { list: resolvedList, incomplete, completed };
}

export function getListViewData(
  snapshot: AppSnapshot,
  listId: string,
  clock: Clock,
): ListViewData {
  const activeList =
    snapshot.lists.find((l) => l.id === listId && l.deletedAt === null) ?? null;
  return projectListViewData(
    activeList,
    snapshot.tasks,
    snapshot.lists,
    snapshot.steps,
    clock,
    listId,
  );
}

export function projectTodayViewData(
  tasks: readonly Task[],
  lists: readonly List[],
  steps: readonly Step[],
  clock: Clock,
): TodayViewData {
  const nowParts = clock.toLocalParts(clock.now());
  const todayDate = nowParts.date;
  const stepMap = buildStepSummaryMap(steps);
  const listNames = buildActiveListNameMap(lists);

  const relevant = tasks
    .filter(
      (t) =>
        t.deletedAt === null &&
        !t.isCompleted &&
        t.dueDate !== null &&
        t.dueDate <= todayDate,
    )
    .sort(compareTasksByDueAndPosition);

  const overdue: TaskListItem[] = [];
  const today: TaskListItem[] = [];

  for (const task of relevant) {
    const item = toTaskListItem(task, stepMap, listNames, nowParts, clock);
    if (item.isOverdue) overdue.push(item);
    else today.push(item);
  }

  return { overdue, today };
}

export function getTodayViewData(
  snapshot: AppSnapshot,
  clock: Clock,
): TodayViewData {
  return projectTodayViewData(snapshot.tasks, snapshot.lists, snapshot.steps, clock);
}

export function projectUpcomingViewData(
  tasks: readonly Task[],
  lists: readonly List[],
  steps: readonly Step[],
  clock: Clock,
): UpcomingViewData {
  const nowParts = clock.toLocalParts(clock.now());
  const todayDate = nowParts.date;
  const stepMap = buildStepSummaryMap(steps);
  const listNames = buildActiveListNameMap(lists);

  const upcomingTasks = tasks
    .filter(
      (t) =>
        t.deletedAt === null &&
        !t.isCompleted &&
        t.dueDate !== null &&
        t.dueDate > todayDate,
    )
    .sort(compareTasksByDueAndPosition);

  const grouped = new Map<string, TaskListItem[]>();
  for (const task of upcomingTasks) {
    const date = task.dueDate!;
    const bucket = grouped.get(date) ?? [];
    bucket.push(toTaskListItem(task, stepMap, listNames, nowParts, clock));
    grouped.set(date, bucket);
  }

  const groups: UpcomingGroup[] = Array.from(grouped.entries())
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, items]) => ({ date, items }));

  return { groups };
}

export function getUpcomingViewData(
  snapshot: AppSnapshot,
  clock: Clock,
): UpcomingViewData {
  return projectUpcomingViewData(snapshot.tasks, snapshot.lists, snapshot.steps, clock);
}

export function projectTaskDetail(
  task: Task | null,
  steps: readonly Step[],
  list: List | null,
  clock: Clock,
): TaskDetailData | null {
  if (!task || task.deletedAt !== null) return null;

  const sortedSteps = steps
    .filter((s) => s.taskId === task.id)
    .sort((a, b) =>
      a.position !== b.position ? a.position - b.position : a.id.localeCompare(b.id),
    );

  const listName = list && list.deletedAt === null ? list.name : null;
  const nowParts = clock.toLocalParts(clock.now());
  const reminderLocalParts =
    task.reminderAt !== null ? clock.toLocalParts(task.reminderAt) : null;

  return {
    task,
    steps: sortedSteps,
    listName,
    reminderLocalParts,
    isOverdue: isTaskOverdueAtParts(task, nowParts),
  };
}

export function getTaskDetail(
  snapshot: AppSnapshot,
  taskId: string,
  clock: Clock,
): TaskDetailData | null {
  const task = snapshot.tasks.find((t) => t.id === taskId && t.deletedAt === null) ?? null;
  if (!task) return null;
  const list =
    task.listId !== null
      ? (snapshot.lists.find((l) => l.id === task.listId && l.deletedAt === null) ?? null)
      : null;
  return projectTaskDetail(task, snapshot.steps, list, clock);
}
