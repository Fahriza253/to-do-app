import {
  FolderOpen,
  List as ListIcon,
  PencilSimple,
  Trash,
} from '@phosphor-icons/react';
import type React from 'react';
import { useState } from 'react';
import { useI18n } from '../i18n/i18n.tsx';
import {
  commitContainerRename,
  createInlineRenameState,
  type InlineRenameState,
} from '../workspace/container-tree.ts';
import { computeTaskReorderTargetIndex } from '../workspace/drag-and-drop.ts';
import { useWorkspace } from '../workspace/workspace-context.tsx';
import { ActionMenu, type ActionMenuItem } from './ActionMenu.tsx';
import { InlineRenameField } from './InlineRenameField.tsx';
import { MissedRemindersBanner } from './MissedRemindersBanner.tsx';
import { SettingsView } from './SettingsView.tsx';
import { TaskRow } from './TaskRow.tsx';
import { Tooltip } from './Tooltip.tsx';
import { TrashView } from './TrashView.tsx';
import {
  SearchViewContent,
  TaskListViewContent,
  type TaskRowRenderArgs,
  TodayViewContent,
  UpcomingViewContent,
} from './WorkspaceTaskViews.tsx';

/**
 * Main workspace pane hosting the view header, missed-reminders banner, and active view body
 * (Tasks/List, Today, Upcoming, Search, Trash, and Settings) with shared TaskRow wiring.
 */
export function WorkspaceMainPane({
  isSidebarOpen,
  sidebarId,
  sidebarToggleRef,
  onToggleSidebar,
}: {
  readonly isSidebarOpen: boolean;
  readonly sidebarId: string;
  readonly sidebarToggleRef: React.RefObject<HTMLButtonElement | null>;
  readonly onToggleSidebar: () => void;
}) {
  const { t } = useI18n();
  const { state, session, openMovePicker } = useWorkspace();
  const {
    bootstrap,
    listViewData,
    todayViewData,
    upcomingViewData,
    trashEntries,
    missedReminders,
    searchQuery,
    searchResults,
    selectedTaskDetail,
    route,
  } = state;

  const [headerRenaming, setHeaderRenaming] = useState<InlineRenameState | null>(null);
  const [taskDropTarget, setTaskDropTarget] = useState<{
    readonly taskId: string;
    readonly pos: 'above' | 'below';
  } | null>(null);

  const activeList = route.kind === 'list' ? listViewData.list : null;
  const activeHeaderRenaming =
    activeList &&
    headerRenaming?.kind === 'header-list' &&
    headerRenaming.id === activeList.id
      ? headerRenaming
      : null;
  const isTaskListRoute = route.kind === 'tasks' || route.kind === 'list';

  const viewTitle = (() => {
    switch (route.kind) {
      case 'tasks':
        return t('views.tasksTitle');
      case 'today':
        return t('views.todayTitle');
      case 'upcoming':
        return t('views.upcomingTitle');
      case 'trash':
        return t('views.trashTitle');
      case 'settings':
        return t('views.settingsTitle');
      case 'search':
        return t('views.searchTitle');
      case 'list':
        return activeList ? activeList.name : t('views.tasksTitle');
    }
  })();

  const handleTaskArrowNav = (direction: 'up' | 'down', currentEl: HTMLElement) => {
    const rows = Array.from(
      document.querySelectorAll<HTMLElement>('[data-task-row-id]'),
    );
    const idx = rows.indexOf(currentEl);
    if (idx === -1) return;
    const nextIdx = direction === 'down' ? idx + 1 : idx - 1;
    rows[nextIdx]?.focus();
  };

  const commitHeaderRename = async () => {
    if (!activeHeaderRenaming) return;
    const { nextState } = await commitContainerRename(
      activeHeaderRenaming,
      session.containers,
    );
    setHeaderRenaming(nextState);
  };

  const renderTaskRow = (args: TaskRowRenderArgs) => {
    if (!bootstrap) return null;
    return (
      <ConnectedTaskRow
        key={args.item.task.id}
        args={args}
        todayDate={bootstrap.todayDate}
        timeZone={bootstrap.timeZone}
        selected={selectedTaskDetail?.task.id === args.item.task.id}
        taskDropTarget={taskDropTarget}
        onTaskDropTargetChange={setTaskDropTarget}
        onArrowNavigate={handleTaskArrowNav}
      />
    );
  };

  const renderMainContent = () => {
    switch (route.kind) {
      case 'settings':
        if (!bootstrap) return null;
        return (
          <SettingsView
            settings={bootstrap.settings}
            onChangeLocale={(nextLocale) => void session.settings.changeLocale(nextLocale)}
            onChangeTheme={(nextTheme) => void session.settings.changeTheme(nextTheme)}
            onExportData={session.backup.exportData}
            onPickImportFile={session.backup.pickImportFile}
            onImportData={session.backup.importData}
          />
        );
      case 'today':
        return (
          <TodayViewContent
            todayViewData={todayViewData}
            onCreateTask={session.tasks.create}
            renderTaskRow={renderTaskRow}
          />
        );
      case 'upcoming':
        if (!bootstrap) return null;
        return (
          <UpcomingViewContent
            todayDate={bootstrap.todayDate}
            upcomingViewData={upcomingViewData}
            onCreateTask={session.tasks.create}
            renderTaskRow={renderTaskRow}
          />
        );
      case 'trash':
        return (
          <TrashView
            entries={trashEntries}
            onRestore={(entry) => void session.trash.restore(entry)}
            onDeleteForever={(entry) => void session.trash.purge(entry)}
            onEmptyTrash={() => void session.trash.empty()}
          />
        );
      case 'search':
        return (
          <SearchViewContent
            searchQuery={searchQuery}
            searchResults={searchResults}
            renderTaskRow={renderTaskRow}
          />
        );
      case 'tasks':
      case 'list':
        if (!bootstrap) return null;
        return (
          <TaskListViewContent
            routeKind={route.kind}
            viewTitle={viewTitle}
            listViewData={listViewData}
            onCreateTask={session.tasks.create}
            renderTaskRow={renderTaskRow}
          />
        );
    }
  };

  const headerListMenuItems: ActionMenuItem[] = activeList
    ? [
        {
          id: 'rename-header-list',
          label: t('tasks.rename'),
          icon: <PencilSimple size={18} weight="regular" />,
          onSelect: () =>
            setHeaderRenaming(
              createInlineRenameState('header-list', activeList.id, activeList.name),
            ),
        },
        {
          id: 'move-header-list',
          label: t('tasks.moveTo'),
          icon: <FolderOpen size={18} weight="regular" />,
          onSelect: () =>
            openMovePicker({
              kind: 'list',
              listId: activeList.id,
              currentGroupId: activeList.groupId,
            }),
        },
        {
          id: 'delete-header-list',
          label: t('tasks.delete'),
          icon: <Trash size={18} weight="regular" />,
          danger: true,
          dividerBefore: true,
          onSelect: () => void session.containers.deleteList(activeList.id),
        },
      ]
    : [];

  return (
    <main className="flex-1 min-w-0 h-full overflow-y-auto bg-[var(--color-bg-canvas)]">
      <div className="max-w-[var(--size-content-max)] px-[var(--space-6)] py-[var(--space-5)]">
        <header className="flex items-center justify-between gap-[var(--space-3)] mb-[var(--space-5)]">
          <div className="flex items-center gap-[var(--space-3)] min-w-0 flex-1">
            {/* Phone & tablet sidebar drawer toggle */}
            <span className="lg:hidden shrink-0">
              <Tooltip label={isSidebarOpen ? t('app.closeSidebar') : t('app.openSidebar')}>
                <button
                  ref={sidebarToggleRef}
                  type="button"
                  onClick={onToggleSidebar}
                  aria-label={isSidebarOpen ? t('app.closeSidebar') : t('app.openSidebar')}
                  aria-expanded={isSidebarOpen}
                  aria-controls={sidebarId}
                  className="touch-target motion-press inline-flex items-center justify-center w-[var(--size-control)] h-[var(--size-control)] -ml-[var(--space-2)] rounded-[var(--radius-md)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] cursor-pointer shrink-0"
                >
                  <ListIcon size={20} weight="regular" aria-hidden="true" />
                </button>
              </Tooltip>
            </span>

            {activeHeaderRenaming ? (
              <InlineRenameField
                draft={activeHeaderRenaming.draft}
                ariaLabel={t('tasks.rename')}
                errorMessage={
                  activeHeaderRenaming.errorKey !== null
                    ? t(activeHeaderRenaming.errorKey)
                    : null
                }
                autoFocusKey={`header-list:${activeHeaderRenaming.id}`}
                onChangeDraft={(next) =>
                  setHeaderRenaming((prev) =>
                    prev ? { ...prev, draft: next, errorKey: null } : null,
                  )
                }
                onCommit={commitHeaderRename}
                onCancel={() => setHeaderRenaming(null)}
              />
            ) : (
              <h1
                className="text-[var(--color-text-primary)] truncate"
                style={{
                  font: 'var(--text-title-view)',
                  letterSpacing: '-0.01em',
                  textWrap: 'balance',
                }}
              >
                {viewTitle}
              </h1>
            )}
          </div>

          {activeList && (
            <ActionMenu
              ariaLabel={t('views.listOptions')}
              items={headerListMenuItems}
            />
          )}
        </header>

        {bootstrap && (isTaskListRoute || route.kind === 'today' || route.kind === 'upcoming') && (
          <MissedRemindersBanner
            items={missedReminders}
            todayDate={bootstrap.todayDate}
            timeZone={bootstrap.timeZone}
            onOpenTask={session.tasks.openMissed}
            onDismissTask={(taskId) => void session.tasks.dismissMissed(taskId)}
            onDismissAll={() => void session.tasks.dismissAllMissed()}
          />
        )}

        {renderMainContent()}
      </div>
    </main>
  );
}

function ConnectedTaskRow({
  args,
  todayDate,
  timeZone,
  selected,
  taskDropTarget,
  onTaskDropTargetChange,
  onArrowNavigate,
}: {
  readonly args: TaskRowRenderArgs;
  readonly todayDate: string;
  readonly timeZone: string;
  readonly selected: boolean;
  readonly taskDropTarget: {
    readonly taskId: string;
    readonly pos: 'above' | 'below';
  } | null;
  readonly onTaskDropTargetChange: (
    next: { readonly taskId: string; readonly pos: 'above' | 'below' } | null,
  ) => void;
  readonly onArrowNavigate: (direction: 'up' | 'down', currentEl: HTMLElement) => void;
}) {
  const { session, dragging, setDragging, openMovePicker } = useWorkspace();
  const {
    item,
    idx = 0,
    totalCount = 1,
    orderedTaskIds,
    canReorder,
    showListName,
    matchLabel,
  } = args;

  return (
    <TaskRow
      item={item}
      todayDate={todayDate}
      timeZone={timeZone}
      selected={selected}
      showListName={showListName}
      matchLabel={matchLabel}
      canReorder={canReorder}
      isFirst={canReorder ? idx === 0 : true}
      isLast={canReorder ? idx === totalCount - 1 : true}
      dropIndicator={
        canReorder && taskDropTarget?.taskId === item.task.id ? taskDropTarget.pos : null
      }
      onSelect={(id) => session.tasks.select(id)}
      onToggleComplete={(id, done) => void session.tasks.toggleComplete(id, done)}
      onMoveTo={(taskId, currentListId) =>
        openMovePicker({ kind: 'task', taskId, currentListId })
      }
      onMoveUp={
        canReorder ? (id) => void session.tasks.reorder(id, idx - 1) : () => undefined
      }
      onMoveDown={
        canReorder ? (id) => void session.tasks.reorder(id, idx + 1) : () => undefined
      }
      onDelete={(id) => void session.tasks.delete(id)}
      onDragStartTask={(id, e) => {
        setDragging({ kind: 'task', id });
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', `task:${id}`);
      }}
      onDragOverTask={
        canReorder
          ? (id, e) => {
              if (dragging?.kind !== 'task' || dragging.id === id) return;
              e.preventDefault();
              const rect = e.currentTarget.getBoundingClientRect();
              const pos = e.clientY < rect.top + rect.height / 2 ? 'above' : 'below';
              onTaskDropTargetChange({ taskId: id, pos });
            }
          : () => undefined
      }
      onDropOnTask={
        canReorder && orderedTaskIds
          ? (id, e) => {
              e.preventDefault();
              if (dragging?.kind !== 'task' || dragging.id === id) {
                onTaskDropTargetChange(null);
                return;
              }
              const rect = e.currentTarget.getBoundingClientRect();
              const position = e.clientY < rect.top + rect.height / 2 ? 'above' : 'below';
              const targetIndex = computeTaskReorderTargetIndex({
                orderedTaskIds,
                draggedTaskId: dragging.id,
                targetIndexInList: idx,
                position,
              });
              onTaskDropTargetChange(null);
              const movingId = dragging.id;
              setDragging(null);
              void session.tasks.reorder(movingId, targetIndex);
            }
          : () => undefined
      }
      onDragEndTask={() => {
        setDragging(null);
        if (canReorder) onTaskDropTargetChange(null);
      }}
      onArrowNavigate={onArrowNavigate}
    />
  );
}
