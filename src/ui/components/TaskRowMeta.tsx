import {
  Bell,
  CalendarBlank,
  ListChecks,
  Note,
  WarningCircle,
} from '@phosphor-icons/react';
import type { TaskListItem } from '../../application/index.ts';
import {
  formatDueChipLabel,
  formatNumber,
  formatReminderDateTime,
} from '../i18n/formatters.ts';
import { useI18n } from '../i18n/i18n.tsx';

function getDueChipClass(
  isCompleted: boolean,
  isOverdue: boolean,
  isDueToday: boolean,
): string {
  if (isCompleted) return 'text-[var(--color-text-tertiary)]';
  if (isOverdue) {
    return 'bg-[var(--color-danger-subtle)] text-[var(--color-danger-text)] px-[var(--space-2)] py-[var(--space-0-5)] h-[var(--space-6)] rounded-[var(--radius-sm)]';
  }
  if (isDueToday) {
    return 'bg-[var(--color-primary-subtle)] text-[var(--color-primary-text)] px-[var(--space-2)] py-[var(--space-0-5)] h-[var(--space-6)] rounded-[var(--radius-sm)]';
  }
  return 'text-[var(--color-text-secondary)]';
}

/**
 * Compact metadata line inside TaskRow (steps progress, due chip, reminder icon, note icon, list attribution).
 */
export function TaskRowMeta({
  item,
  todayDate,
  timeZone,
  showListName,
  matchLabel,
}: {
  readonly item: TaskListItem;
  readonly todayDate: string;
  readonly timeZone: string;
  readonly showListName: boolean;
  readonly matchLabel?: string;
}) {
  const { locale, t } = useI18n();
  const { task, steps, listName, isOverdue, isDueToday } = item;
  const hasNote = task.note.trim().length > 0;

  const reminderText =
    task.reminderAt !== null
      ? formatReminderDateTime(
          task.reminderAt,
          item.reminderLocalDate ?? todayDate,
          locale,
          todayDate,
          timeZone,
        )
      : null;

  return (
    <span
      className={`mt-[var(--space-0-5)] flex flex-wrap items-center gap-x-[var(--space-3)] gap-y-[var(--space-1)] ${
        task.isCompleted
          ? 'text-[var(--color-text-tertiary)]'
          : 'text-[var(--color-text-secondary)]'
      }`}
      style={{ font: 'var(--text-caption)' }}
    >
      {steps.total > 0 && (
        <span
          className="inline-flex items-center gap-[var(--space-1)] tabular-nums"
          aria-label={t('tasks.stepsProgress', {
            completed: formatNumber(steps.completed, locale),
            total: formatNumber(steps.total, locale),
          })}
        >
          <ListChecks size={16} weight="regular" aria-hidden="true" />
          <span>
            {formatNumber(steps.completed, locale)}/{formatNumber(steps.total, locale)}
          </span>
        </span>
      )}

      {task.dueDate !== null && (
        <TaskRowDueChip
          dueDate={task.dueDate}
          dueTime={task.dueTime}
          todayDate={todayDate}
          isCompleted={task.isCompleted}
          isOverdue={isOverdue}
          isDueToday={isDueToday}
        />
      )}

      {reminderText !== null && (
        <span
          className="inline-flex items-center"
          aria-label={t('tasks.reminderSetFor', { time: reminderText })}
          title={t('tasks.reminderSetFor', { time: reminderText })}
        >
          <Bell size={16} weight="regular" aria-hidden="true" />
        </span>
      )}

      {hasNote && (
        <span
          className="inline-flex items-center"
          aria-label={t('tasks.hasNote')}
          title={t('tasks.hasNote')}
        >
          <Note size={16} weight="regular" aria-hidden="true" />
        </span>
      )}

      {showListName && listName !== null && (
        <span
          className="inline-flex items-center h-[var(--space-6)] px-[var(--space-2)] rounded-[var(--radius-sm)] bg-[var(--color-tint-gray)] text-[var(--color-text-secondary)]"
          style={{ font: 'var(--text-caption-medium)' }}
        >
          {listName}
        </span>
      )}

      {matchLabel && <span>{matchLabel}</span>}
    </span>
  );
}

function TaskRowDueChip({
  dueDate,
  dueTime,
  todayDate,
  isCompleted,
  isOverdue,
  isDueToday,
}: {
  readonly dueDate: string;
  readonly dueTime: string | null;
  readonly todayDate: string;
  readonly isCompleted: boolean;
  readonly isOverdue: boolean;
  readonly isDueToday: boolean;
}) {
  const { locale, t } = useI18n();
  const dueLabel = formatDueChipLabel(dueDate, dueTime, locale, todayDate);
  const dueChipClass = getDueChipClass(isCompleted, isOverdue, isDueToday);

  return (
    <span
      className={`inline-flex items-center gap-[var(--space-1)] tabular-nums ${dueChipClass}`}
      style={{ font: 'var(--text-caption-medium)' }}
      aria-label={t('tasks.duePrefix', { date: dueLabel })}
    >
      {isOverdue && !isCompleted ? (
        <WarningCircle size={16} weight="regular" aria-hidden="true" />
      ) : (
        <CalendarBlank size={16} weight="regular" aria-hidden="true" />
      )}
      <span>{dueLabel}</span>
    </span>
  );
}

