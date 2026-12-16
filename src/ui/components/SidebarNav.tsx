import {
  CalendarBlank,
  CaretRight,
  DotsSixVertical,
  FolderPlus,
  GearSix,
  House,
  List as ListIcon,
  Plus,
  Sun,
  Trash,
  X,
} from '@phosphor-icons/react';
import type React from 'react';
import { useCallback, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatNumber } from '../i18n/formatters.ts';
import { useI18n } from '../i18n/i18n.tsx';
import { useClickRenameIntent } from '../interaction/use-click-rename-intent.ts';
import {
  useSidebarDrag,
  type ActiveSidebarDrag,
} from '../interaction/use-sidebar-drag.ts';
import type { AppRoute } from '../routing/use-route.ts';
import {
  collapseGroupInSet,
  commitContainerRename,
  createBrowserCollapsedGroupsStorage,
  createInlineRenameState,
  expandGroupInSet,
  findSidebarRenameTarget,
  formatSidebarTargetKey,
  loadCollapsedGroupSet,
  parseSidebarTargetKey,
  resolveTreeKeyboardNavigation,
  toggleGroupCollapsedSet,
  type InlineRenameState,
  type SidebarTargetKey,
} from '../workspace/container-tree.ts';
import {
  canAcceptSidebarDrop,
  executeSidebarDropAction,
  resolveSidebarDropAction,
  type DragPayload,
  type DropPlacement,
  type SidebarDropTarget,
} from '../workspace/drag-and-drop.ts';
import { useWorkspace } from '../workspace/workspace-context.tsx';
import { InlineRenameField } from './InlineRenameField.tsx';
import { SidebarSearchBox } from './SidebarSearchBox.tsx';
import {
  SidebarGroupItem,
  SidebarInsertionLine,
  SidebarItem,
  SidebarListItem,
} from './SidebarTreeNodes.tsx';
import { Tooltip } from './Tooltip.tsx';

const BROWSER_COLLAPSED_STORAGE = createBrowserCollapsedGroupsStorage();

/**
 * Primary navigation sidebar with search, smart views, Task Container tree (Groups & Lists),
 * Trash, and Settings links (C-02, FR-GRP, FR-LST, ADR-003, ADR-012, ADR-024).
 */
export function SidebarNav({
  onSelectRoute,
  onCloseMobileOrTabletDrawers,
  searchInputRef,
}: {
  readonly onSelectRoute: (next: AppRoute) => void;
  readonly onCloseMobileOrTabletDrawers: () => void;
  readonly searchInputRef: React.RefObject<HTMLInputElement | null>;
}) {
  const { locale, t } = useI18n();
  const { state, session, dragging, setDragging } = useWorkspace();
  const { sidebarTree, counts, searchQuery, route } = state;

  const [renaming, setRenaming] = useState<InlineRenameState | null>(null);
  const [sidebarDropHighlight, setSidebarDropHighlight] = useState<string | null>(null);
  const [collapsedGroupIds, setCollapsedGroupIds] = useState<ReadonlySet<string>>(() =>
    loadCollapsedGroupSet(BROWSER_COLLAPSED_STORAGE),
  );

  const toggleGroupExpanded = useCallback((groupId: string) => {
    setCollapsedGroupIds((prev) =>
      toggleGroupCollapsedSet(prev, groupId, BROWSER_COLLAPSED_STORAGE),
    );
  }, []);

  const expandGroup = useCallback((groupId: string) => {
    setCollapsedGroupIds((prev) =>
      expandGroupInSet(prev, groupId, BROWSER_COLLAPSED_STORAGE),
    );
  }, []);

  const collapseGroup = useCallback((groupId: string) => {
    setCollapsedGroupIds((prev) =>
      collapseGroupInSet(prev, groupId, BROWSER_COLLAPSED_STORAGE),
    );
  }, []);

  const startSidebarRenameByKey = useCallback(
    (targetKey: SidebarTargetKey) => {
      const next = findSidebarRenameTarget(sidebarTree, targetKey);
      if (next) setRenaming(next);
    },
    [sidebarTree],
  );

  const {
    isPendingPrimary: isSidebarPendingPrimary,
    getTriggerProps: getSidebarTriggerProps,
    enterRename: enterSidebarRenameIntent,
    clearIntent: clearSidebarIntent,
  } = useClickRenameIntent<SidebarTargetKey>({
    onPrimaryAction: (targetKey) => {
      const parsed = parseSidebarTargetKey(targetKey);
      if (parsed.kind === 'group') {
        toggleGroupExpanded(parsed.id);
      } else {
        onSelectRoute({ kind: 'list', listId: parsed.id });
      }
    },
    onRenameIntent: startSidebarRenameByKey,
  });

  const openSidebarRename = (
    kind: 'group' | 'list',
    id: string,
    originalName: string,
  ) => {
    enterSidebarRenameIntent(formatSidebarTargetKey(kind, id));
    setRenaming(createInlineRenameState(kind, id, originalName));
  };

  const commitRename = async () => {
    if (!renaming) return;
    const { nextState, committed } = await commitContainerRename(
      renaming,
      session.containers,
    );
    setRenaming(nextState);
    if (committed) clearSidebarIntent();
  };

  const cancelRename = () => {
    setRenaming(null);
    clearSidebarIntent();
  };

  const handleTreeKeyDown = (e: React.KeyboardEvent<HTMLUListElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target || target.tagName === 'INPUT') return;

    const treeItems = Array.from(
      e.currentTarget.querySelectorAll<HTMLElement>('[data-tree-focus]'),
    );
    const currentIndex = treeItems.indexOf(target);
    const groupId = target.dataset.treeGroupId;
    const command = resolveTreeKeyboardNavigation({
      key: e.key,
      currentIndex,
      itemCount: treeItems.length,
      groupId,
      parentGroupId: target.dataset.treeParentGroupId,
      isGroupCollapsed: groupId ? collapsedGroupIds.has(groupId) : undefined,
    });
    if (!command) return;

    e.preventDefault();
    if (command.kind === 'focus-index') {
      treeItems[command.index]?.focus();
    } else if (command.kind === 'expand-group') {
      expandGroup(command.groupId);
    } else if (command.kind === 'collapse-group') {
      collapseGroup(command.groupId);
    } else {
      const parentBtn = e.currentTarget.querySelector<HTMLElement>(
        `[data-tree-group-id="${command.groupId}"]`,
      );
      parentBtn?.focus();
    }
  };

  const handleCreateGroupAndRename = async () => {
    const newId = await session.containers.createGroup(t('nav.newGroup'));
    if (!newId) return;
    openSidebarRename('group', newId, t('nav.newGroup'));
  };

  const handleCreateListAndRename = async (groupId: string | null) => {
    if (groupId !== null) expandGroup(groupId);
    const newId = await session.containers.createList(groupId, t('nav.newList'));
    if (!newId) return;
    onSelectRoute({ kind: 'list', listId: newId });
    openSidebarRename('list', newId, t('nav.newList'));
  };

  const handleSidebarDrop = (
    e: React.DragEvent<HTMLElement>,
    dropTarget: SidebarDropTarget,
  ) => {
    e.preventDefault();
    if (dropTarget.kind === 'child-list') e.stopPropagation();
    setSidebarDropHighlight(null);
    const action = resolveSidebarDropAction(dragging, dropTarget, t('nav.newGroup'));
    setDragging(null);
    if (action) void executeSidebarDropAction(action, session, expandGroup);
  };

  const handlePointerCommitDrop = useCallback(
    (payload: DragPayload, dropTarget: SidebarDropTarget) => {
      const action = resolveSidebarDropAction(payload, dropTarget, t('nav.newGroup'));
      if (action) void executeSidebarDropAction(action, session, expandGroup);
    },
    [expandGroup, session, t],
  );

  const renderInlineRenameInput = (renameState: InlineRenameState) => (
    <InlineRenameField
      draft={renameState.draft}
      ariaLabel={t('tasks.rename')}
      errorMessage={renameState.errorKey !== null ? t(renameState.errorKey) : null}
      autoFocusKey={`${renameState.kind}:${renameState.id}`}
      onChangeDraft={(next) =>
        setRenaming((prev) => (prev ? { ...prev, draft: next, errorKey: null } : null))
      }
      onCommit={commitRename}
      onCancel={cancelRename}
    />
  );

  return (
    <div className="flex flex-col h-full p-[var(--space-3)] bg-[var(--color-bg-sidebar)] select-none">
      <SidebarDrawerHeader onClose={onCloseMobileOrTabletDrawers} />

      <SidebarSearchBox
        searchQuery={searchQuery}
        routeKind={route.kind}
        searchInputRef={searchInputRef}
        onChangeQuery={(q) => session.search.setQuery(q)}
        onNavigateSearch={() => session.navigation.navigate({ kind: 'search' })}
        onCloseMobileOrTabletDrawers={onCloseMobileOrTabletDrawers}
      />

      <SidebarSmartViews
        sidebarDropHighlight={sidebarDropHighlight}
        onSetDropHighlight={setSidebarDropHighlight}
        onSelectRoute={onSelectRoute}
        onSidebarDrop={handleSidebarDrop}
      />

      <hr className="my-[var(--space-3)] border-0 border-t border-[var(--color-border-hairline)]" />

      <SidebarContainersTree
        collapsedGroupIds={collapsedGroupIds}
        renaming={renaming}
        sidebarDropHighlight={sidebarDropHighlight}
        isSidebarPendingPrimary={isSidebarPendingPrimary}
        getSidebarTriggerProps={getSidebarTriggerProps}
        onTreeKeyDown={handleTreeKeyDown}
        onSetDropHighlight={setSidebarDropHighlight}
        onSidebarDrop={handleSidebarDrop}
        onPointerCommitDrop={handlePointerCommitDrop}
        onExpandGroup={expandGroup}
        onClearSidebarIntent={clearSidebarIntent}
        onOpenRename={openSidebarRename}
        onCreateListInGroup={(groupId) => void handleCreateListAndRename(groupId)}
        renderInlineRename={renderInlineRenameInput}
      />

      <SidebarFooterActions
        route={route}
        trashCount={counts.trash}
        onCreateList={() => void handleCreateListAndRename(null)}
        onCreateGroup={() => void handleCreateGroupAndRename()}
        onSelectRoute={onSelectRoute}
      />
    </div>
  );
}

function SidebarContainersTree({
  collapsedGroupIds,
  renaming,
  sidebarDropHighlight,
  isSidebarPendingPrimary,
  getSidebarTriggerProps,
  onTreeKeyDown,
  onSetDropHighlight,
  onSidebarDrop,
  onPointerCommitDrop,
  onExpandGroup,
  onClearSidebarIntent,
  onOpenRename,
  onCreateListInGroup,
  renderInlineRename,
}: {
  readonly collapsedGroupIds: ReadonlySet<string>;
  readonly renaming: InlineRenameState | null;
  readonly sidebarDropHighlight: string | null;
  readonly isSidebarPendingPrimary: (key: SidebarTargetKey) => boolean;
  readonly getSidebarTriggerProps: (
    key: SidebarTargetKey,
  ) => ReturnType<ReturnType<typeof useClickRenameIntent<SidebarTargetKey>>['getTriggerProps']>;
  readonly onTreeKeyDown: (e: React.KeyboardEvent<HTMLUListElement>) => void;
  readonly onSetDropHighlight: (key: string | null) => void;
  readonly onSidebarDrop: (
    e: React.DragEvent<HTMLElement>,
    dropTarget: SidebarDropTarget,
  ) => void;
  readonly onPointerCommitDrop: (
    payload: DragPayload,
    dropTarget: SidebarDropTarget,
  ) => void;
  readonly onExpandGroup: (groupId: string) => void;
  readonly onClearSidebarIntent: () => void;
  readonly onOpenRename: (kind: 'group' | 'list', id: string, originalName: string) => void;
  readonly onCreateListInGroup: (groupId: string) => void;
  readonly renderInlineRename: (state: InlineRenameState) => React.ReactNode;
}) {
  const { t } = useI18n();
  const { state, session, dragging, setDragging, openMovePicker } = useWorkspace();
  const { sidebarTree, route, counts } = state;

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const { activeDrag, dropPreview, overlayRef, beginRowPointerDown } = useSidebarDrag({
    scrollContainerRef,
    rootLength: sidebarTree.length,
    onCommitDrop: onPointerCommitDrop,
    onExpandGroup,
    onDragActivate: onClearSidebarIntent,
    onDraggingPayloadChange: setDragging,
  });

  const activeDraggedKey = activeDrag
    ? `${activeDrag.item.kind}:${activeDrag.item.id}`
    : null;
  const isAnySidebarDragActive = activeDrag !== null;
  const pointerHighlightKey =
    dropPreview && !dropPreview.isInvalid ? dropPreview.highlightKey : null;
  const pointerPlacement =
    dropPreview && !dropPreview.isInvalid ? dropPreview.placement : null;

  return (
    <div ref={scrollContainerRef} className="flex-1 overflow-y-auto min-h-0">
      <div
        className="px-[var(--space-3)] py-[var(--space-1)] text-[var(--color-text-tertiary)]"
        style={{ font: 'var(--text-caption-medium)' }}
      >
        {t('nav.listsSection')}
      </div>

      {sidebarTree.length === 0 ? (
        <p
          className="px-[var(--space-3)] py-[var(--space-2)] text-[var(--color-text-tertiary)]"
          style={{ font: 'var(--text-caption)' }}
        >
          {t('nav.noListsYet')}
        </p>
      ) : (
        <ul
          role="tree"
          aria-label={t('nav.listsSection')}
          onKeyDown={onTreeKeyDown}
          className="relative py-[var(--space-1)] space-y-[var(--space-0-5)]"
        >
          {sidebarTree.map((node, rootIndex) => {
            if (node.kind === 'list') {
              const list = node.list;
              const listKey: SidebarTargetKey = `list:${list.id}`;
              const dropTarget: SidebarDropTarget = {
                kind: 'root-list',
                listId: list.id,
                rootIndex,
              };
              const htmlTaskDropHighlight = sidebarDropHighlight === listKey;
              const rowPointerPlacement =
                pointerHighlightKey === listKey ? pointerPlacement : null;
              const resolvedPlacement: DropPlacement | null = htmlTaskDropHighlight
                ? 'inside'
                : rowPointerPlacement;
              const dropInsideCue =
                rowPointerPlacement === 'inside' &&
                activeDrag?.item.kind === 'list' &&
                activeDrag.item.groupId === null
                  ? 'group'
                  : null;

              return (
                <SidebarListItem
                  key={list.id}
                  list={list}
                  count={counts.byListId[list.id] ?? 0}
                  ariaLevel={1}
                  parentGroupId={null}
                  rootIndex={rootIndex}
                  isFirst={rootIndex === 0}
                  isLast={rootIndex === sidebarTree.length - 1}
                  isSelected={route.kind === 'list' && route.listId === list.id}
                  isDraggedSource={activeDraggedKey === listKey}
                  isAnySidebarDragActive={isAnySidebarDragActive}
                  renamingState={
                    renaming?.kind === 'list' && renaming.id === list.id ? renaming : null
                  }
                  dropPlacement={resolvedPlacement}
                  dropInsideCue={dropInsideCue}
                  isPendingPrimary={isSidebarPendingPrimary(listKey)}
                  triggerProps={getSidebarTriggerProps(listKey)}
                  onRename={() => onOpenRename('list', list.id, list.name)}
                  onMoveTo={() =>
                    openMovePicker({
                      kind: 'list',
                      listId: list.id,
                      currentGroupId: list.groupId,
                    })
                  }
                  onMoveUp={() =>
                    void session.containers.reorderRootItem('list', list.id, rootIndex - 1)
                  }
                  onMoveDown={() =>
                    void session.containers.reorderRootItem('list', list.id, rootIndex + 1)
                  }
                  onDelete={() => void session.containers.deleteList(list.id)}
                  onPointerStartDrag={beginRowPointerDown}
                  onDragOver={(e) => {
                    if (canAcceptSidebarDrop(dragging, dropTarget)) {
                      e.preventDefault();
                      onSetDropHighlight(listKey);
                    }
                  }}
                  onDragLeave={(e) => {
                    if (
                      sidebarDropHighlight === listKey &&
                      !e.currentTarget.contains(e.relatedTarget as Node | null)
                    ) {
                      onSetDropHighlight(null);
                    }
                  }}
                  onDrop={(e) => onSidebarDrop(e, dropTarget)}
                  renderInlineRename={renderInlineRename}
                />
              );
            }

            return (
              <SidebarGroupItem
                key={node.group.id}
                group={node.group}
                lists={node.lists}
                rootIndex={rootIndex}
                rootLength={sidebarTree.length}
                expanded={!collapsedGroupIds.has(node.group.id)}
                renaming={renaming}
                activeDraggedKey={activeDraggedKey}
                dropTargetHighlightKey={pointerHighlightKey}
                dropTargetPlacement={pointerPlacement}
                isAnySidebarDragActive={isAnySidebarDragActive}
                sidebarDropHighlight={sidebarDropHighlight}
                isSidebarPendingPrimary={isSidebarPendingPrimary}
                getSidebarTriggerProps={getSidebarTriggerProps}
                onSetDropHighlight={onSetDropHighlight}
                onSidebarDrop={onSidebarDrop}
                onPointerStartDrag={beginRowPointerDown}
                onOpenRename={onOpenRename}
                onCreateListInGroup={onCreateListInGroup}
                renderInlineRename={renderInlineRename}
              />
            );
          })}
          {pointerHighlightKey === 'root-end' && <SidebarInsertionLine edge="bottom" />}
        </ul>
      )}

      {activeDrag &&
        typeof document !== 'undefined' &&
        createPortal(
          <SidebarDragOverlay activeDrag={activeDrag} overlayRef={overlayRef} />,
          document.body,
        )}
    </div>
  );
}

function SidebarDragOverlay({
  activeDrag,
  overlayRef,
}: {
  readonly activeDrag: ActiveSidebarDrag;
  readonly overlayRef: React.RefObject<HTMLDivElement | null>;
}) {
  const { locale } = useI18n();
  const { item, width, height, initialX, initialY } = activeDrag;
  const count = item.kind === 'group' ? item.childCount : item.count;

  return (
    <div
      ref={overlayRef}
      data-testid="sidebar-drag-overlay"
      aria-hidden="true"
      className="motion-drag-overlay fixed top-0 left-0 z-50 pointer-events-none"
      style={{
        width,
        minHeight: height,
        transform: `translate3d(${initialX}px, ${initialY}px, 0)`,
      }}
    >
      <div className="motion-drag-overlay-card flex items-center justify-between gap-[var(--space-2)] min-h-[var(--size-control)] px-[var(--space-2)] rounded-[var(--radius-md)] bg-[var(--color-bg-elevated)] border border-[var(--color-border-hairline)] shadow-[var(--shadow-popover)] text-[var(--color-text-primary)]">
        <span className="flex items-center gap-[var(--space-1)] min-w-0">
          <span className="inline-flex items-center justify-center w-[var(--space-4)] h-[var(--space-6)] -ml-[var(--space-1)] text-[var(--color-text-tertiary)] shrink-0">
            <DotsSixVertical size={16} weight="regular" />
          </span>
          {item.kind === 'group' ? (
            <CaretRight
              size={16}
              weight="regular"
              className="text-[var(--color-text-secondary)] shrink-0"
            />
          ) : (
            <ListIcon
              size={20}
              weight="regular"
              className={
                item.isSelected
                  ? 'text-[var(--color-primary-text)] shrink-0'
                  : 'text-[var(--color-text-secondary)] shrink-0'
              }
            />
          )}
          <span className="truncate" style={{ font: 'var(--text-body-medium)' }}>
            {item.label}
          </span>
        </span>
        {count > 0 && (
          <span
            className={`tabular-nums shrink-0 ${
              item.kind === 'list' && item.isSelected
                ? 'text-[var(--color-primary-text)]'
                : 'text-[var(--color-text-tertiary)]'
            }`}
            style={{ font: 'var(--text-caption-medium)' }}
          >
            {formatNumber(count, locale)}
          </span>
        )}
      </div>
    </div>
  );
}

function SidebarSmartViews({
  sidebarDropHighlight,
  onSetDropHighlight,
  onSelectRoute,
  onSidebarDrop,
}: {
  readonly sidebarDropHighlight: string | null;
  readonly onSetDropHighlight: (key: string | null) => void;
  readonly onSelectRoute: (next: AppRoute) => void;
  readonly onSidebarDrop: (
    e: React.DragEvent<HTMLElement>,
    dropTarget: SidebarDropTarget,
  ) => void;
}) {
  const { locale, t } = useI18n();
  const { state, dragging } = useWorkspace();
  const { route, counts } = state;

  return (
    <div className="mt-[var(--space-3)] space-y-[var(--space-1)]">
      <div
        onDragOver={(e) => {
          if (canAcceptSidebarDrop(dragging, { kind: 'smart-tasks' })) {
            e.preventDefault();
            onSetDropHighlight('smart:tasks');
          }
        }}
        onDragLeave={(e) => {
          if (
            sidebarDropHighlight === 'smart:tasks' &&
            !e.currentTarget.contains(e.relatedTarget as Node | null)
          ) {
            onSetDropHighlight(null);
          }
        }}
        onDrop={(e) => onSidebarDrop(e, { kind: 'smart-tasks' })}
        className={`rounded-[var(--radius-md)] ${
          sidebarDropHighlight === 'smart:tasks'
            ? 'bg-[var(--color-primary-subtle)] ring-2 ring-[var(--color-focus-ring)]'
            : ''
        }`}
      >
        <SidebarItem
          selected={route.kind === 'tasks'}
          onClick={() => onSelectRoute({ kind: 'tasks' })}
          icon={
            <span
              className="inline-flex items-center justify-center w-[calc(var(--space-6)+var(--space-1))] h-[calc(var(--space-6)+var(--space-1))] rounded-[var(--radius-sm)] shrink-0"
              style={{
                background: 'var(--color-tint-lavender)',
                color: 'var(--color-primary-text)',
              }}
              aria-hidden="true"
            >
              <House size={18} weight="regular" />
            </span>
          }
          label={t('nav.tasks')}
          count={counts.tasks > 0 ? formatNumber(counts.tasks, locale) : undefined}
        />
      </div>
      <SidebarItem
        selected={route.kind === 'today'}
        onClick={() => onSelectRoute({ kind: 'today' })}
        icon={
          <span
            className="inline-flex items-center justify-center w-[calc(var(--space-6)+var(--space-1))] h-[calc(var(--space-6)+var(--space-1))] rounded-[var(--radius-sm)] shrink-0"
            style={{
              background: 'var(--color-tint-yellow)',
              color: 'var(--color-today-tile-icon)',
            }}
            aria-hidden="true"
          >
            <Sun size={18} weight="regular" />
          </span>
        }
        label={t('nav.today')}
        count={counts.today > 0 ? formatNumber(counts.today, locale) : undefined}
      />
      <SidebarItem
        selected={route.kind === 'upcoming'}
        onClick={() => onSelectRoute({ kind: 'upcoming' })}
        icon={
          <span
            className="inline-flex items-center justify-center w-[calc(var(--space-6)+var(--space-1))] h-[calc(var(--space-6)+var(--space-1))] rounded-[var(--radius-sm)] shrink-0"
            style={{
              background: 'var(--color-tint-sky)',
              color: 'var(--color-text-link)',
            }}
            aria-hidden="true"
          >
            <CalendarBlank size={18} weight="regular" />
          </span>
        }
        label={t('nav.upcoming')}
        count={counts.upcoming > 0 ? formatNumber(counts.upcoming, locale) : undefined}
      />
    </div>
  );
}

function SidebarFooterActions({
  route,
  trashCount,
  onCreateList,
  onCreateGroup,
  onSelectRoute,
}: {
  readonly route: AppRoute;
  readonly trashCount: number;
  readonly onCreateList: () => void;
  readonly onCreateGroup: () => void;
  readonly onSelectRoute: (next: AppRoute) => void;
}) {
  const { locale, t } = useI18n();

  return (
    <div className="pt-[var(--space-2)] border-t border-[var(--color-border-hairline)] space-y-[var(--space-1)]">
      <div className="flex items-center gap-[var(--space-1)]">
        <button
          type="button"
          onClick={onCreateList}
          className="touch-target motion-press flex-1 inline-flex items-center gap-[var(--space-2)] h-[var(--size-control)] px-[var(--space-3)] rounded-[var(--radius-md)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] whitespace-nowrap cursor-pointer"
          style={{ font: 'var(--text-button)' }}
        >
          <Plus size={18} weight="regular" aria-hidden="true" />
          <span>{t('nav.newList')}</span>
        </button>

        <Tooltip label={t('nav.newGroup')}>
          <button
            type="button"
            onClick={onCreateGroup}
            aria-label={t('nav.newGroup')}
            className="touch-target motion-press inline-flex items-center justify-center w-[var(--size-control)] h-[var(--size-control)] rounded-[var(--radius-md)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] shrink-0 cursor-pointer"
          >
            <FolderPlus size={18} weight="regular" aria-hidden="true" />
          </button>
        </Tooltip>
      </div>

      <hr className="my-[var(--space-1)] border-0 border-t border-[var(--color-border-hairline)]" />

      <SidebarItem
        selected={route.kind === 'trash'}
        onClick={() => onSelectRoute({ kind: 'trash' })}
        icon={
          <span
            className="inline-flex items-center justify-center w-[calc(var(--space-6)+var(--space-1))] h-[calc(var(--space-6)+var(--space-1))] rounded-[var(--radius-sm)] shrink-0"
            style={{
              background: 'var(--color-tint-gray)',
              color: 'var(--color-text-secondary)',
            }}
            aria-hidden="true"
          >
            <Trash size={18} weight="regular" />
          </span>
        }
        label={t('nav.trash')}
        count={trashCount > 0 ? formatNumber(trashCount, locale) : undefined}
      />
      <SidebarItem
        selected={route.kind === 'settings'}
        onClick={() => onSelectRoute({ kind: 'settings' })}
        icon={
          <GearSix
            size={20}
            weight="regular"
            aria-hidden="true"
            className="text-[var(--color-text-secondary)] shrink-0"
          />
        }
        label={t('nav.settings')}
      />
    </div>
  );
}

function SidebarDrawerHeader({ onClose }: { readonly onClose: () => void }) {
  const { t } = useI18n();

  return (
    <div className="flex lg:hidden items-center justify-between gap-[var(--space-2)] pb-[var(--space-2)]">
      <span
        className="px-[var(--space-2)] text-[var(--color-text-primary)] truncate"
        style={{ font: 'var(--text-body-medium)' }}
      >
        {t('app.name')}
      </span>
      <Tooltip label={t('app.closeSidebar')}>
        <button
          type="button"
          onClick={onClose}
          aria-label={t('app.closeSidebar')}
          className="touch-target motion-press inline-flex items-center justify-center w-[var(--size-control)] h-[var(--size-control)] rounded-[var(--radius-md)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] cursor-pointer shrink-0"
        >
          <X size={20} weight="regular" aria-hidden="true" />
        </button>
      </Tooltip>
    </div>
  );
}
