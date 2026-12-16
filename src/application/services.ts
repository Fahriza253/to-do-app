import type {
  Group,
  List,
  Locale,
  Result,
  Settings,
  Step,
  Task,
  ThemeMode,
} from '../domain/index.ts';
import type { AppError } from './errors.ts';
import type {
  Clock,
  FileGateway,
  IdGenerator,
  NotificationPermissionState,
  NotificationScheduler,
  PickTextFileResult,
  Repository,
} from './ports/index.ts';
import {
  fetchBootstrapState,
  fetchListView,
  fetchMissedReminders,
  fetchSchedulePresets,
  fetchSearchResults,
  fetchSidebarCounts,
  fetchSidebarTree,
  fetchTaskDetail,
  fetchTasksView,
  fetchTodayView,
  fetchTrashEntries,
  fetchUpcomingView,
  fetchWorkspaceFrame,
  openTask,
  type BootstrapState,
  type ListViewData,
  type MissedReminderItem,
  type OpenTaskOutcome,
  type SchedulePresets,
  type SearchResultItem,
  type SidebarCounts,
  type SidebarRootNode,
  type TaskDetailData,
  type TodayViewData,
  type TrashEntry,
  type UpcomingViewData,
  type WorkspaceFrame,
  type WorkspaceFrameInput,
} from './queries/index.ts';
import {
  createGroup,
  createList,
  createStep,
  createTask,
  deleteGroup,
  deleteList,
  deleteStep,
  deleteTask,
  emptyTrash,
  exportBackup,
  groupUngroupedLists,
  importBackupFromJson,
  markReminderFired,
  moveList,
  moveTask,
  promoteStepToTask,
  purgeTrashItem,
  renameGroup,
  renameList,
  reorderRootItem,
  reorderStep,
  reorderTask,
  reschedulePendingReminders,
  restoreDeletedStep,
  restoreFromTrash,
  toggleStepCompletion,
  toggleTaskCompletion,
  updateSettings,
  updateStepTitle,
  updateTask,
  type DeleteGroupOutcome,
  type DeleteListOutcome,
  type DeleteTaskOutcome,
  type MoveListOutcome,
  type MoveTaskOutcome,
  type QuickAddContext,
  type RestoreOutcome,
  type UpdateTaskInput,
  type UpdateTaskOutcome,
} from './use-cases/index.ts';

/**
 * Async application interface consumed by UI and wired by production/test adapters.
 * Keeps UI components free of infrastructure imports and raw AppSnapshot state (PRODUCT.md 10.2).
 */
export interface AppServices {
  // Lifecycle & subscription
  subscribe(listener: () => void): () => void;
  dispose(): void;

  // Time & bootstrap
  getBootstrapState(): Promise<BootstrapState>;
  getSchedulePresets(): Promise<SchedulePresets>;
  resolveLocalDateTime(date: string, time: string): Promise<string>;

  // Async Queries (IPC-ready, no AppSnapshot)
  getWorkspaceFrame(input: WorkspaceFrameInput): Promise<WorkspaceFrame>;
  getSidebarTree(): Promise<readonly SidebarRootNode[]>;
  getSidebarCounts(): Promise<SidebarCounts>;
  getTasksView(): Promise<ListViewData>;
  getListView(listId: string): Promise<ListViewData>;
  getTodayView(): Promise<TodayViewData>;
  getUpcomingView(): Promise<UpcomingViewData>;
  getTrashEntries(): Promise<readonly TrashEntry[]>;
  getTaskDetail(taskId: string): Promise<TaskDetailData | null>;
  getMissedReminders(): Promise<readonly MissedReminderItem[]>;
  searchTasks(query: string): Promise<readonly SearchResultItem[]>;

  // Groups (FR-GRP)
  createGroup(input: { readonly name: string }): Promise<Result<Group, AppError>>;
  renameGroup(input: { readonly groupId: string; readonly name: string }): Promise<Result<Group, AppError>>;
  deleteGroup(input: { readonly groupId: string }): Promise<Result<DeleteGroupOutcome, AppError>>;
  reorderRootItem(input: {
    readonly itemType: 'group' | 'list';
    readonly itemId: string;
    readonly targetIndex: number;
  }): Promise<Result<void, AppError>>;

  // Lists (FR-LST)
  createList(input: { readonly name: string; readonly groupId?: string | null }): Promise<Result<List, AppError>>;
  renameList(input: { readonly listId: string; readonly name: string }): Promise<Result<List, AppError>>;
  deleteList(input: { readonly listId: string }): Promise<Result<DeleteListOutcome, AppError>>;
  moveList(input: {
    readonly listId: string;
    readonly targetGroupId: string | null;
    readonly targetIndex?: number;
  }): Promise<Result<MoveListOutcome, AppError>>;
  groupUngroupedLists(input: {
    readonly sourceListId: string;
    readonly targetListId: string;
    readonly groupName: string;
  }): Promise<Result<{ readonly group: Group; readonly lists: readonly List[] }, AppError>>;

  // Tasks (FR-TSK, FR-NOT)
  createTask(input: {
    readonly title: string;
    readonly context?: QuickAddContext;
    readonly listId?: string | null;
    readonly dueDate?: string | null;
  }): Promise<Result<Task, AppError>>;
  updateTask(input: UpdateTaskInput): Promise<Result<UpdateTaskOutcome, AppError>>;
  toggleTaskCompletion(input: {
    readonly taskId: string;
    readonly isCompleted?: boolean;
  }): Promise<Result<Task, AppError>>;
  deleteTask(input: { readonly taskId: string }): Promise<Result<DeleteTaskOutcome, AppError>>;
  moveTask(input: {
    readonly taskId: string;
    readonly targetListId: string | null;
    readonly targetIndex?: number;
  }): Promise<Result<MoveTaskOutcome, AppError>>;
  reorderTask(input: { readonly taskId: string; readonly targetIndex: number }): Promise<Result<Task, AppError>>;

  // Steps (FR-STP)
  createStep(input: { readonly taskId: string; readonly title: string }): Promise<Result<Step, AppError>>;
  updateStepTitle(input: { readonly stepId: string; readonly title: string }): Promise<Result<Step, AppError>>;
  toggleStepCompletion(input: {
    readonly stepId: string;
    readonly isCompleted?: boolean;
  }): Promise<Result<Step, AppError>>;
  deleteStep(input: { readonly stepId: string }): Promise<Result<Step, AppError>>;
  restoreDeletedStep(input: { readonly step: Step }): Promise<Result<Step, AppError>>;
  reorderStep(input: { readonly stepId: string; readonly targetIndex: number }): Promise<Result<Step, AppError>>;
  promoteStepToTask(input: { readonly stepId: string }): Promise<Result<Task, AppError>>;

  // Trash, Undo & Restore (FR-GRP-03, FR-LST-05, FR-TSK-07, FR-TRS)
  restoreFromTrash(input: {
    readonly targetType: 'group' | 'list' | 'task';
    readonly targetId: string;
  }): Promise<Result<RestoreOutcome, AppError>>;
  purgeTrashItem(input: {
    readonly targetType: 'group' | 'list' | 'task';
    readonly targetId: string;
  }): Promise<Result<void, AppError>>;
  emptyTrash(): Promise<Result<number, AppError>>;

  // Reminders & Notifications (FR-REM)
  openTask(taskId: string): Promise<OpenTaskOutcome | null>;
  markReminderFired(input: { readonly taskIds: readonly string[] }): Promise<Result<readonly Task[], AppError>>;
  reschedulePendingReminders(): Promise<number>;
  getNotificationPermission(): Promise<NotificationPermissionState>;
  subscribeOpenTask(listener: (taskId: string) => void): () => void;

  // Data Export & Import (FR-DAT)
  exportBackup(): Promise<Result<string | null, AppError>>;
  pickBackupFile(): Promise<PickTextFileResult>;
  importBackup(input: {
    readonly rawJson: string;
    readonly mode: 'merge' | 'replace';
  }): Promise<Result<{ readonly importedTaskCount: number }, AppError>>;

  // Settings (M2)
  updateSettings(input: {
    readonly locale?: Locale;
    readonly theme?: ThemeMode;
  }): Promise<Result<Settings, AppError>>;
}

export interface AppServicePorts {
  readonly repository: Repository;
  readonly clock: Clock;
  readonly idGenerator: IdGenerator;
  readonly notificationScheduler: NotificationScheduler;
  readonly fileGateway: FileGateway;
  readonly subscribeOpenTask: (listener: (taskId: string) => void) => () => void;
  readonly onDispose?: () => void;
}

export function createAppServicesFromPorts(ports: AppServicePorts): AppServices {
  const {
    repository,
    clock,
    idGenerator,
    notificationScheduler,
    fileGateway,
    subscribeOpenTask,
    onDispose,
  } = ports;

  return {
    subscribe: (listener) => repository.subscribe(listener),
    dispose: () => {
      onDispose?.();
      repository.dispose?.();
    },

    getBootstrapState: () => fetchBootstrapState(repository, clock, notificationScheduler),
    getSchedulePresets: () => fetchSchedulePresets(clock),
    resolveLocalDateTime: async (date, time) => clock.localToUtcIso(date, time),

    getWorkspaceFrame: (input) =>
      fetchWorkspaceFrame(repository, clock, notificationScheduler, input),
    getSidebarTree: () => fetchSidebarTree(repository),
    getSidebarCounts: () => fetchSidebarCounts(repository, clock),
    getTasksView: () => fetchTasksView(repository, clock),
    getListView: (listId) => fetchListView(repository, clock, listId),
    getTodayView: () => fetchTodayView(repository, clock),
    getUpcomingView: () => fetchUpcomingView(repository, clock),
    getTrashEntries: () => fetchTrashEntries(repository),
    getTaskDetail: (taskId) => fetchTaskDetail(repository, clock, taskId),
    getMissedReminders: () => fetchMissedReminders(repository, clock),
    searchTasks: (query) => fetchSearchResults(repository, clock, query),

    createGroup: (input) => createGroup({ repository, clock, idGenerator }, input),
    renameGroup: (input) => renameGroup({ repository, clock }, input),
    deleteGroup: (input) =>
      deleteGroup({ repository, clock, idGenerator, notificationScheduler }, input),
    reorderRootItem: (input) => reorderRootItem({ repository, clock }, input),

    createList: (input) => createList({ repository, clock, idGenerator }, input),
    renameList: (input) => renameList({ repository, clock }, input),
    deleteList: (input) =>
      deleteList({ repository, clock, idGenerator, notificationScheduler }, input),
    moveList: (input) => moveList({ repository, clock }, input),
    groupUngroupedLists: (input) =>
      groupUngroupedLists({ repository, clock, idGenerator }, input),

    createTask: (input) => createTask({ repository, clock, idGenerator }, input),
    updateTask: (input) =>
      updateTask({ repository, clock, notificationScheduler }, input),
    toggleTaskCompletion: (input) =>
      toggleTaskCompletion({ repository, clock, notificationScheduler }, input),
    deleteTask: (input) =>
      deleteTask({ repository, clock, idGenerator, notificationScheduler }, input),
    moveTask: (input) => moveTask({ repository, clock }, input),
    reorderTask: (input) => reorderTask({ repository, clock }, input),

    createStep: (input) => createStep({ repository, clock, idGenerator }, input),
    updateStepTitle: (input) => updateStepTitle({ repository, clock }, input),
    toggleStepCompletion: (input) => toggleStepCompletion({ repository, clock }, input),
    deleteStep: (input) => deleteStep({ repository }, input),
    restoreDeletedStep: (input) => restoreDeletedStep({ repository, clock }, input),
    reorderStep: (input) => reorderStep({ repository, clock }, input),
    promoteStepToTask: (input) =>
      promoteStepToTask({ repository, clock, idGenerator }, input),

    restoreFromTrash: (input) =>
      restoreFromTrash({ repository, clock, notificationScheduler }, input),
    purgeTrashItem: (input) =>
      purgeTrashItem({ repository, notificationScheduler }, input),
    emptyTrash: () => emptyTrash({ repository, notificationScheduler }),

    openTask: (taskId) => openTask({ repository, clock }, taskId),
    markReminderFired: (input) => markReminderFired({ repository, clock }, input),
    reschedulePendingReminders: () =>
      reschedulePendingReminders({ repository, clock, notificationScheduler }),
    getNotificationPermission: () => notificationScheduler.getPermission(),
    subscribeOpenTask,

    exportBackup: () => exportBackup({ repository, clock, fileGateway }),
    pickBackupFile: () => fileGateway.pickTextFile('.json,application/json'),
    importBackup: (input) =>
      importBackupFromJson({ repository, clock, notificationScheduler }, input),

    updateSettings: (input) => updateSettings({ repository }, input),
  };
}
