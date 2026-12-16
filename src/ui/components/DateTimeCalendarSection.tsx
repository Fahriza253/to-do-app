import { CaretLeft, CaretRight } from '@phosphor-icons/react';
import { useMemo } from 'react';
import {
  formatCalendarDayLabel,
  formatCalendarMonthYear,
  formatNumber,
  getLocaleFirstDayOfWeek,
  getShortWeekdayLabels,
} from '../i18n/formatters.ts';
import { useI18n } from '../i18n/i18n.tsx';
import { Tooltip } from './Tooltip.tsx';

interface CalendarCell {
  readonly dateStr: string;
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly inCurrentMonth: boolean;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toDateStr(year: number, month1To12: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${pad2(month1To12)}-${pad2(day)}`;
}

function buildCalendarGrid(
  viewYear: number,
  viewMonth1To12: number,
  firstDayOfWeek: 0 | 1,
): readonly CalendarCell[] {
  const firstOfMonth = new Date(Date.UTC(viewYear, viewMonth1To12 - 1, 1));
  const firstWeekday = firstOfMonth.getUTCDay();
  const leadingDays = (firstWeekday - firstDayOfWeek + 7) % 7;

  const cells: CalendarCell[] = [];
  for (let i = 0; i < 42; i += 1) {
    const d = new Date(Date.UTC(viewYear, viewMonth1To12 - 1, 1 - leadingDays + i));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth() + 1;
    const day = d.getUTCDate();
    cells.push({
      dateStr: toDateStr(y, m, day),
      year: y,
      month: m,
      day,
      inCurrentMonth: y === viewYear && m === viewMonth1To12,
    });
  }
  return cells;
}

/**
 * Month navigation and 7-column calendar grid used by DateTimePickerModal.
 */
export function DateTimeCalendarSection({
  disablePastDates,
  todayDate,
  selectedDate,
  viewYear,
  viewMonth,
  onStepMonth,
  onSelectDate,
}: {
  readonly disablePastDates: boolean;
  readonly todayDate: string;
  readonly selectedDate: string;
  readonly viewYear: number;
  readonly viewMonth: number;
  readonly onStepMonth: (delta: number) => void;
  readonly onSelectDate: (dateStr: string) => void;
}) {
  const { locale, t } = useI18n();
  const firstDayOfWeek = getLocaleFirstDayOfWeek(locale);
  const weekdayLabels = useMemo(
    () => getShortWeekdayLabels(locale, firstDayOfWeek),
    [locale, firstDayOfWeek],
  );
  const grid = useMemo(
    () => buildCalendarGrid(viewYear, viewMonth, firstDayOfWeek),
    [viewYear, viewMonth, firstDayOfWeek],
  );

  return (
    <div>
      <div className="flex items-center justify-between mb-[var(--space-2)]">
        <span
          className="text-[var(--color-text-primary)]"
          style={{ font: 'var(--text-body-medium)' }}
        >
          {formatCalendarMonthYear(viewYear, viewMonth, locale)}
        </span>
        <div className="flex items-center gap-[var(--space-1)]">
          <Tooltip label={t('picker.previousMonth')}>
            <button
              type="button"
              onClick={() => onStepMonth(-1)}
              aria-label={t('picker.previousMonth')}
              className="touch-target inline-flex items-center justify-center w-[var(--size-control)] h-[var(--size-control)] rounded-[var(--radius-md)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] cursor-pointer"
            >
              <CaretLeft size={18} weight="regular" aria-hidden="true" />
            </button>
          </Tooltip>
          <Tooltip label={t('picker.nextMonth')}>
            <button
              type="button"
              onClick={() => onStepMonth(1)}
              aria-label={t('picker.nextMonth')}
              className="touch-target inline-flex items-center justify-center w-[var(--size-control)] h-[var(--size-control)] rounded-[var(--radius-md)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] cursor-pointer"
            >
              <CaretRight size={18} weight="regular" aria-hidden="true" />
            </button>
          </Tooltip>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-[var(--space-0-5)] mb-[var(--space-1)]">
        {weekdayLabels.map((label) => (
          <div
            key={label}
            className="text-center py-[var(--space-1)] text-[var(--color-text-tertiary)]"
            style={{ font: 'var(--text-caption-medium)' }}
          >
            {label}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-[var(--space-0-5)]">
        {grid.map((cell) => {
          const isToday = cell.dateStr === todayDate;
          const isSelected = cell.dateStr === selectedDate;
          const isDisabled = disablePastDates && cell.dateStr < todayDate;

          return (
            <button
              key={cell.dateStr}
              type="button"
              disabled={isDisabled}
              aria-label={formatCalendarDayLabel(cell.year, cell.month, cell.day, locale)}
              aria-pressed={isSelected}
              onClick={() => onSelectDate(cell.dateStr)}
              className={`touch-target inline-flex items-center justify-center w-full h-[var(--size-control)] rounded-[var(--radius-md)] tabular-nums transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] ${
                isDisabled
                  ? 'text-[var(--color-text-disabled)] cursor-not-allowed'
                  : isSelected
                    ? 'bg-[var(--color-primary)] text-[var(--color-text-on-primary)] cursor-pointer'
                    : isToday
                      ? 'border border-[var(--color-border-control)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] cursor-pointer'
                      : cell.inCurrentMonth
                        ? 'text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] cursor-pointer'
                        : 'text-[var(--color-text-tertiary)] hover:bg-[var(--color-bg-hover)] cursor-pointer'
              }`}
              style={{ font: 'var(--text-body)' }}
            >
              {formatNumber(cell.day, locale)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
