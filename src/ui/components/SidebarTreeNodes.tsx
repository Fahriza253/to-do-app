import {
  ArrowDown,
  ArrowUp,
  CaretRight,
  DotsSixVertical,
  FolderOpen,
  FolderPlus,
  List as ListIcon,
  PencilSimple,
  Plus,
  Trash,
} from '@phosphor-icons/react';
import type React from 'react';
import type { Group, List } from '../../domain/index.ts';
import { formatNumber } from '../i18n/formatters.ts';
import { useI18n } from '../i18n/i18n.tsx';
import type { ClickRenameTriggerProps } from '../interaction/use-click-rename-intent.ts';
import type { SidebarDragSourceItem } from '../interaction/use-sidebar-drag.ts';
import type { InlineRenameState, SidebarTargetKey } from '../workspace/container-tree.ts';
import {
  canAcceptSidebarDrop,
  type DropPlacement,
  type SidebarDropTarget,
} from '../workspace/drag-and-drop.ts';
import { useWorkspace } from '../workspace/workspace-context.tsx';
import { ActionMenu, type ActionMenuItem } from './ActionMenu.tsx';
import { Tooltip } from './Tooltip.tsx';

const ROW_ACTION_REVEAL_CLASS =
  'opacity-100 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:group-focus-within:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:aria-expanded:opacity-100';

export function SidebarInsertionLine({
  edge,
  indented = false,
}: {
  readonly edge: 'top' | 'bottom';
  readonly indented?: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute right-[var(--space-2)] z-20 flex items-center ${
        indented ? 'left-[calc(var(--space-6)+var(--space-3))]' : 'left-[var(--space-2)]'
      } ${edge === 'top' ? '-top-[1px]' : '-bottom-[1px]'}`}
    >
      <span className="w-[6px] h-[6px] -ml-[3px] rounded-full bg-[var(--color-focus-ring)] shrink-0" />
      <span className="flex-1 h-[2px] rounded-r-full bg-[var(--color-focus-ring)]" />
    </div>
  );
}

export function SidebarItem({
  selected,
  onClick,
  icon,
  label,
  count,
}: {
  readonly selected: boolean;
  readonly onClick: () => void;
  readonly icon: React.ReactNode;
  readonly label: string;
  readonly count?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={selected ? 'page' : undefined}
      className={`touch-target w-full flex items-center justify-between gap-[var(--space-3)] min-h-[var(--size-control)] px-[var(--space-3)] py-[var(--space-2)] rounded-[var(--radius-md)] cursor-pointer text-left transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] ${
        selected
          ? 'bg-[var(--color-primary-subtle)] text-[var(--color-text-primary)]'
          : 'bg-transparent text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]'
      }`}
    >
      <span className="flex items-center gap-[var(--space-3)] min-w-0">
        {icon}
        <span className="truncate" style={{ font: 'var(--text-body-medium)' }}>
          {label}
        </span>
      </span>
      {count !== undefined && (
        <span
          className={`tabular-nums shrink-0 ${
            selected ? 'text-[var(--color-primary-text)]' : 'text-[var(--color-text-tertiary)]'
          }`}
          style={{ font: 'var(--text-caption-medium)' }}
        >
          {count}
        </span>
      )}
    </button>
  );
}

export function SidebarListItem({
  list,
  count,
  ariaLevel,
  parentGroupId,
  rootIndex,
  childIndex,
  isFirst,
  isLast,
  isSelected,
  isDraggedSource = false,
  isAnySidebarDragActive = false,
  renamingState,
  dropPlacement = null,
  dropInsideCue = null,
  isPendingPrimary,
  triggerProps,
  onRename,
  onMoveTo,
  onMoveUp,
  onMoveDown,
  onDelete,
  onPointerStartDrag,
  onDragOver,
  onDragLeave,
  onDrop,
  renderInlineRename,
}: {
  readonly list: List;
  readonly count: number;
  readonly ariaLevel: 1 | 2;
  readonly parentGroupId: string | null;
  readonly rootIndex: number;
  readonly childIndex?: number;
  readonly isFirst: boolean;
  readonly isLast: boolean;
  readonly isSelected: boolean;
  readonly isDraggedSource?: boolean;
  readonly isAnySidebarDragActive?: boolean;
  readonly renamingState: InlineRenameState | null;
  readonly dropPlacement?: DropPlacement | null;
  readonly dropInsideCue?: 'group' | null;
  readonly isPendingPrimary: boolean;
  readonly triggerProps: ClickRenameTriggerProps;
  readonly onRename: () => void;
  readonly onMoveTo: () => void;
  readonly onMoveUp: () => void;
  readonly onMoveDown: () => void;
  readonly onDelete: () => void;
  readonly onPointerStartDrag: (
    e: React.PointerEvent<HTMLElement>,
    item: SidebarDragSourceItem,
    options?: { readonly fromHandle?: boolean },
  ) => void;
  readonly onDragOver: (e: React.DragEvent<HTMLLIElement>) => void;
  readonly onDragLeave: (e: React.DragEvent<HTMLLIElement>) => void;
  readonly onDrop: (e: React.DragEvent<HTMLLIElement>) => void;
  readonly renderInlineRename: (state: InlineRenameState) => React.ReactNode;
}) {
  const { locale, t } = useI18n();
  const isRenaming = renamingState !== null;

  const dragItem: SidebarDragSourceItem = {
    kind: 'list',
    id: list.id,
    label: list.name,
    count,
    groupId: parentGroupId,
    rootIndex: parentGroupId === null ? rootIndex : undefined,
    childIndex,
    isSelected,
  };

  const menuItems: ActionMenuItem[] = [
    {
      id: `rename-${list.id}`,
      label: t('tasks.rename'),
      icon: <PencilSimple size={18} weight="regular" />,
      onSelect: onRename,
    },
    {
      id: `move-to-${list.id}`,
      label: t('tasks.moveTo'),
      icon: <FolderOpen size={18} weight="regular" />,
      onSelect: onMoveTo,
    },
    {
      id: `move-up-${list.id}`,
      label: t('tasks.moveUp'),
      icon: <ArrowUp size={18} weight="regular" />,
      disabled: isFirst,
      onSelect: onMoveUp,
    },
    {
      id: `move-down-${list.id}`,
      label: t('tasks.moveDown'),
      icon: <ArrowDown size={18} weight="regular" />,
      disabled: isLast,
      onSelect: onMoveDown,
    },
    {
      id: `delete-${list.id}`,
      label: t('tasks.delete'),
      icon: <Trash size={18} weight="regular" />,
      danger: true,
      dividerBefore: true,
      onSelect: onDelete,
    },
  ];

  const isInsideDrop = dropPlacement === 'inside';

  return (
    <li
      role="treeitem"
      aria-level={ariaLevel}
      aria-selected={isSelected}
      data-sidebar-drop-row="true"
      data-sidebar-drop-kind={parentGroupId === null ? 'root-list' : 'child-list'}
      data-sidebar-drop-id={list.id}
      data-sidebar-group-id={parentGroupId ?? ''}
      data-sidebar-root-index={rootIndex}
      data-sidebar-child-index={childIndex}
      onPointerDown={(e) => {
        if (!isRenaming) onPointerStartDrag(e, dragItem);
      }}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      className={`group relative flex items-center gap-[var(--space-1)] min-h-[var(--size-control)] px-[var(--space-2)] rounded-[var(--radius-md)] transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] ${
        isDraggedSource
          ? 'border border-dashed border-[var(--color-border-control)] bg-transparent'
          : isInsideDrop
            ? 'bg-[var(--color-primary-subtle)] ring-2 ring-inset ring-[var(--color-focus-ring)]'
            : isSelected
              ? 'bg-[var(--color-primary-subtle)]'
              : isAnySidebarDragActive
                ? 'bg-transparent'
                : 'hover:bg-[var(--color-bg-hover)]'
      }`}
    >
      {dropPlacement === 'before' && (
        <SidebarInsertionLine edge="top" indented={ariaLevel === 2} />
      )}

      {renamingState ? (
        <div className="flex items-center gap-[var(--space-2)] w-full py-[var(--space-1)]">
          <ListIcon
            size={20}
            weight="regular"
            aria-hidden="true"
            className="text-[var(--color-text-secondary)] shrink-0"
          />
          {renderInlineRename(renamingState)}
        </div>
      ) : (
        <div
          className={`flex items-center gap-[var(--space-1)] w-full min-w-0 ${
            isDraggedSource ? 'opacity-40' : ''
          }`}
        >
          <span
            role="presentation"
            aria-hidden="true"
            title={t('nav.reorderHandle', { name: list.name })}
            onPointerDown={(e) => {
              e.stopPropagation();
              onPointerStartDrag(e, dragItem, { fromHandle: true });
            }}
            className={`drag-handle-hitbox inline-flex items-center justify-center w-[var(--space-4)] h-[var(--space-6)] -ml-[var(--space-1)] rounded-[var(--radius-sm)] text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] cursor-grab active:cursor-grabbing shrink-0 transition-opacity duration-[var(--duration-fast)] ease-[var(--ease-out)] ${
              isDraggedSource
                ? 'opacity-100'
                : isAnySidebarDragActive
                  ? 'opacity-0'
                  : 'opacity-55 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:group-focus-within:opacity-100'
            }`}
          >
            <DotsSixVertical size={16} weight="regular" />
          </span>

          <button
            type="button"
            data-tree-focus="true"
            data-tree-parent-group-id={parentGroupId ?? undefined}
            data-activation-intent={isPendingPrimary ? 'pending-primary' : 'idle'}
            {...triggerProps}
            aria-current={isSelected ? 'page' : undefined}
            className="touch-target flex-1 min-w-0 flex items-center justify-between gap-[var(--space-2)] py-[var(--space-2)] pr-[var(--space-1)] text-left cursor-pointer rounded-[var(--radius-sm)] focus-visible:[outline-offset:-2px]"
          >
            <span className="flex items-center gap-[var(--space-2)] min-w-0">
              <ListIcon
                size={20}
                weight="regular"
                aria-hidden="true"
                className={
                  isSelected || isInsideDrop
                    ? 'text-[var(--color-primary-text)] shrink-0'
                    : 'text-[var(--color-text-secondary)] shrink-0'
                }
              />
              <span
                className="truncate text-[var(--color-text-primary)]"
                style={{ font: 'var(--text-body-medium)' }}
              >
                {list.name}
              </span>
            </span>

            {isInsideDrop && dropInsideCue === 'group' ? (
              <span
                className="inline-flex items-center gap-[var(--space-1)] text-[var(--color-primary-text)] whitespace-nowrap shrink-0"
                style={{ font: 'var(--text-caption-medium)' }}
              >
                <FolderPlus size={16} weight="regular" aria-hidden="true" />
                <span>{t('nav.dropCreateGroup')}</span>
              </span>
            ) : (
              count > 0 && (
                <span
                  className={`tabular-nums shrink-0 ${
                    isSelected
                      ? 'text-[var(--color-primary-text)]'
                      : 'text-[var(--color-text-tertiary)]'
                  }`}
                  style={{ font: 'var(--text-caption-medium)' }}
                >
                  {formatNumber(count, locale)}
                </span>
              )
            )}
          </button>

          <div
            data-no-drag="true"
            className={isAnySidebarDragActive ? 'pointer-events-none opacity-0' : ''}
          >
            <ActionMenu
              ariaLabel={t('views.listOptions')}
              items={menuItems}
              iconSize={18}
              triggerClassName={ROW_ACTION_REVEAL_CLASS}
            />
          </div>
        </div>
      )}

      {dropPlacement === 'after' && (
        <SidebarInsertionLine edge="bottom" indented={ariaLevel === 2} />
      )}
    </li>
  );
}

export function SidebarGroupItem({
  group,
  lists,
  rootIndex,
  rootLength,
  expanded,
  renaming,
  activeDraggedKey,
  dropTargetHighlightKey,
  dropTargetPlacement,
  isAnySidebarDragActive,
  sidebarDropHighlight,
  isSidebarPendingPrimary,
  getSidebarTriggerProps,
  onSetDropHighlight,
  onSidebarDrop,
  onPointerStartDrag,
  onOpenRename,
  onCreateListInGroup,
  renderInlineRename,
}: {
  readonly group: Group;
  readonly lists: readonly List[];
  readonly rootIndex: number;
  readonly rootLength: number;
  readonly expanded: boolean;
  readonly renaming: InlineRenameState | null;
  readonly activeDraggedKey: string | null;
  readonly dropTargetHighlightKey: string | null;
  readonly dropTargetPlacement: DropPlacement | null;
  readonly isAnySidebarDragActive: boolean;
  readonly sidebarDropHighlight: string | null;
  readonly isSidebarPendingPrimary: (targetKey: SidebarTargetKey) => boolean;
  readonly getSidebarTriggerProps: (targetKey: SidebarTargetKey) => ClickRenameTriggerProps;
  readonly onSetDropHighlight: (key: string | null) => void;
  readonly onSidebarDrop: (e: React.DragEvent<HTMLElement>, target: SidebarDropTarget) => void;
  readonly onPointerStartDrag: (
    e: React.PointerEvent<HTMLElement>,
    item: SidebarDragSourceItem,
    options?: { readonly fromHandle?: boolean },
  ) => void;
  readonly onOpenRename: (kind: 'group' | 'list', id: string, name: string) => void;
  readonly onCreateListInGroup: (groupId: string) => void;
  readonly renderInlineRename: (state: InlineRenameState) => React.ReactNode;
}) {
  const { t } = useI18n();
  const { state, session, dragging, openMovePicker } = useWorkspace();
  const { route, counts } = state;

  const isRenamingGroup = renaming?.kind === 'group' && renaming.id === group.id;
  const groupKey = `group:${group.id}`;
  const isGroupDraggedSource = activeDraggedKey === groupKey;
  const groupPlacement =
    dropTargetHighlightKey === groupKey ? dropTargetPlacement : null;
  const isGroupInsideDrop = groupPlacement === 'inside';

  const groupDragItem: SidebarDragSourceItem = {
    kind: 'group',
    id: group.id,
    label: group.name,
    rootIndex,
    childCount: lists.length,
  };

  const groupMenuItems: ActionMenuItem[] = [
    {
      id: 'rename-group',
      label: t('tasks.rename'),
      icon: <PencilSimple size={18} weight="regular" />,
      onSelect: () => onOpenRename('group', group.id, group.name),
    },
    {
      id: 'move-up-group',
      label: t('tasks.moveUp'),
      icon: <ArrowUp size={18} weight="regular" />,
      disabled: rootIndex === 0,
      onSelect: () => void session.containers.reorderRootItem('group', group.id, rootIndex - 1),
    },
    {
      id: 'move-down-group',
      label: t('tasks.moveDown'),
      icon: <ArrowDown size={18} weight="regular" />,
      disabled: rootIndex === rootLength - 1,
      onSelect: () => void session.containers.reorderRootItem('group', group.id, rootIndex + 1),
    },
    {
      id: 'delete-group',
      label: t('tasks.delete'),
      icon: <Trash size={18} weight="regular" />,
      danger: true,
      dividerBefore: true,
      onSelect: () => void session.containers.deleteGroup(group.id),
    },
  ];

  return (
    <li
      role="treeitem"
      aria-level={1}
      aria-expanded={expanded}
      aria-selected={false}
    >
      <div
        data-sidebar-drop-row="true"
        data-sidebar-drop-kind="group"
        data-sidebar-drop-id={group.id}
        data-sidebar-group-id=""
        data-sidebar-root-index={rootIndex}
        data-sidebar-expanded={expanded ? 'true' : 'false'}
        onPointerDown={(e) => {
          if (!isRenamingGroup) onPointerStartDrag(e, groupDragItem);
        }}
        className={`group relative flex items-center gap-[var(--space-1)] min-h-[var(--size-control)] px-[var(--space-2)] rounded-[var(--radius-md)] transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] ${
          isGroupDraggedSource
            ? 'border border-dashed border-[var(--color-border-control)] bg-transparent'
            : isGroupInsideDrop
              ? 'bg-[var(--color-primary-subtle)] ring-2 ring-inset ring-[var(--color-focus-ring)]'
              : isAnySidebarDragActive
                ? 'bg-transparent'
                : 'hover:bg-[var(--color-bg-hover)]'
        }`}
      >
        {groupPlacement === 'before' && <SidebarInsertionLine edge="top" />}

        {isRenamingGroup && renaming ? (
          <div className="flex items-center gap-[var(--space-2)] w-full py-[var(--space-1)]">
            <CaretRight
              size={16}
              weight="regular"
              aria-hidden="true"
              data-open={expanded ? 'true' : 'false'}
              className="motion-caret text-[var(--color-text-secondary)] shrink-0"
            />
            {renderInlineRename(renaming)}
          </div>
        ) : (
          <div
            className={`flex items-center gap-[var(--space-1)] w-full min-w-0 ${
              isGroupDraggedSource ? 'opacity-40' : ''
            }`}
          >
            <span
              role="presentation"
              aria-hidden="true"
              title={t('nav.reorderHandle', { name: group.name })}
              onPointerDown={(e) => {
                e.stopPropagation();
                onPointerStartDrag(e, groupDragItem, { fromHandle: true });
              }}
              className={`drag-handle-hitbox inline-flex items-center justify-center w-[var(--space-4)] h-[var(--space-6)] -ml-[var(--space-1)] rounded-[var(--radius-sm)] text-[var(--color-text-tertiary)] hover:text-[var(--color-text-primary)] cursor-grab active:cursor-grabbing shrink-0 transition-opacity duration-[var(--duration-fast)] ease-[var(--ease-out)] ${
                isGroupDraggedSource
                  ? 'opacity-100'
                  : isAnySidebarDragActive
                    ? 'opacity-0'
                    : 'opacity-55 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:group-focus-within:opacity-100'
              }`}
            >
              <DotsSixVertical size={16} weight="regular" />
            </span>

            <button
              type="button"
              data-tree-focus="true"
              data-tree-group-id={group.id}
              data-activation-intent={
                isSidebarPendingPrimary(`group:${group.id}`) ? 'pending-primary' : 'idle'
              }
              {...getSidebarTriggerProps(`group:${group.id}`)}
              aria-expanded={expanded}
              aria-label={
                expanded
                  ? t('nav.collapseGroup', { name: group.name })
                  : t('nav.expandGroup', { name: group.name })
              }
              className="touch-target flex-1 min-w-0 flex items-center gap-[var(--space-2)] py-[var(--space-2)] pr-[var(--space-1)] text-left text-[var(--color-text-primary)] cursor-pointer rounded-[var(--radius-sm)] focus-visible:[outline-offset:-2px]"
              style={{ font: 'var(--text-body-medium)' }}
            >
              <CaretRight
                size={16}
                weight="regular"
                aria-hidden="true"
                data-open={expanded ? 'true' : 'false'}
                className={`motion-caret shrink-0 ${
                  isGroupInsideDrop
                    ? 'text-[var(--color-primary-text)]'
                    : 'text-[var(--color-text-secondary)]'
                }`}
              />
              <span className="truncate">{group.name}</span>
            </button>

            {isGroupInsideDrop ? (
              <span
                className="inline-flex items-center gap-[var(--space-1)] text-[var(--color-primary-text)] whitespace-nowrap shrink-0 pr-[var(--space-1)]"
                style={{ font: 'var(--text-caption-medium)' }}
              >
                <FolderOpen size={16} weight="regular" aria-hidden="true" />
                <span>{t('nav.dropMoveIntoGroup')}</span>
              </span>
            ) : (
              <div
                data-no-drag="true"
                className={`flex items-center ${
                  isAnySidebarDragActive ? 'pointer-events-none opacity-0' : ''
                }`}
              >
                <Tooltip label={t('nav.newListInGroup', { name: group.name })}>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onCreateListInGroup(group.id);
                    }}
                    aria-label={t('nav.newListInGroup', { name: group.name })}
                    className="touch-target motion-press inline-flex items-center justify-center w-[var(--space-8)] h-[var(--space-8)] rounded-[var(--radius-md)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] cursor-pointer opacity-100 [@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:group-focus-within:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:group-has-[[aria-expanded=true]]:opacity-100"
                  >
                    <Plus size={18} weight="regular" aria-hidden="true" />
                  </button>
                </Tooltip>

                <ActionMenu
                  ariaLabel={t('views.groupOptions')}
                  items={groupMenuItems}
                  iconSize={18}
                  triggerClassName={ROW_ACTION_REVEAL_CLASS}
                />
              </div>
            )}
          </div>
        )}

        {groupPlacement === 'after' && <SidebarInsertionLine edge="bottom" />}
      </div>

      {expanded && lists.length > 0 && (
        <ul
          role="group"
          className={`motion-disclosure pl-[calc(var(--space-6)+var(--space-1))] space-y-[var(--space-0-5)] transition-opacity duration-[var(--duration-fast)] ${
            isGroupDraggedSource ? 'opacity-40 pointer-events-none' : ''
          }`}
        >
          {lists.map((list, childIndex) => {
            const listKey: SidebarTargetKey = `list:${list.id}`;
            const childDropTarget: SidebarDropTarget = {
              kind: 'child-list',
              listId: list.id,
              groupId: group.id,
              childIndex,
            };
            const htmlTaskDropHighlight = sidebarDropHighlight === listKey;
            const pointerPlacement =
              dropTargetHighlightKey === listKey ? dropTargetPlacement : null;
            const resolvedPlacement: DropPlacement | null = htmlTaskDropHighlight
              ? 'inside'
              : pointerPlacement;

            return (
              <SidebarListItem
                key={list.id}
                list={list}
                count={counts.byListId[list.id] ?? 0}
                ariaLevel={2}
                parentGroupId={group.id}
                rootIndex={rootIndex}
                childIndex={childIndex}
                isFirst={childIndex === 0}
                isLast={childIndex === lists.length - 1}
                isSelected={route.kind === 'list' && route.listId === list.id}
                isDraggedSource={activeDraggedKey === listKey}
                isAnySidebarDragActive={isAnySidebarDragActive}
                renamingState={
                  renaming?.kind === 'list' && renaming.id === list.id ? renaming : null
                }
                dropPlacement={resolvedPlacement}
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
                  void session.containers.moveList(list.id, group.id, childIndex - 1)
                }
                onMoveDown={() =>
                  void session.containers.moveList(list.id, group.id, childIndex + 1)
                }
                onDelete={() => void session.containers.deleteList(list.id)}
                onPointerStartDrag={onPointerStartDrag}
                onDragOver={(e) => {
                  if (canAcceptSidebarDrop(dragging, childDropTarget)) {
                    e.preventDefault();
                    e.stopPropagation();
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
                onDrop={(e) => onSidebarDrop(e, childDropTarget)}
                renderInlineRename={renderInlineRename}
              />
            );
          })}
        </ul>
      )}
    </li>
  );
}
