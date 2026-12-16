import type {
  DueDatePresets,
  Group,
  List,
  LocalDateTimeParts,
  ReminderPresets,
  Settings,
  Step,
  Task,
} from '../../domain/index.ts';
import type { NotificationPermissionState } from '../ports/index.ts';

/**
 * Read-only query DTOs and view models consumed by UI and composition root.
 * Ref: PRODUCT.md FR-VEW-01 to FR-VEW-06, FR-LST-09, FR-TRS-02, FR-SRC-01.
 */

export interface StepSummary {
  readonly completed: number;
  readonly total: number;
}

export interface TaskListItem {
  readonly task: Task;
  readonly steps: StepSummary;
  readonly listName: string | null;
  readonly isOverdue: boolean;
  readonly isDueToday: boolean;
  readonly reminderLocalDate: string | null;
}

export interface TaskDetailData {
  readonly task: Task;
  readonly steps: readonly Step[];
  readonly listName: string | null;
  readonly reminderLocalParts: LocalDateTimeParts | null;
  readonly isOverdue: boolean;
}

export interface ListViewData {
  readonly list: List | null;
  readonly incomplete: readonly TaskListItem[];
  readonly completed: readonly TaskListItem[];
}

export interface TodayViewData {
  readonly overdue: readonly TaskListItem[];
  readonly today: readonly TaskListItem[];
}

export interface UpcomingGroup {
  readonly date: string;
  readonly items: readonly TaskListItem[];
}

export interface UpcomingViewData {
  readonly groups: readonly UpcomingGroup[];
}

export interface TrashEntry {
  readonly id: string;
  readonly kind: 'group' | 'list' | 'task';
  readonly name: string;
  readonly deletedAt: string;
  readonly childListCount: number;
  readonly childTaskCount: number;
}

export interface SidebarCounts {
  readonly tasks: number;
  readonly today: number;
  readonly upcoming: number;
  readonly trash: number;
  readonly byListId: Readonly<Record<string, number>>;
}

export type SidebarRootNode =
  | {
      readonly kind: 'group';
      readonly group: Group;
      readonly lists: readonly List[];
    }
  | {
      readonly kind: 'list';
      readonly list: List;
    };

export interface MissedReminderItem {
  readonly task: Task;
  readonly reminderLocalDate: string | null;
}

export interface SchedulePresets {
  readonly todayDate: string;
  readonly due: DueDatePresets;
  readonly reminder: ReminderPresets;
}

export interface BootstrapState {
  readonly settings: Settings;
  readonly timeZone: string;
  readonly todayDate: string;
  readonly nowIso: string;
  readonly notificationPermission: NotificationPermissionState;
}

export type SearchMatchField = 'title' | 'step' | 'note';

export interface SearchResultItem {
  readonly task: Task;
  readonly matchedIn: readonly SearchMatchField[];
  readonly listName: string | null;
  readonly isOverdue: boolean;
  readonly isDueToday: boolean;
  readonly reminderLocalDate: string | null;
  readonly stepCount: StepSummary;
}

export interface OpenTaskOutcome {
  readonly taskId: string;
  readonly listId: string | null;
}

export type WorkspaceRouteTarget =
  | { readonly kind: 'tasks' }
  | { readonly kind: 'today' }
  | { readonly kind: 'upcoming' }
  | { readonly kind: 'trash' }
  | { readonly kind: 'settings' }
  | { readonly kind: 'search' }
  | { readonly kind: 'list'; readonly listId: string };

export interface WorkspaceFrameInput {
  readonly route: WorkspaceRouteTarget;
  readonly searchQuery: string;
  readonly selectedTaskId: string | null;
  readonly includeSidebarTree: boolean;
  readonly includeRouteView: boolean;
}

export type WorkspaceRouteViewData =
  | { readonly kind: 'tasks'; readonly data: ListViewData }
  | { readonly kind: 'list'; readonly listId: string; readonly data: ListViewData }
  | { readonly kind: 'today'; readonly data: TodayViewData }
  | { readonly kind: 'upcoming'; readonly data: UpcomingViewData }
  | { readonly kind: 'trash'; readonly data: readonly TrashEntry[] }
  | { readonly kind: 'search'; readonly data: readonly SearchResultItem[] }
  | { readonly kind: 'settings' };

export interface WorkspaceFrame {
  readonly bootstrap: BootstrapState;
  readonly schedulePresets: SchedulePresets;
  readonly sidebarTree: readonly SidebarRootNode[] | null;
  readonly counts: SidebarCounts;
  readonly missedReminders: readonly MissedReminderItem[];
  readonly routeView: WorkspaceRouteViewData | null;
  readonly selectedTaskDetail: TaskDetailData | null;
}
