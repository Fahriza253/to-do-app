import { WarningCircle, X } from '@phosphor-icons/react';
import { useId, useState } from 'react';
import { useI18n } from '../i18n/i18n.tsx';
import { DateTimeCalendarSection } from './DateTimeCalendarSection.tsx';
import { ModalDialog } from './ModalDialog.tsx';
import { Tooltip } from './Tooltip.tsx';

export type DateTimePickerMode =
  | {
      readonly kind: 'reminder';
      readonly initialDate: string;
      readonly initialTime: string;
    }
  | {
      readonly kind: 'due-date';
      readonly initialDate: string;
    }
  | {
      readonly kind: 'due-time';
      readonly initialTime: string;
    };

/**
 * Custom date & time picker dialog/sheet (DESIGN_SYSTEM.md C-09, C-10, C-11b, FR-REM-03, FR-DUE-01..02, BR-08).
 */
export function DateTimePickerModal({
  mode,
  todayDate,
  onResolveLocalDateTime,
  onConfirmReminder,
  onConfirmDueDate,
  onConfirmDueTime,
  onClose,
}: {
  readonly mode: DateTimePickerMode | null;
  readonly todayDate: string;
  readonly onResolveLocalDateTime: (date: string, time: string) => Promise<string>;
  readonly onConfirmReminder: (utcIso: string) => Promise<string | null>;
  readonly onConfirmDueDate: (localDate: string) => Promise<void>;
  readonly onConfirmDueTime: (localTime: string) => Promise<void>;
  readonly onClose: () => void;
}) {
  if (!mode) return null;
  const modeKey =
    mode.kind === 'due-time'
      ? `due-time:${mode.initialTime}`
      : mode.kind === 'due-date'
        ? `due-date:${mode.initialDate}`
        : `reminder:${mode.initialDate}:${mode.initialTime}`;
  return (
    <DateTimePickerDialogContent
      key={modeKey}
      mode={mode}
      todayDate={todayDate}
      onResolveLocalDateTime={onResolveLocalDateTime}
      onConfirmReminder={onConfirmReminder}
      onConfirmDueDate={onConfirmDueDate}
      onConfirmDueTime={onConfirmDueTime}
      onClose={onClose}
    />
  );
}

function getInitialDateParts(baseDate: string): { readonly year: number; readonly month: number } {
  const [yStr, mStr] = baseDate.split('-');
  return {
    year: Number(yStr) || 2026,
    month: Number(mStr) || 1,
  };
}

function DateTimePickerDialogContent({
  mode,
  todayDate,
  onResolveLocalDateTime,
  onConfirmReminder,
  onConfirmDueDate,
  onConfirmDueTime,
  onClose,
}: {
  readonly mode: DateTimePickerMode;
  readonly todayDate: string;
  readonly onResolveLocalDateTime: (date: string, time: string) => Promise<string>;
  readonly onConfirmReminder: (utcIso: string) => Promise<string | null>;
  readonly onConfirmDueDate: (localDate: string) => Promise<void>;
  readonly onConfirmDueTime: (localTime: string) => Promise<void>;
  readonly onClose: () => void;
}) {
  const { t } = useI18n();
  const titleId = useId();
  const initialBaseDate =
    mode.kind === 'due-time' ? todayDate : mode.initialDate || todayDate;
  const initialParts = getInitialDateParts(initialBaseDate);
  const [selectedDate, setSelectedDate] = useState(initialBaseDate);
  const [viewYear, setViewYear] = useState(initialParts.year);
  const [viewMonth, setViewMonth] = useState(initialParts.month);
  const [timeValue, setTimeValue] = useState(
    mode.kind === 'due-date' ? '09:00' : mode.initialTime,
  );
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const titleText =
    mode.kind === 'reminder'
      ? t('picker.reminderTitle')
      : mode.kind === 'due-date'
        ? t('picker.dueDateTitle')
        : t('picker.dueTimeTitle');

  const stepMonth = (delta: number) => {
    const d = new Date(Date.UTC(viewYear, viewMonth - 1 + delta, 1));
    setViewYear(d.getUTCFullYear());
    setViewMonth(d.getUTCMonth() + 1);
  };

  const handleSave = async () => {
    setErrorKey(null);
    if (mode.kind === 'due-time') {
      if (!/^\d{2}:\d{2}$/.test(timeValue)) return;
      await onConfirmDueTime(timeValue);
      onClose();
      return;
    }

    if (mode.kind === 'due-date') {
      await onConfirmDueDate(selectedDate);
      onClose();
      return;
    }

    if (!/^\d{2}:\d{2}$/.test(timeValue)) {
      setErrorKey('errors.REMINDER_IN_PAST');
      return;
    }

    const utcIso = await onResolveLocalDateTime(selectedDate, timeValue);
    const err = await onConfirmReminder(utcIso);
    if (err) {
      setErrorKey(err);
    } else {
      onClose();
    }
  };

  return (
    <ModalDialog open variant="sheet" labelledBy={titleId} onClose={onClose}>
      <div className="flex items-center justify-between px-[var(--space-4)] pt-[var(--space-3)] pb-[var(--space-2)]">
        <h2
          id={titleId}
          className="text-[var(--color-text-primary)]"
          style={{ font: 'var(--text-title-md)' }}
        >
          {titleText}
        </h2>
        <Tooltip label={t('app.close')}>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('app.close')}
            className="touch-target inline-flex items-center justify-center w-[var(--size-control)] h-[var(--size-control)] rounded-[var(--radius-md)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] cursor-pointer"
          >
            <X size={20} weight="regular" aria-hidden="true" />
          </button>
        </Tooltip>
      </div>

      <div className="overflow-y-auto px-[var(--space-4)] pb-[var(--space-4)] space-y-[var(--space-4)]">
        {mode.kind !== 'due-time' && (
          <DateTimeCalendarSection
            disablePastDates={mode.kind === 'reminder'}
            todayDate={todayDate}
            selectedDate={selectedDate}
            viewYear={viewYear}
            viewMonth={viewMonth}
            onStepMonth={stepMonth}
            onSelectDate={(dateStr) => {
              setSelectedDate(dateStr);
              setErrorKey(null);
            }}
          />
        )}

        {(mode.kind === 'reminder' || mode.kind === 'due-time') && (
          <div>
            <label
              htmlFor="picker-time-input"
              className="block mb-[var(--space-1)] text-[var(--color-text-primary)]"
              style={{ font: 'var(--text-body-medium)' }}
            >
              {t('picker.timeLabel')}
            </label>
            <input
              id="picker-time-input"
              type="time"
              value={timeValue}
              aria-invalid={errorKey !== null ? true : undefined}
              onChange={(e) => {
                setTimeValue(e.target.value);
                setErrorKey(null);
              }}
              className={`w-full h-[var(--size-input)] px-[var(--space-4)] rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] focus:outline-none ${
                errorKey !== null
                  ? 'border-2 border-[var(--color-danger-text)]'
                  : 'border border-[var(--color-border-control)] focus:border-2 focus:border-[var(--color-focus-ring)]'
              }`}
              style={{ font: 'var(--text-body)' }}
            />
          </div>
        )}

        {errorKey !== null && (
          <div
            role="alert"
            className="flex items-center gap-[var(--space-2)] px-[var(--space-3)] py-[var(--space-2)] rounded-[var(--radius-md)] bg-[var(--color-danger-subtle)] text-[var(--color-danger-text)]"
            style={{ font: 'var(--text-caption)' }}
          >
            <WarningCircle size={16} weight="regular" aria-hidden="true" className="shrink-0" />
            <span>{t(errorKey)}</span>
          </div>
        )}
      </div>

      <div className="flex items-center justify-end gap-[var(--space-2)] px-[var(--space-4)] py-[var(--space-3)] border-t border-[var(--color-border-hairline)] pb-[calc(var(--space-3)+env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={onClose}
          className="motion-press touch-target inline-flex items-center justify-center h-[var(--size-control)] px-[var(--space-4)] rounded-[var(--radius-md)] border border-[var(--color-border-control)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] whitespace-nowrap cursor-pointer"
          style={{ font: 'var(--text-button)' }}
        >
          {t('app.cancel')}
        </button>
        <button
          type="button"
          onClick={() => void handleSave()}
          className="motion-press touch-target inline-flex items-center justify-center h-[var(--size-control)] px-[var(--space-4)] rounded-[var(--radius-md)] bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] active:bg-[var(--color-primary-pressed)] text-[var(--color-text-on-primary)] whitespace-nowrap cursor-pointer"
          style={{ font: 'var(--text-button)' }}
        >
          {t('picker.save')}
        </button>
      </div>
    </ModalDialog>
  );
}
