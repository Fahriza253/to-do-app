import type {
  AppError,
  AppServices,
  BootstrapState,
  ListViewData,
  MissedReminderItem,
  PickTextFileResult,
  RestoreOutcome,
  SchedulePresets,
  SearchResultItem,
  SidebarCounts,
  SidebarRootNode,
  TaskDetailData,
  TodayViewData,
  TrashEntry,
  UpcomingViewData,
} from "../../application/index.ts";
import type { Locale, ThemeMode } from "../../domain/index.ts";
import type { AppRoute } from "../routing/use-route.ts";
import type {
  FeedbackDescriptor,
  WorkspaceAnnouncement,
  WorkspaceSnackbar,
} from "./feedback.ts";
import type { WorkspaceRouter } from "./router.ts";

const EMPTY_COUNTS: SidebarCounts = {
  tasks: 0,
  today: 0,
  upcoming: 0,
  trash: 0,
  byListId: {},
};

const EMPTY_LIST_VIEW: ListViewData = {
  list: null,
  incomplete: [],
  completed: [],
};

export interface WorkspaceState {
  readonly loadError: boolean;
  readonly bootstrap: BootstrapState | null;
  readonly schedulePresets: SchedulePresets | null;
  readonly sidebarTree: readonly SidebarRootNode[];
  readonly counts: SidebarCounts;
  readonly listViewData: ListViewData;
  readonly loadedListId: string | null;
  readonly todayViewData: TodayViewData;
  readonly upcomingViewData: UpcomingViewData;
  readonly trashEntries: readonly TrashEntry[];
  readonly missedReminders: readonly MissedReminderItem[];
  readonly searchResults: readonly SearchResultItem[];
  readonly selectedTaskDetail: TaskDetailData | null;
  readonly selectedTaskId: string | null;
  readonly searchQuery: string;
  readonly route: AppRoute;
  readonly snackbar: WorkspaceSnackbar | null;
  readonly announcement: WorkspaceAnnouncement | null;
}

export interface WorkspaceSession {
  getState(): WorkspaceState;
  subscribe(listener: () => void): () => void;
  start(): () => void;
  dispose(): void;
  refreshAll(): Promise<void>;
  refreshTimeSensitive(): Promise<void>;
  resolveLocalDateTime(date: string, time: string): Promise<string>;
  readonly navigation: {
    navigate(next: AppRoute): void;
  };
  readonly search: {
    setQuery(query: string): void;
  };
  readonly containers: {
    createGroup(defaultName: string): Promise<string | null>;
    renameGroup(groupId: string, name: string): Promise<string | null>;
    deleteGroup(groupId: string): Promise<void>;
    reorderRootItem(
      itemType: "group" | "list",
      itemId: string,
      targetIndex: number,
    ): Promise<void>;
    createList(
      groupId: string | null,
      defaultName: string,
    ): Promise<string | null>;
    renameList(listId: string, name: string): Promise<string | null>;
    deleteList(listId: string): Promise<void>;
    moveList(
      listId: string,
      targetGroupId: string | null,
      targetIndex?: number,
    ): Promise<void>;
    groupUngroupedLists(
      sourceListId: string,
      targetListId: string,
      groupName: string,
    ): Promise<void>;
  };
  readonly tasks: {
    create(title: string): Promise<boolean>;
    select(taskId: string | null): void;
    toggleComplete(taskId: string, isCompleted: boolean): Promise<void>;
    updateTitle(taskId: string, title: string): Promise<string | null>;
    updateNote(taskId: string, note: string): Promise<string | null>;
    updateDueDateTime(
      taskId: string,
      dueDate: string | null,
      dueTime?: string | null,
    ): Promise<void>;
    updateReminder(
      taskId: string,
      reminderAt: string | null,
    ): Promise<string | null>;
    delete(taskId: string): Promise<void>;
    move(taskId: string, targetListId: string | null): Promise<void>;
    reorder(taskId: string, targetIndex: number): Promise<void>;
    openMissed(taskId: string): void;
    dismissMissed(taskId: string): Promise<void>;
    dismissAllMissed(): Promise<void>;
  };
  readonly steps: {
    create(taskId: string, title: string): Promise<boolean>;
    updateTitle(stepId: string, title: string): Promise<string | null>;
    toggleComplete(stepId: string, isCompleted: boolean): Promise<void>;
    delete(stepId: string): Promise<void>;
    reorder(stepId: string, targetIndex: number): Promise<void>;
    promote(stepId: string): Promise<void>;
  };
  readonly trash: {
    restore(entry: TrashEntry): Promise<void>;
    purge(entry: TrashEntry): Promise<void>;
    empty(): Promise<void>;
  };
  readonly backup: {
    exportData(): Promise<void>;
    pickImportFile(): Promise<PickTextFileResult>;
    importData(
      rawJson: string,
      mode: "merge" | "replace",
    ): Promise<AppError | null>;
  };
  readonly settings: {
    changeLocale(locale: Locale): Promise<void>;
    changeTheme(theme: ThemeMode): Promise<void>;
  };
  readonly feedback: {
    dismissSnackbar(): void;
  };
}

export function createWorkspaceSession({
  services,
  router,
}: {
  readonly services: AppServices;
  readonly router: WorkspaceRouter;
}): WorkspaceSession {
  let state: WorkspaceState = {
    loadError: false,
    bootstrap: null,
    schedulePresets: null,
    sidebarTree: [],
    counts: EMPTY_COUNTS,
    listViewData: EMPTY_LIST_VIEW,
    loadedListId: null,
    todayViewData: { overdue: [], today: [] },
    upcomingViewData: { groups: [] },
    trashEntries: [],
    missedReminders: [],
    searchResults: [],
    selectedTaskDetail: null,
    selectedTaskId: null,
    searchQuery: "",
    route: router.getRoute(),
    snackbar: null,
    announcement: null,
  };

  const listeners = new Set<() => void>();
  let snackbarSeq = 0;
  let announcementSeq = 0;
  let refreshSeq = 0;
  let routeViewSeq = 0;
  let detailSeq = 0;
  let startupRescheduled = false;
  let localMutationDepth = 0;
  let deferredExternalRefresh = false;
  let disposed = false;
  let cleanups: Array<() => void> = [];

  const runLocalMutation = async <T>(fn: () => Promise<T>): Promise<T> => {
    localMutationDepth += 1;
    try {
      return await fn();
    } finally {
      localMutationDepth -= 1;
      if (localMutationDepth === 0 && deferredExternalRefresh) {
        deferredExternalRefresh = false;
        void refreshAll();
      }
    }
  };

  const setState = (patch: Partial<WorkspaceState>) => {
    if (disposed) return;
    state = { ...state, ...patch };
    for (const listener of listeners) {
      listener();
    }
  };

  const showSnackbar = (
    feedback: FeedbackDescriptor,
    onUndo?: () => Promise<void>,
  ) => {
    snackbarSeq += 1;
    setState({
      snackbar: {
        id: String(snackbarSeq),
        feedback,
        onUndo,
      },
    });
  };

  const announce = (feedback: FeedbackDescriptor) => {
    announcementSeq += 1;
    setState({
      announcement: {
        id: announcementSeq,
        feedback,
      },
    });
  };

  const showRestoreFeedback = (outcome: RestoreOutcome) => {
    if (outcome.detachedToRoot) {
      showSnackbar({
        key:
          outcome.detachedKind === "task"
            ? "snackbar.restoreDetachedTask"
            : "snackbar.restoreDetachedList",
      });
    } else {
      showSnackbar({ key: "snackbar.restored" });
    }
  };

  const maybeRedirectMissingActiveList = () => {
    if (
      state.bootstrap &&
      state.route.kind === "list" &&
      state.loadedListId === state.route.listId &&
      state.listViewData.list === null
    ) {
      router.navigate({ kind: "tasks" });
    }
  };

  const fetchActiveRouteView = async (
    activeRoute: AppRoute,
    activeSearchQuery: string,
    seq: number,
  ): Promise<void> => {
    switch (activeRoute.kind) {
      case "tasks": {
        const data = await services.getTasksView();
        if (routeViewSeq === seq) {
          setState({ loadedListId: null, listViewData: data });
        }
        return;
      }
      case "list": {
        const targetListId = activeRoute.listId;
        const data = await services.getListView(targetListId);
        if (routeViewSeq === seq) {
          setState({ loadedListId: targetListId, listViewData: data });
          maybeRedirectMissingActiveList();
        }
        return;
      }
      case "today": {
        const data = await services.getTodayView();
        if (routeViewSeq === seq) {
          setState({ todayViewData: data });
        }
        return;
      }
      case "upcoming": {
        const data = await services.getUpcomingView();
        if (routeViewSeq === seq) {
          setState({ upcomingViewData: data });
        }
        return;
      }
      case "trash": {
        const data = await services.getTrashEntries();
        if (routeViewSeq === seq) {
          setState({ trashEntries: data });
        }
        return;
      }
      case "search": {
        const data =
          activeSearchQuery.trim().length > 0
            ? await services.searchTasks(activeSearchQuery)
            : [];
        if (routeViewSeq === seq) {
          setState({ searchResults: data });
        }
        return;
      }
      case "settings":
        return;
    }
  };

  const executeRefresh = async ({
    includeSidebarTree,
    onlyTimeSensitiveRoutes,
  }: {
    readonly includeSidebarTree: boolean;
    readonly onlyTimeSensitiveRoutes: boolean;
  }): Promise<void> => {
    deferredExternalRefresh = false;
    const globalSeq = ++refreshSeq;
    const currentRoute = state.route;
    const shouldRefreshRoute =
      !onlyTimeSensitiveRoutes ||
      (currentRoute.kind !== "trash" && currentRoute.kind !== "settings");
    const routeSeq = shouldRefreshRoute ? ++routeViewSeq : routeViewSeq;
    const currentTaskId = state.selectedTaskId;
    const currentDetailSeq = currentTaskId !== null ? ++detailSeq : detailSeq;

    let frame;
    try {
      frame = await services.getWorkspaceFrame({
        route: currentRoute,
        searchQuery: state.searchQuery,
        selectedTaskId: currentTaskId,
        includeSidebarTree,
        includeRouteView: shouldRefreshRoute,
      });
    } catch {
      if (!disposed && refreshSeq === globalSeq) {
        setState({ loadError: true });
      }
      return;
    }

    if (disposed) return;

    const globalPatch: Partial<WorkspaceState> =
      refreshSeq === globalSeq
        ? {
            loadError: false,
            bootstrap: frame.bootstrap,
            schedulePresets: frame.schedulePresets,
            ...(frame.sidebarTree !== null
              ? { sidebarTree: frame.sidebarTree }
              : {}),
            counts: frame.counts,
            missedReminders: frame.missedReminders,
          }
        : {};

    const routePatch: Partial<WorkspaceState> = (() => {
      if (
        !shouldRefreshRoute ||
        routeViewSeq !== routeSeq ||
        frame.routeView === null
      ) {
        return {};
      }
      switch (frame.routeView.kind) {
        case "tasks":
          return { loadedListId: null, listViewData: frame.routeView.data };
        case "list":
          return {
            loadedListId: frame.routeView.listId,
            listViewData: frame.routeView.data,
          };
        case "today":
          return { todayViewData: frame.routeView.data };
        case "upcoming":
          return { upcomingViewData: frame.routeView.data };
        case "trash":
          return { trashEntries: frame.routeView.data };
        case "search":
          return { searchResults: frame.routeView.data };
        case "settings":
          return {};
      }
    })();

    const detailPatch: Partial<WorkspaceState> =
      currentTaskId !== null && detailSeq === currentDetailSeq
        ? { selectedTaskDetail: frame.selectedTaskDetail }
        : {};

    const patch: Partial<WorkspaceState> = {
      ...globalPatch,
      ...routePatch,
      ...detailPatch,
    };

    if (Object.keys(patch).length > 0) {
      setState(patch);
    }

    if (refreshSeq === globalSeq) {
      if (includeSidebarTree && !startupRescheduled) {
        startupRescheduled = true;
        void services.reschedulePendingReminders();
      }
      maybeRedirectMissingActiveList();
    }
  };

  const refreshAll = (): Promise<void> =>
    executeRefresh({
      includeSidebarTree: true,
      onlyTimeSensitiveRoutes: false,
    });

  const refreshTimeSensitive = (): Promise<void> =>
    state.loadError
      ? Promise.resolve()
      : executeRefresh({
          includeSidebarTree: false,
          onlyTimeSensitiveRoutes: true,
        });

  const clearSelectedTask = () => {
    detailSeq += 1;
    setState({ selectedTaskId: null, selectedTaskDetail: null });
  };

  const selectTask = (taskId: string | null) => {
    const seq = ++detailSeq;
    const capturedRefreshSeq = refreshSeq;
    if (taskId === null) {
      setState({ selectedTaskId: null, selectedTaskDetail: null });
      return;
    }

    setState({ selectedTaskId: taskId });
    const hadMissedReminder = state.missedReminders.some(
      (item) => item.task.id === taskId,
    );

    void (async () => {
      await services.openTask(taskId);
      const [detail, nextMissed] = await Promise.all([
        services.getTaskDetail(taskId),
        hadMissedReminder
          ? services.getMissedReminders()
          : Promise.resolve(null),
      ]);
      if (disposed) return;

      const patch: Partial<WorkspaceState> = {
        ...(detailSeq === seq ? { selectedTaskDetail: detail } : {}),
        ...(nextMissed !== null && refreshSeq === capturedRefreshSeq
          ? { missedReminders: nextMissed }
          : {}),
      };
      if (Object.keys(patch).length > 0) {
        setState(patch);
      }
    })();
  };

  const start = (): (() => void) => {
    if (cleanups.length > 0) {
      return () => {
        for (const fn of cleanups) fn();
        cleanups = [];
      };
    }

    const unsubRouter = router.subscribe((nextRoute) => {
      const prevRoute = state.route;
      const routeChanged =
        prevRoute.kind !== nextRoute.kind ||
        (prevRoute.kind === "list" &&
          nextRoute.kind === "list" &&
          prevRoute.listId !== nextRoute.listId);
      setState({ route: nextRoute });
      if (routeChanged) {
        const seq = ++routeViewSeq;
        void fetchActiveRouteView(nextRoute, state.searchQuery, seq);
      }
    });

    const unsubRepo = services.subscribe(() => {
      if (state.loadError) return;
      if (localMutationDepth > 0) {
        deferredExternalRefresh = true;
        return;
      }
      void refreshAll();
    });

    const unsubOpenTask = services.subscribeOpenTask((taskId) => {
      void runLocalMutation(async () => {
        const outcome = await services.openTask(taskId);
        if (!outcome) return;

        const currentRoute = state.route;
        if (
          currentRoute.kind === "trash" ||
          currentRoute.kind === "settings" ||
          currentRoute.kind === "search"
        ) {
          router.navigate(
            outcome.listId !== null
              ? { kind: "list", listId: outcome.listId }
              : { kind: "tasks" },
          );
        }
        setState({ selectedTaskId: outcome.taskId });
        await refreshAll();
      });
    });

    cleanups = [unsubRouter, unsubRepo, unsubOpenTask];
    void refreshAll();

    return () => {
      for (const fn of cleanups) fn();
      cleanups = [];
    };
  };

  return {
    getState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start,
    dispose: () => {
      for (const fn of cleanups) fn();
      cleanups = [];
      listeners.clear();
      disposed = true;
    },
    refreshAll,
    refreshTimeSensitive,
    resolveLocalDateTime: (date, time) =>
      services.resolveLocalDateTime(date, time),

    navigation: {
      navigate: (next) => {
        clearSelectedTask();
        router.navigate(next);
      },
    },

    search: {
      setQuery: (query) => {
        setState({ searchQuery: query });
        if (state.route.kind === "search") {
          const seq = ++routeViewSeq;
          void fetchActiveRouteView(state.route, query, seq);
        }
      },
    },

    containers: {
      createGroup: (defaultName) =>
        runLocalMutation(async () => {
          const res = await services.createGroup({ name: defaultName });
          if (!res.ok) return null;
          await refreshAll();
          return res.value.id;
        }),
      renameGroup: (groupId, name) =>
        runLocalMutation(async () => {
          const res = await services.renameGroup({ groupId, name });
          if (!res.ok) return `errors.${res.error.code}`;
          await refreshAll();
          return null;
        }),
      deleteGroup: (groupId) =>
        runLocalMutation(async () => {
          const res = await services.deleteGroup({ groupId });
          if (!res.ok) return;
          await refreshAll();

          const { affectedListCount, affectedTaskCount } = res.value;
          const feedback: FeedbackDescriptor =
            affectedListCount === 0 && affectedTaskCount === 0
              ? { key: "snackbar.groupDeletedEmpty" }
              : affectedTaskCount === 0
                ? { key: "snackbar.groupDeletedListsOnly", affectedListCount }
                : {
                    key: "snackbar.groupDeletedWithChildren",
                    affectedListCount,
                    affectedTaskCount,
                  };

          showSnackbar(feedback, () =>
            runLocalMutation(async () => {
              await services.restoreFromTrash({
                targetType: "group",
                targetId: groupId,
              });
              await refreshAll();
            }),
          );
        }),
      reorderRootItem: (itemType, itemId, targetIndex) =>
        runLocalMutation(async () => {
          const res = await services.reorderRootItem({
            itemType,
            itemId,
            targetIndex,
          });
          if (res.ok) await refreshAll();
        }),
      createList: (groupId, defaultName) =>
        runLocalMutation(async () => {
          const res = await services.createList({ name: defaultName, groupId });
          if (!res.ok) return null;
          await refreshAll();
          return res.value.id;
        }),
      renameList: (listId, name) =>
        runLocalMutation(async () => {
          const res = await services.renameList({ listId, name });
          if (!res.ok) return `errors.${res.error.code}`;
          await refreshAll();
          return null;
        }),
      deleteList: (listId) =>
        runLocalMutation(async () => {
          const res = await services.deleteList({ listId });
          if (!res.ok) return;
          if (state.route.kind === "list" && state.route.listId === listId) {
            clearSelectedTask();
            router.navigate({ kind: "tasks" });
          }
          await refreshAll();

          const { affectedTaskCount } = res.value;
          const feedback: FeedbackDescriptor =
            affectedTaskCount === 0
              ? { key: "snackbar.listDeletedEmpty" }
              : { key: "snackbar.listDeletedWithTasks", affectedTaskCount };

          showSnackbar(feedback, () =>
            runLocalMutation(async () => {
              await services.restoreFromTrash({
                targetType: "list",
                targetId: listId,
              });
              await refreshAll();
            }),
          );
        }),
      moveList: (listId, targetGroupId, targetIndex) =>
        runLocalMutation(async () => {
          const res = await services.moveList({
            listId,
            targetGroupId,
            targetIndex,
          });
          if (!res.ok) return;
          await refreshAll();
          if (res.value.targetGroupName !== null || targetGroupId === null) {
            announce({
              key: "nav.movedTo",
              targetName: res.value.targetGroupName,
              fallbackKey: "movePicker.noGroup",
            });
          }
        }),
      groupUngroupedLists: (sourceListId, targetListId, groupName) =>
        runLocalMutation(async () => {
          const res = await services.groupUngroupedLists({
            sourceListId,
            targetListId,
            groupName,
          });
          if (!res.ok) return;
          await refreshAll();
          announce({ key: "nav.groupedLists", name: groupName });
        }),
    },

    tasks: {
      create: (title) =>
        runLocalMutation(async () => {
          const activeRoute = state.route;
          const context =
            activeRoute.kind === "list"
              ? ({ kind: "list", listId: activeRoute.listId } as const)
              : activeRoute.kind === "today"
                ? ({ kind: "today" } as const)
                : activeRoute.kind === "upcoming"
                  ? ({ kind: "upcoming" } as const)
                  : ({ kind: "tasks" } as const);
          const res = await services.createTask({ title, context });
          if (!res.ok) return false;
          await refreshAll();
          return true;
        }),
      select: selectTask,
      toggleComplete: (taskId, isCompleted) =>
        runLocalMutation(async () => {
          const res = await services.toggleTaskCompletion({
            taskId,
            isCompleted,
          });
          if (res.ok) await refreshAll();
        }),
      updateTitle: (taskId, title) =>
        runLocalMutation(async () => {
          const res = await services.updateTask({ taskId, title });
          if (!res.ok) return `errors.${res.error.code}`;
          await refreshAll();
          return null;
        }),
      updateNote: (taskId, note) =>
        runLocalMutation(async () => {
          const res = await services.updateTask({ taskId, note });
          if (!res.ok) return `errors.${res.error.code}`;
          await refreshAll();
          return null;
        }),
      updateDueDateTime: (taskId, dueDate, dueTime) =>
        runLocalMutation(async () => {
          const res = await services.updateTask({
            taskId,
            dueDate,
            ...(dueTime !== undefined ? { dueTime } : {}),
          });
          if (res.ok) await refreshAll();
        }),
      updateReminder: (taskId, reminderAt) =>
        runLocalMutation(async () => {
          const res = await services.updateTask({ taskId, reminderAt });
          if (!res.ok) return `errors.${res.error.code}`;
          await refreshAll();
          return null;
        }),
      delete: (taskId) =>
        runLocalMutation(async () => {
          const res = await services.deleteTask({ taskId });
          if (!res.ok) return;
          if (state.selectedTaskId === taskId) {
            clearSelectedTask();
          }
          await refreshAll();

          showSnackbar({ key: "snackbar.taskDeleted" }, () =>
            runLocalMutation(async () => {
              await services.restoreFromTrash({
                targetType: "task",
                targetId: taskId,
              });
              await refreshAll();
            }),
          );
        }),
      move: (taskId, targetListId) =>
        runLocalMutation(async () => {
          const res = await services.moveTask({ taskId, targetListId });
          if (!res.ok) return;
          await refreshAll();
          if (res.value.targetListName !== null || targetListId === null) {
            announce({
              key: "nav.movedTo",
              targetName: res.value.targetListName,
              fallbackKey: "movePicker.noList",
            });
          }
        }),
      reorder: (taskId, targetIndex) =>
        runLocalMutation(async () => {
          const res = await services.reorderTask({ taskId, targetIndex });
          if (res.ok) await refreshAll();
        }),
      openMissed: (taskId) => {
        selectTask(taskId);
      },
      dismissMissed: (taskId) =>
        runLocalMutation(async () => {
          await services.markReminderFired({ taskIds: [taskId] });
          await refreshAll();
        }),
      dismissAllMissed: () =>
        runLocalMutation(async () => {
          const ids = state.missedReminders.map((m) => m.task.id);
          if (ids.length === 0) return;
          await services.markReminderFired({ taskIds: ids });
          await refreshAll();
        }),
    },

    steps: {
      create: (taskId, title) =>
        runLocalMutation(async () => {
          const res = await services.createStep({ taskId, title });
          if (!res.ok) return false;
          await refreshAll();
          return true;
        }),
      updateTitle: (stepId, title) =>
        runLocalMutation(async () => {
          const res = await services.updateStepTitle({ stepId, title });
          if (!res.ok) return `errors.${res.error.code}`;
          await refreshAll();
          return null;
        }),
      toggleComplete: (stepId, isCompleted) =>
        runLocalMutation(async () => {
          const res = await services.toggleStepCompletion({
            stepId,
            isCompleted,
          });
          if (res.ok) await refreshAll();
        }),
      delete: (stepId) =>
        runLocalMutation(async () => {
          const res = await services.deleteStep({ stepId });
          if (!res.ok) return;
          const deletedStep = res.value;
          await refreshAll();

          showSnackbar({ key: "snackbar.stepDeleted" }, () =>
            runLocalMutation(async () => {
              await services.restoreDeletedStep({ step: deletedStep });
              await refreshAll();
            }),
          );
        }),
      reorder: (stepId, targetIndex) =>
        runLocalMutation(async () => {
          const res = await services.reorderStep({ stepId, targetIndex });
          if (res.ok) await refreshAll();
        }),
      promote: (stepId) =>
        runLocalMutation(async () => {
          const res = await services.promoteStepToTask({ stepId });
          if (!res.ok) return;
          await refreshAll();
          showSnackbar({ key: "snackbar.promotedToTask" });
        }),
    },

    trash: {
      restore: (entry) =>
        runLocalMutation(async () => {
          const res = await services.restoreFromTrash({
            targetType: entry.kind,
            targetId: entry.id,
          });
          if (!res.ok) return;
          await refreshAll();
          showRestoreFeedback(res.value);
        }),
      purge: (entry) =>
        runLocalMutation(async () => {
          const res = await services.purgeTrashItem({
            targetType: entry.kind,
            targetId: entry.id,
          });
          if (res.ok) await refreshAll();
        }),
      empty: () =>
        runLocalMutation(async () => {
          const res = await services.emptyTrash();
          if (!res.ok) return;
          await refreshAll();
          showSnackbar({ key: "snackbar.trashEmptied" });
        }),
    },

    backup: {
      exportData: async () => {
        const res = await services.exportBackup();
        if (!res.ok) {
          showSnackbar({ key: "snackbar.exportFailed" });
          return;
        }
        if (res.value !== null) {
          showSnackbar({ key: "snackbar.exported" });
        }
      },
      pickImportFile: () => services.pickBackupFile(),
      importData: (rawJson, mode) =>
        runLocalMutation(async () => {
          const res = await services.importBackup({ rawJson, mode });
          if (!res.ok) return res.error;
          clearSelectedTask();
          await refreshAll();
          showSnackbar({
            key:
              mode === "replace"
                ? "snackbar.importedReplace"
                : "snackbar.importedMerge",
          });
          return null;
        }),
    },

    settings: {
      changeLocale: (locale) =>
        runLocalMutation(async () => {
          const res = await services.updateSettings({ locale });
          if (res.ok) await refreshAll();
        }),
      changeTheme: (theme) =>
        runLocalMutation(async () => {
          const res = await services.updateSettings({ theme });
          if (res.ok) await refreshAll();
        }),
    },

    feedback: {
      dismissSnackbar: () => {
        setState({ snackbar: null });
      },
    },
  };
}
