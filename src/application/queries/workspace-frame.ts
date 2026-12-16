import type {
  AppSnapshot,
  Clock,
  NotificationPermissionState,
  NotificationScheduler,
  Repository,
} from '../ports/index.ts';
import { searchTasks } from './search.ts';
import { getSidebarCounts, getSidebarTree } from './sidebar.ts';
import {
  getListViewData,
  getTaskDetail,
  getTasksViewData,
  getTodayViewData,
  getUpcomingViewData,
} from './task-views.ts';
import { defaultTextNormalizer, type TextNormalizer } from './text-normalizer.ts';
import {
  getSchedulePresets,
  getTrashEntries,
  projectMissedReminders,
} from './trash-and-reminders.ts';
import type {
  WorkspaceFrame,
  WorkspaceFrameInput,
  WorkspaceRouteTarget,
  WorkspaceRouteViewData,
} from './types.ts';

/**
 * Composite workspace-refresh query module.
 * Reads persistence once per refresh and projects every requested Workspace Session
 * slice from a single consistent snapshot.
 */

function projectRouteView(
  snapshot: AppSnapshot,
  clock: Clock,
  route: WorkspaceRouteTarget,
  searchQuery: string,
  normalizer: TextNormalizer,
): WorkspaceRouteViewData {
  switch (route.kind) {
    case 'tasks':
      return { kind: 'tasks', data: getTasksViewData(snapshot, clock) };
    case 'list':
      return {
        kind: 'list',
        listId: route.listId,
        data: getListViewData(snapshot, route.listId, clock),
      };
    case 'today':
      return { kind: 'today', data: getTodayViewData(snapshot, clock) };
    case 'upcoming':
      return { kind: 'upcoming', data: getUpcomingViewData(snapshot, clock) };
    case 'trash':
      return { kind: 'trash', data: getTrashEntries(snapshot) };
    case 'search':
      return {
        kind: 'search',
        data:
          searchQuery.trim().length > 0
            ? searchTasks(snapshot, searchQuery, clock, normalizer)
            : [],
      };
    case 'settings':
      return { kind: 'settings' };
  }
}

export function projectWorkspaceFrame(
  snapshot: AppSnapshot,
  clock: Clock,
  notificationPermission: NotificationPermissionState,
  input: WorkspaceFrameInput,
  normalizer: TextNormalizer = defaultTextNormalizer,
): WorkspaceFrame {
  const activeTasks = snapshot.tasks.filter((t) => t.deletedAt === null);

  return {
    bootstrap: {
      settings: snapshot.settings,
      timeZone: clock.timeZone(),
      todayDate: clock.todayDate(),
      nowIso: clock.now(),
      notificationPermission,
    },
    schedulePresets: getSchedulePresets(clock),
    sidebarTree: input.includeSidebarTree ? getSidebarTree(snapshot) : null,
    counts: getSidebarCounts(snapshot, clock),
    missedReminders: projectMissedReminders(activeTasks, clock),
    routeView: input.includeRouteView
      ? projectRouteView(snapshot, clock, input.route, input.searchQuery, normalizer)
      : null,
    selectedTaskDetail:
      input.selectedTaskId !== null
        ? getTaskDetail(snapshot, input.selectedTaskId, clock)
        : null,
  };
}

export async function fetchWorkspaceFrame(
  repository: Repository,
  clock: Clock,
  notificationScheduler: NotificationScheduler,
  input: WorkspaceFrameInput,
  normalizer: TextNormalizer = defaultTextNormalizer,
): Promise<WorkspaceFrame> {
  const [snapshot, permission] = await Promise.all([
    repository.getSnapshot(),
    notificationScheduler.getPermission(),
  ]);
  return projectWorkspaceFrame(snapshot, clock, permission, input, normalizer);
}
