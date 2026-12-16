import { isReminderMissed, type Task } from '../../domain/index.ts';
import type { Clock, NotificationScheduler, Repository } from '../ports/index.ts';
import { runAtomicValue } from '../use-cases/atomic-mutation.ts';
import { projectSearchResults } from './search.ts';
import { projectSidebarCounts, projectSidebarTree } from './sidebar.ts';
import {
  projectListViewData,
  projectTaskDetail,
  projectTasksViewData,
  projectTodayViewData,
  projectUpcomingViewData,
} from './task-views.ts';
import { defaultTextNormalizer, type TextNormalizer } from './text-normalizer.ts';
import {
  getSchedulePresets,
  projectMissedReminders,
  projectTrashEntries,
} from './trash-and-reminders.ts';
import type {
  BootstrapState,
  ListViewData,
  MissedReminderItem,
  OpenTaskOutcome,
  SchedulePresets,
  SearchResultItem,
  SidebarCounts,
  SidebarRootNode,
  TaskDetailData,
  TodayViewData,
  TrashEntry,
  UpcomingViewData,
} from './types.ts';

/**
 * Async repository-backed query orchestrators mirroring future Tauri IPC commands.
 */

export async function fetchBootstrapState(
  repository: Repository,
  clock: Clock,
  notificationScheduler: NotificationScheduler,
): Promise<BootstrapState> {
  const [settings, notificationPermission] = await Promise.all([
    repository.getSettings(),
    notificationScheduler.getPermission(),
  ]);
  return {
    settings,
    timeZone: clock.timeZone(),
    todayDate: clock.todayDate(),
    nowIso: clock.now(),
    notificationPermission,
  };
}

export async function fetchSidebarTree(
  repository: Repository,
): Promise<readonly SidebarRootNode[]> {
  const [groups, lists] = await Promise.all([
    repository.listActiveGroups(),
    repository.listActiveLists(),
  ]);
  return projectSidebarTree(groups, lists);
}

export async function fetchSidebarCounts(
  repository: Repository,
  clock: Clock,
): Promise<SidebarCounts> {
  const [tasks, groups, lists] = await Promise.all([
    repository.listAllTasks(),
    repository.listAllGroups(),
    repository.listAllLists(),
  ]);
  return projectSidebarCounts(tasks, groups, lists, clock);
}

export async function fetchTasksView(
  repository: Repository,
  clock: Clock,
): Promise<ListViewData> {
  const [tasks, lists, steps] = await Promise.all([
    repository.listActiveTasks({ listId: null }),
    repository.listActiveLists(),
    repository.listAllSteps(),
  ]);
  return projectTasksViewData(tasks, lists, steps, clock);
}

export async function fetchListView(
  repository: Repository,
  clock: Clock,
  listId: string,
): Promise<ListViewData> {
  const [list, tasks, lists, steps] = await Promise.all([
    repository.getListById(listId),
    repository.listActiveTasks({ listId }),
    repository.listActiveLists(),
    repository.listAllSteps(),
  ]);
  return projectListViewData(list, tasks, lists, steps, clock, listId);
}

export async function fetchTodayView(
  repository: Repository,
  clock: Clock,
): Promise<TodayViewData> {
  const [tasks, lists, steps] = await Promise.all([
    repository.listActiveTasks(),
    repository.listActiveLists(),
    repository.listAllSteps(),
  ]);
  return projectTodayViewData(tasks, lists, steps, clock);
}

export async function fetchUpcomingView(
  repository: Repository,
  clock: Clock,
): Promise<UpcomingViewData> {
  const [tasks, lists, steps] = await Promise.all([
    repository.listActiveTasks(),
    repository.listActiveLists(),
    repository.listAllSteps(),
  ]);
  return projectUpcomingViewData(tasks, lists, steps, clock);
}

export async function fetchTaskDetail(
  repository: Repository,
  clock: Clock,
  taskId: string,
): Promise<TaskDetailData | null> {
  const task = await repository.getTaskById(taskId);
  if (!task || task.deletedAt !== null) {
    return null;
  }

  const [steps, list] = await Promise.all([
    repository.listStepsByTaskId(task.id),
    task.listId !== null ? repository.getListById(task.listId) : Promise.resolve(null),
  ]);
  return projectTaskDetail(task, steps, list, clock);
}

export async function fetchTrashEntries(
  repository: Repository,
): Promise<readonly TrashEntry[]> {
  const [groups, lists, tasks] = await Promise.all([
    repository.listAllGroups(),
    repository.listAllLists(),
    repository.listAllTasks(),
  ]);
  return projectTrashEntries(groups, lists, tasks);
}

export async function fetchMissedReminders(
  repository: Repository,
  clock: Clock,
): Promise<readonly MissedReminderItem[]> {
  const activeTasks = await repository.listActiveTasks();
  return projectMissedReminders(activeTasks, clock);
}

export async function fetchSearchResults(
  repository: Repository,
  clock: Clock,
  query: string,
  normalizer: TextNormalizer = defaultTextNormalizer,
): Promise<readonly SearchResultItem[]> {
  if (query.trim().length === 0) {
    return [];
  }

  const [tasks, lists, steps] = await Promise.all([
    repository.listActiveTasks(),
    repository.listActiveLists(),
    repository.listAllSteps(),
  ]);
  return projectSearchResults(tasks, lists, steps, query, clock, normalizer);
}

export async function fetchSchedulePresets(clock: Clock): Promise<SchedulePresets> {
  return getSchedulePresets(clock);
}

/**
 * Selects a task cleanly for detail display / notification click, acknowledging
 * any missed reminder on the task atomically when opened.
 */
export async function openTask(
  deps: { readonly repository: Repository; readonly clock: Clock },
  taskId: string,
): Promise<OpenTaskOutcome | null> {
  return runAtomicValue(deps, ({ snapshot, now }) => {
    const task = snapshot.tasks.find((t) => t.id === taskId);
    if (!task || task.deletedAt !== null) {
      return { result: null };
    }

    const outcome: OpenTaskOutcome = {
      taskId: task.id,
      listId: task.listId,
    };

    if (!isReminderMissed(task, now)) {
      return { result: outcome };
    }

    const updated: Task = {
      ...task,
      reminderFiredAt: now,
      updatedAt: now,
    };

    return {
      delta: { tasks: [updated] },
      result: outcome,
    };
  });
}
