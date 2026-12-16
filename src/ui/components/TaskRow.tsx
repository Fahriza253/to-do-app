import {
  ArrowDown,
  ArrowUp,
  Check,
  DotsSixVertical,
  FolderOpen,
  Trash,
} from '@phosphor-icons/react';
import type React from 'react';
import { memo } from 'react';
import type { TaskListItem } from '../../application/index.ts';
import { useI18n } from '../i18n/i18n.tsx';
import { ActionMenu, type ActionMenuItem } from './ActionMenu.tsx';
import { TaskRowMeta } from './TaskRowMeta.tsx';

function buildTaskRowMenuItems({
  taskId,
  listId,
  canReorder,
  isFirst,
  isLast,
  t,
  onMoveTo,
  onMoveUp,
  onMoveDown,
  onDelete,
}: {
  readonly taskId: string;
  readonly listId: string | null;
  readonly canReorder: boolean;
  readonly isFirst: boolean;
  readonly isLast: boolean;
  readonly t: (key: string) => string;
  readonly onMoveTo: (taskId: string, currentListId: string | null) => void;
  readonly onMoveUp: (taskId: string) => void;
  readonly onMoveDown: (taskId: string) => void;
  readonly onDelete: (taskId: string) => void;
}): ActionMenuItem[] {
  const reorderItems: ActionMenuItem[] = canReorder
    ? [
        {
          id: 'move-up',
          label: t('tasks.moveUp'),
          icon: <ArrowUp size={18} weight="regular" />,
          disabled: isFirst,
          onSelect: () => onMoveUp(taskId),
        },
        {
          id: 'move-down',
          label: t('tasks.moveDown'),
          icon: <ArrowDown size={18} weight="regular" />,
          disabled: isLast,
          onSelect: () => onMoveDown(taskId),
        },
      ]
    : [];

  return [
    {
      id: 'move-to',
      label: t('tasks.moveTo'),
      icon: <FolderOpen size={18} weight="regular" />,
      onSelect: () => onMoveTo(taskId, listId),
    },
    ...reorderItems,
    {
      id: 'delete',
      label: t('tasks.delete'),
      icon: <Trash size={18} weight="regular" />,
      danger: true,
      dividerBefore: true,
      onSelect: () => onDelete(taskId),
    },
  ];
}

/**
 * Task row component (C-05, FR-TSK-05, FR-TSK-09..11).
 */
export const TaskRow = memo(function TaskRow({
  item,
  todayDate,
  timeZone,
  selected,
  showListName,
  matchLabel,
  canReorder,
  isFirst,
  isLast,
  dropIndicator,
  onSelect,
  onToggleComplete,
  onMoveTo,
  onMoveUp,
  onMoveDown,
  onDelete,
  onDragStartTask,
  onDragOverTask,
  onDropOnTask,
  onDragEndTask,
  onArrowNavigate,
}: {
  readonly item: TaskListItem;
  readonly todayDate: string;
  readonly timeZone: string;
  readonly selected: boolean;
  readonly showListName: boolean;
  readonly matchLabel?: string;
  readonly canReorder: boolean;
  readonly isFirst: boolean;
  readonly isLast: boolean;
  readonly dropIndicator: 'above' | 'below' | null;
  readonly onSelect: (taskId: string) => void;
  readonly onToggleComplete: (taskId: string, isCompleted: boolean) => void;
  readonly onMoveTo: (taskId: string, currentListId: string | null) => void;
  readonly onMoveUp: (taskId: string) => void;
  readonly onMoveDown: (taskId: string) => void;
  readonly onDelete: (taskId: string) => void;
  readonly onDragStartTask: (taskId: string, e: React.DragEvent) => void;
  readonly onDragOverTask: (taskId: string, e: React.DragEvent) => void;
  readonly onDropOnTask: (taskId: string, e: React.DragEvent) => void;
  readonly onDragEndTask: () => void;
  readonly onArrowNavigate: (direction: 'up' | 'down', currentEl: HTMLElement) => void;
}) {
  const { t } = useI18n();
  const { task, steps, listName } = item;

  const menuItems = buildTaskRowMenuItems({
    taskId: task.id,
    listId: task.listId,
    canReorder,
    isFirst,
    isLast,
    t,
    onMoveTo,
    onMoveUp,
    onMoveDown,
    onDelete,
  });

  return (
    <li className="relative list-none">
      {dropIndicator === 'above' && (
        <div
          aria-hidden="true"
          className="absolute inset-x-0 -top-[var(--space-0-5)] h-[var(--space-0-5)] bg-[var(--color-focus-ring)] z-10 pointer-events-none"
        />
      )}

      <div
        draggable
        onDragStart={(e) => onDragStartTask(task.id, e)}
        onDragOver={(e) => onDragOverTask(task.id, e)}
        onDrop={(e) => onDropOnTask(task.id, e)}
        onDragEnd={onDragEndTask}
        className={`group relative flex items-center gap-[var(--space-2)] min-h-[var(--size-row)] px-[var(--space-3)] py-[var(--space-2)] rounded-[var(--radius-md)] border border-[var(--color-border-hairline)] transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] ${
          selected
            ? 'bg-[var(--color-primary-subtle)]'
            : 'bg-[var(--color-bg-surface)] hover:bg-[var(--color-bg-hover)]'
        }`}
      >
        {selected && (
          <span
            aria-hidden="true"
            className="absolute left-0 top-[var(--space-1)] bottom-[var(--space-1)] w-[var(--space-0-5)] rounded-full bg-[var(--color-primary-text)]"
          />
        )}

        {canReorder && (
          <span
            aria-hidden="true"
            title={t('tasks.reorderHandle', { title: task.title })}
            className="hidden sm:inline-flex items-center justify-center w-[var(--space-5)] text-[var(--color-text-tertiary)] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 cursor-grab active:cursor-grabbing shrink-0"
          >
            <DotsSixVertical size={20} weight="regular" />
          </span>
        )}

        <TaskRowCheckbox
          title={task.title}
          isCompleted={task.isCompleted}
          onToggle={() => onToggleComplete(task.id, !task.isCompleted)}
        />

        <TaskRowBodyButton
          item={item}
          todayDate={todayDate}
          timeZone={timeZone}
          selected={selected}
          showListName={showListName}
          matchLabel={matchLabel}
          onSelect={() => onSelect(task.id)}
          onDelete={() => onDelete(task.id)}
          onArrowNavigate={onArrowNavigate}
        />

        <ActionMenu
          ariaLabel={t('tasks.moreActions', { title: task.title })}
          items={menuItems}
          triggerClassName="opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:aria-expanded:opacity-100"
        />
      </div>

      {dropIndicator === 'below' && (
        <div
          aria-hidden="true"
          className="absolute inset-x-0 -bottom-[var(--space-0-5)] h-[var(--space-0-5)] bg-[var(--color-focus-ring)] z-10 pointer-events-none"
        />
      )}
    </li>
  );
});

function TaskRowCheckbox({
  title,
  isCompleted,
  onToggle,
}: {
  readonly title: string;
  readonly isCompleted: boolean;
  readonly onToggle: () => void;
}) {
  const { t } = useI18n();

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={isCompleted}
      aria-label={
        isCompleted
          ? t('tasks.markIncomplete', { title })
          : t('tasks.markComplete', { title })
      }
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className="touch-target motion-press relative inline-flex items-center justify-center w-[var(--space-8)] h-[var(--space-8)] -ml-[var(--space-1)] shrink-0 cursor-pointer rounded-[var(--radius-full)]"
    >
      <span
        aria-hidden="true"
        className={`group/cb inline-flex items-center justify-center w-[var(--space-5)] h-[var(--space-5)] rounded-[var(--radius-full)] border-[1.5px] transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] ${
          isCompleted
            ? 'bg-[var(--color-primary)] border-[var(--color-primary)] text-[var(--color-text-on-primary)]'
            : 'bg-transparent border-[var(--color-border-control)] text-[var(--color-text-tertiary)]'
        }`}
      >
        <Check
          size={12}
          weight="bold"
          className={`transition-opacity duration-[var(--duration-fast)] ease-[var(--ease-out)] ${
            isCompleted ? 'opacity-100' : 'opacity-0 group-hover/cb:opacity-40'
          }`}
        />
      </span>
    </button>
  );
}

function TaskRowBodyButton({
  item,
  todayDate,
  timeZone,
  selected,
  showListName,
  matchLabel,
  onSelect,
  onDelete,
  onArrowNavigate,
}: {
  readonly item: TaskListItem;
  readonly todayDate: string;
  readonly timeZone: string;
  readonly selected: boolean;
  readonly showListName: boolean;
  readonly matchLabel?: string;
  readonly onSelect: () => void;
  readonly onDelete: () => void;
  readonly onArrowNavigate: (direction: 'up' | 'down', currentEl: HTMLElement) => void;
}) {
  const { task, steps, listName } = item;
  const hasMeta =
    steps.total > 0 ||
    task.dueDate !== null ||
    task.reminderAt !== null ||
    task.note.trim().length > 0 ||
    (showListName && listName !== null) ||
    Boolean(matchLabel);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      onArrowNavigate(e.key === 'ArrowDown' ? 'down' : 'up', e.currentTarget);
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      onDelete();
    }
  };

  return (
    <button
      type="button"
      data-task-row-id={task.id}
      data-selected={selected ? 'true' : 'false'}
      aria-current={selected ? 'true' : undefined}
      onClick={onSelect}
      onKeyDown={handleKeyDown}
      className="flex-1 min-w-0 text-left cursor-pointer rounded-[var(--radius-sm)] focus-visible:outline-2 focus-visible:outline-[var(--color-focus-ring)]"
    >
      <span
        className={`block truncate ${
          task.isCompleted
            ? 'line-through text-[var(--color-text-tertiary)]'
            : 'text-[var(--color-text-primary)]'
        }`}
        style={{ font: 'var(--text-body)' }}
      >
        {task.title}
      </span>

      {hasMeta && (
        <TaskRowMeta
          item={item}
          todayDate={todayDate}
          timeZone={timeZone}
          showListName={showListName}
          matchLabel={matchLabel}
        />
      )}
    </button>
  );
}

