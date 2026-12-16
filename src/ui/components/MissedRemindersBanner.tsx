import { BellRinging, X } from '@phosphor-icons/react';
import type { MissedReminderItem } from '../../application/index.ts';
import { formatPluralCount, formatReminderDateTime } from '../i18n/formatters.ts';
import { useI18n } from '../i18n/i18n.tsx';
import { Tooltip } from './Tooltip.tsx';

/**
 * Missed Reminders Banner (DESIGN_SYSTEM.md C-13, PRODUCT.md FR-REM-06, BR-15, AC-08).
 * Appears at the top of the task pane under the header when missed reminders exist.
 * Never auto-dismisses; no animation.
 */
export function MissedRemindersBanner({
  items,
  todayDate,
  timeZone,
  onOpenTask,
  onDismissTask,
  onDismissAll,
}: {
  readonly items: readonly MissedReminderItem[];
  readonly todayDate: string;
  readonly timeZone: string;
  readonly onOpenTask: (taskId: string) => void;
  readonly onDismissTask: (taskId: string) => void;
  readonly onDismissAll: () => void;
}) {
  const { locale, t } = useI18n();

  if (items.length === 0) return null;

  const heading = formatPluralCount(
    locale,
    items.length,
    'reminders.missedCountOne',
    'reminders.missedCountOther',
  );

  return (
    <section
      aria-label={t('reminders.bannerLabel')}
      className="mb-[var(--space-4)] px-[var(--space-4)] py-[var(--space-3)] rounded-[var(--radius-lg)] bg-[var(--color-banner-bg)] border border-[var(--color-border-hairline)]"
    >
      <div className="flex items-center justify-between gap-[var(--space-3)]">
        <div className="flex items-center gap-[var(--space-2)] min-w-0">
          <BellRinging
            size={20}
            weight="regular"
            aria-hidden="true"
            className="text-[var(--color-warning-text)] shrink-0"
          />
          <span
            className="text-[var(--color-text-primary)] truncate"
            style={{ font: 'var(--text-body-medium)' }}
          >
            {heading}
          </span>
        </div>

        <button
          type="button"
          onClick={onDismissAll}
          className="touch-target inline-flex items-center justify-center h-[var(--space-8)] px-[var(--space-3)] rounded-[var(--radius-md)] border border-[var(--color-border-control)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] whitespace-nowrap shrink-0 cursor-pointer"
          style={{ font: 'var(--text-caption-medium)' }}
        >
          {t('reminders.dismissAll')}
        </button>
      </div>

      <ul className="mt-[var(--space-2)] divide-y divide-[var(--color-border-soft)]">
        {items.map((item) => {
          const { task, reminderLocalDate } = item;
          const reminderTimeText =
            task.reminderAt !== null
              ? formatReminderDateTime(
                  task.reminderAt,
                  reminderLocalDate ?? todayDate,
                  locale,
                  todayDate,
                  timeZone,
                )
              : '';

          return (
            <li
              key={task.id}
              className="flex items-center justify-between gap-[var(--space-2)] py-[var(--space-1)]"
            >
              <div className="flex flex-wrap items-baseline gap-x-[var(--space-3)] gap-y-[var(--space-0-5)] min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => onOpenTask(task.id)}
                  aria-label={t('reminders.openTask', { title: task.title })}
                  className="text-left text-[var(--color-text-primary)] hover:underline truncate cursor-pointer"
                  style={{ font: 'var(--text-body)' }}
                >
                  {task.title}
                </button>
                {reminderTimeText && (
                  <span
                    className="tabular-nums text-[var(--color-text-secondary)] shrink-0"
                    style={{ font: 'var(--text-caption)' }}
                  >
                    {reminderTimeText}
                  </span>
                )}
              </div>

              <Tooltip label={t('reminders.dismissTask', { title: task.title })}>
                <button
                  type="button"
                  onClick={() => onDismissTask(task.id)}
                  aria-label={t('reminders.dismissTask', { title: task.title })}
                  className="touch-target inline-flex items-center justify-center w-[var(--space-8)] h-[var(--space-8)] rounded-[var(--radius-md)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] shrink-0 cursor-pointer"
                >
                  <X size={16} weight="regular" aria-hidden="true" />
                </button>
              </Tooltip>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
