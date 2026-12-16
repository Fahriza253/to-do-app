import {
  Bell,
  BellSlash,
  CalendarBlank,
  CalendarPlus,
  Clock,
  Sun,
  Trash,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import type {
  NotificationPermissionState,
  SchedulePresets,
  TaskDetailData,
} from '../../application/index.ts';
import {
  formatDueChipLabel,
  formatLocalTimeString,
  formatReminderDateTime,
  formatShortDate,
  formatShortWeekdayAndTime,
  formatTimeOfDay,
} from '../i18n/formatters.ts';
import { useI18n } from '../i18n/i18n.tsx';
import { ActionMenu, type ActionMenuItem } from './ActionMenu.tsx';
import type { DateTimePickerMode } from './DateTimePickerModal.tsx';
import { Tooltip } from './Tooltip.tsx';

export function TaskDetailScheduleSection({
  task,
  reminderLocalParts,
  isOverdue,
  todayDate,
  timeZone,
  notificationPermission,
  schedulePresets,
  onUpdateReminder,
  onUpdateDueDateTime,
  onOpenPicker,
}: {
  readonly task: TaskDetailData['task'];
  readonly reminderLocalParts: TaskDetailData['reminderLocalParts'];
  readonly isOverdue: boolean;
  readonly todayDate: string;
  readonly timeZone: string;
  readonly notificationPermission: NotificationPermissionState;
  readonly schedulePresets: SchedulePresets;
  readonly onUpdateReminder: (
    taskId: string,
    reminderAt: string | null,
  ) => Promise<string | null>;
  readonly onUpdateDueDateTime: (
    taskId: string,
    dueDate: string | null,
    dueTime?: string | null,
  ) => Promise<void>;
  readonly onOpenPicker: (mode: DateTimePickerMode) => void;
}) {
  const { t } = useI18n();

  return (
    <section className="pt-[var(--space-1)] border-t border-[var(--color-border-soft)]">
      <ReminderActionRow
        taskId={task.id}
        reminderAt={task.reminderAt}
        reminderLocalParts={reminderLocalParts}
        todayDate={todayDate}
        timeZone={timeZone}
        presets={schedulePresets.reminder}
        onUpdateReminder={onUpdateReminder}
        onOpenPicker={onOpenPicker}
      />

      {/* FR-REM-07 / C-11b: Notifications off inline notice */}
      {task.reminderAt !== null &&
        (notificationPermission === 'denied' ||
          notificationPermission === 'unsupported') && (
          <div
            role="status"
            className="my-[var(--space-2)] flex items-start gap-[var(--space-2)] px-[var(--space-3)] py-[var(--space-2)] rounded-[var(--radius-md)] bg-[var(--color-tint-sky)] text-[var(--color-text-secondary)]"
            style={{ font: 'var(--text-caption)' }}
          >
            <BellSlash
              size={16}
              weight="regular"
              aria-hidden="true"
              className="shrink-0 mt-[var(--space-0-5)]"
            />
            <span>{t('tasks.notificationsOff')}</span>
          </div>
        )}

      <DueDateActionRow
        task={task}
        isOverdue={isOverdue}
        todayDate={todayDate}
        presets={schedulePresets.due}
        onUpdateDueDateTime={onUpdateDueDateTime}
        onOpenPicker={onOpenPicker}
      />
    </section>
  );
}

function ReminderActionRow({
  taskId,
  reminderAt,
  reminderLocalParts,
  todayDate,
  timeZone,
  presets,
  onUpdateReminder,
  onOpenPicker,
}: {
  readonly taskId: string;
  readonly reminderAt: string | null;
  readonly reminderLocalParts: TaskDetailData['reminderLocalParts'];
  readonly todayDate: string;
  readonly timeZone: string;
  readonly presets: SchedulePresets['reminder'];
  readonly onUpdateReminder: (
    taskId: string,
    reminderAt: string | null,
  ) => Promise<string | null>;
  readonly onOpenPicker: (mode: DateTimePickerMode) => void;
}) {
  const { locale, t } = useI18n();

  const items: ActionMenuItem[] = [
    ...(presets.laterToday !== null
      ? [
          {
            id: 'reminder-later-today',
            label: t('tasks.laterToday'),
            detail: formatTimeOfDay(presets.laterToday, locale, timeZone),
            icon: <Clock size={18} weight="regular" />,
            onSelect: () => void onUpdateReminder(taskId, presets.laterToday),
          } satisfies ActionMenuItem,
        ]
      : []),
    {
      id: 'reminder-tomorrow',
      label: t('tasks.tomorrow'),
      detail: formatShortWeekdayAndTime(presets.tomorrow, locale, timeZone),
      icon: <Sun size={18} weight="regular" />,
      onSelect: () => void onUpdateReminder(taskId, presets.tomorrow),
    },
    {
      id: 'reminder-next-week',
      label: t('tasks.nextWeek'),
      detail: formatShortWeekdayAndTime(presets.nextWeek, locale, timeZone),
      icon: <CalendarBlank size={18} weight="regular" />,
      onSelect: () => void onUpdateReminder(taskId, presets.nextWeek),
    },
    {
      id: 'reminder-pick-date-time',
      label: t('tasks.pickDateTime'),
      icon: <CalendarPlus size={18} weight="regular" />,
      dividerBefore: true,
      onSelect: () =>
        onOpenPicker({
          kind: 'reminder',
          initialDate: reminderLocalParts?.date ?? todayDate,
          initialTime: reminderLocalParts?.time ?? '09:00',
        }),
    },
    ...(reminderAt !== null
      ? [
          {
            id: 'reminder-remove',
            label: t('tasks.removeReminder'),
            icon: <Trash size={18} weight="regular" />,
            danger: true,
            dividerBefore: true,
            onSelect: () => void onUpdateReminder(taskId, null),
          } satisfies ActionMenuItem,
        ]
      : []),
  ];

  return (
    <ActionMenu
      ariaLabel={t('tasks.remindMe')}
      items={items}
      menuWidth="full"
      containerClassName="relative border-b border-[var(--color-border-soft)]"
      renderTrigger={(triggerProps) => (
        <button
          {...triggerProps}
          className="touch-target flex-1 min-w-0 flex items-center gap-[var(--space-3)] py-[var(--space-2)] px-[var(--space-2)] -ml-[var(--space-2)] rounded-[var(--radius-md)] hover:bg-[var(--color-bg-hover)] text-left cursor-pointer"
        >
          <Bell
            size={20}
            weight="regular"
            aria-hidden="true"
            className={
              reminderAt !== null
                ? 'text-[var(--color-primary-text)] shrink-0'
                : 'text-[var(--color-text-secondary)] shrink-0'
            }
          />
          <span className="min-w-0 flex-1">
            {reminderAt !== null ? (
              <span
                className="block truncate text-[var(--color-primary-text)]"
                style={{ font: 'var(--text-body-medium)' }}
              >
                {t('tasks.reminderValue', {
                  time: formatReminderDateTime(
                    reminderAt,
                    reminderLocalParts?.date ?? todayDate,
                    locale,
                    todayDate,
                    timeZone,
                  ),
                })}
              </span>
            ) : (
              <span
                className="block text-[var(--color-text-primary)]"
                style={{ font: 'var(--text-body)' }}
              >
                {t('tasks.remindMe')}
              </span>
            )}
          </span>
        </button>
      )}
      trailingAccessory={(closeMenu) =>
        reminderAt !== null ? (
          <Tooltip label={t('tasks.removeReminder')}>
            <button
              type="button"
              aria-label={t('tasks.removeReminder')}
              onClick={() => {
                closeMenu();
                void onUpdateReminder(taskId, null);
              }}
              className="touch-target inline-flex items-center justify-center w-[var(--space-8)] h-[var(--space-8)] rounded-[var(--radius-md)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] shrink-0 cursor-pointer"
            >
              <X size={16} weight="regular" aria-hidden="true" />
            </button>
          </Tooltip>
        ) : null
      }
    />
  );
}

function DueDateActionRow({
  task,
  isOverdue,
  todayDate,
  presets,
  onUpdateDueDateTime,
  onOpenPicker,
}: {
  readonly task: TaskDetailData['task'];
  readonly isOverdue: boolean;
  readonly todayDate: string;
  readonly presets: SchedulePresets['due'];
  readonly onUpdateDueDateTime: (
    taskId: string,
    dueDate: string | null,
    dueTime?: string | null,
  ) => Promise<void>;
  readonly onOpenPicker: (mode: DateTimePickerMode) => void;
}) {
  const { locale, t } = useI18n();
  const dueToday = !isOverdue && !task.isCompleted && task.dueDate === todayDate;
  const dueLabel =
    task.dueDate !== null
      ? formatDueChipLabel(task.dueDate, task.dueTime, locale, todayDate)
      : null;

  const items: ActionMenuItem[] = [
    {
      id: 'due-today',
      label: t('tasks.dueToday'),
      detail: formatShortDate(presets.today, locale, todayDate),
      icon: <Sun size={18} weight="regular" />,
      onSelect: () => void onUpdateDueDateTime(task.id, presets.today),
    },
    {
      id: 'due-tomorrow',
      label: t('tasks.tomorrow'),
      detail: formatShortDate(presets.tomorrow, locale, todayDate),
      icon: <CalendarBlank size={18} weight="regular" />,
      onSelect: () => void onUpdateDueDateTime(task.id, presets.tomorrow),
    },
    {
      id: 'due-next-week',
      label: t('tasks.nextWeek'),
      detail: formatShortDate(presets.nextWeek, locale, todayDate),
      icon: <CalendarBlank size={18} weight="regular" />,
      onSelect: () => void onUpdateDueDateTime(task.id, presets.nextWeek),
    },
    {
      id: 'due-pick-date',
      label: t('tasks.pickDate'),
      icon: <CalendarPlus size={18} weight="regular" />,
      dividerBefore: true,
      onSelect: () =>
        onOpenPicker({
          kind: 'due-date',
          initialDate: task.dueDate ?? todayDate,
        }),
    },
    ...(task.dueDate !== null
      ? [
          {
            id: 'due-remove',
            label: t('tasks.removeDueDate'),
            icon: <Trash size={18} weight="regular" />,
            danger: true,
            dividerBefore: true,
            onSelect: () => void onUpdateDueDateTime(task.id, null, null),
          } satisfies ActionMenuItem,
        ]
      : []),
  ];

  return (
    <ActionMenu
      ariaLabel={t('tasks.addDueDate')}
      items={items}
      menuWidth="full"
      containerClassName="relative border-b border-[var(--color-border-soft)] py-[var(--space-1)]"
      renderTrigger={(triggerProps) => (
        <button
          {...triggerProps}
          className="touch-target flex-1 min-w-0 flex items-center gap-[var(--space-3)] py-[var(--space-2)] px-[var(--space-2)] -ml-[var(--space-2)] rounded-[var(--radius-md)] hover:bg-[var(--color-bg-hover)] text-left cursor-pointer"
        >
          {isOverdue ? (
            <WarningCircle
              size={20}
              weight="regular"
              aria-hidden="true"
              className="text-[var(--color-danger-text)] shrink-0"
            />
          ) : (
            <CalendarBlank
              size={20}
              weight="regular"
              aria-hidden="true"
              className={
                dueToday
                  ? 'text-[var(--color-primary-text)] shrink-0'
                  : 'text-[var(--color-text-secondary)] shrink-0'
              }
            />
          )}
          <span className="min-w-0 flex-1">
            {dueLabel !== null ? (
              <span
                className={`block truncate ${
                  isOverdue
                    ? 'text-[var(--color-danger-text)]'
                    : dueToday
                      ? 'text-[var(--color-primary-text)]'
                      : 'text-[var(--color-text-primary)]'
                }`}
                style={{ font: 'var(--text-body-medium)' }}
              >
                {t('tasks.duePrefix', { date: dueLabel })}
              </span>
            ) : (
              <span
                className="block text-[var(--color-text-primary)]"
                style={{ font: 'var(--text-body)' }}
              >
                {t('tasks.addDueDate')}
              </span>
            )}
          </span>
        </button>
      )}
      trailingAccessory={(closeMenu) =>
        task.dueDate !== null ? (
          <Tooltip label={t('tasks.removeDueDate')}>
            <button
              type="button"
              aria-label={t('tasks.removeDueDate')}
              onClick={() => {
                closeMenu();
                void onUpdateDueDateTime(task.id, null, null);
              }}
              className="touch-target inline-flex items-center justify-center w-[var(--space-8)] h-[var(--space-8)] rounded-[var(--radius-md)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] shrink-0 cursor-pointer"
            >
              <X size={16} weight="regular" aria-hidden="true" />
            </button>
          </Tooltip>
        ) : null
      }
      belowTrigger={(closeMenu) =>
        task.dueDate !== null ? (
          <DueTimeChipRow
            taskId={task.id}
            dueDate={task.dueDate}
            dueTime={task.dueTime}
            onCloseMenu={closeMenu}
            onOpenPicker={onOpenPicker}
            onUpdateDueDateTime={onUpdateDueDateTime}
          />
        ) : null
      }
    />
  );
}

function DueTimeChipRow({
  taskId,
  dueDate,
  dueTime,
  onCloseMenu,
  onOpenPicker,
  onUpdateDueDateTime,
}: {
  readonly taskId: string;
  readonly dueDate: string;
  readonly dueTime: string | null;
  readonly onCloseMenu: () => void;
  readonly onOpenPicker: (mode: DateTimePickerMode) => void;
  readonly onUpdateDueDateTime: (
    taskId: string,
    dueDate: string | null,
    dueTime?: string | null,
  ) => Promise<void>;
}) {
  const { locale, t } = useI18n();

  return (
    <div className="flex items-center gap-[var(--space-2)] pl-[var(--space-8)] pb-[var(--space-2)]">
      <button
        type="button"
        onClick={() => {
          onCloseMenu();
          onOpenPicker({
            kind: 'due-time',
            initialTime: dueTime ?? '09:00',
          });
        }}
        className="touch-target inline-flex items-center gap-[var(--space-1)] h-[var(--space-6)] px-[var(--space-2)] rounded-[var(--radius-sm)] bg-[var(--color-bg-hover)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer tabular-nums"
        style={{ font: 'var(--text-caption-medium)' }}
      >
        <Clock size={14} weight="regular" aria-hidden="true" />
        <span>
          {dueTime !== null ? formatLocalTimeString(dueTime, locale) : t('tasks.addTime')}
        </span>
      </button>

      {dueTime !== null && (
        <Tooltip label={t('tasks.removeTime')}>
          <button
            type="button"
            aria-label={t('tasks.removeTime')}
            onClick={() => void onUpdateDueDateTime(taskId, dueDate, null)}
            className="touch-target inline-flex items-center justify-center w-[var(--space-6)] h-[var(--space-6)] rounded-[var(--radius-sm)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] cursor-pointer"
          >
            <X size={14} weight="regular" aria-hidden="true" />
          </button>
        </Tooltip>
      )}
    </div>
  );
}
