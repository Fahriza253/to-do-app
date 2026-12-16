import {
  addDaysToLocalDate,
  formatEpochMsAsUtcIso,
  pad2,
  parseIsoToEpochMs,
} from './calendar.ts';
import type {
  DueDatePresets,
  LocalDateTimeParts,
  ReminderPresets,
  TimeZoneProjector,
} from './types.ts';

/**
 * Pure due-date and reminder preset calculations.
 * Ref: PRODUCT.md FR-DUE-01, FR-LOC-04, BR-07, AC-07.
 */

function getDaysUntilNextMonday(weekday: number): number {
  return weekday === 1 ? 7 : (8 - weekday) % 7;
}

export function getLocalDateTimeParts(
  utcIso: string,
  timeZone: string,
  projector: TimeZoneProjector,
): LocalDateTimeParts {
  return projector.toLocalDateTimeParts(utcIso, timeZone);
}

export function localDateTimeToUtcIso(
  dateStr: string,
  timeStr: string,
  timeZone: string,
  projector: TimeZoneProjector,
): string {
  return projector.localDateTimeToUtcIso(dateStr, timeStr, timeZone);
}

export function computeDueDatePresetsFromParts(
  nowParts: Pick<LocalDateTimeParts, 'date' | 'weekday'>,
): DueDatePresets {
  return {
    today: nowParts.date,
    tomorrow: addDaysToLocalDate(nowParts.date, 1),
    nextWeek: addDaysToLocalDate(
      nowParts.date,
      getDaysUntilNextMonday(nowParts.weekday),
    ),
  };
}

export function computeDueDatePresets(
  nowIso: string,
  timeZone: string,
  projector: TimeZoneProjector,
): DueDatePresets {
  return computeDueDatePresetsFromParts(
    projector.toLocalDateTimeParts(nowIso, timeZone),
  );
}

export function computeReminderPresets(
  nowIso: string,
  timeZone: string,
  projector: TimeZoneProjector,
): ReminderPresets {
  const nowMs = parseIsoToEpochMs(nowIso);
  if (nowMs === null) {
    throw new Error(`Invalid UTC ISO timestamp: ${nowIso}`);
  }

  const nowParts = projector.toLocalDateTimeParts(nowIso, timeZone);

  // Later today = now + 3 hours, rounded up to the next 5 minutes, same calendar day only.
  const plus3hMs = nowMs + 3 * 3_600_000;
  const plus3hParts = projector.toLocalDateTimeParts(
    formatEpochMsAsUtcIso(plus3hMs),
    timeZone,
  );

  let laterToday: string | null = null;
  if (plus3hParts.date === nowParts.date) {
    const subMinuteMs = ((plus3hMs % 60_000) + 60_000) % 60_000;
    const hasFraction = plus3hParts.second > 0 || subMinuteMs > 0;
    const rem = plus3hParts.minute % 5;
    let addMinutes = 0;
    if (rem !== 0) {
      addMinutes = 5 - rem;
    } else if (hasFraction) {
      addMinutes = 5;
    }
    const totalMinutes = plus3hParts.hour * 60 + plus3hParts.minute + addMinutes;
    if (totalMinutes < 1440) {
      const roundedHour = Math.floor(totalMinutes / 60);
      const roundedMinute = totalMinutes % 60;
      const roundedTime = `${pad2(roundedHour)}:${pad2(roundedMinute)}`;
      laterToday = projector.localDateTimeToUtcIso(
        plus3hParts.date,
        roundedTime,
        timeZone,
      );
    }
  }

  // Tomorrow = next calendar day at 09:00 local time.
  const tomorrowDate = addDaysToLocalDate(nowParts.date, 1);
  const tomorrow = projector.localDateTimeToUtcIso(tomorrowDate, '09:00', timeZone);

  // Next week = next Monday at 09:00 local time (if Monday, 7 days from now).
  const daysUntilMonday = getDaysUntilNextMonday(nowParts.weekday);
  const nextMondayDate = addDaysToLocalDate(nowParts.date, daysUntilMonday);
  const nextWeek = projector.localDateTimeToUtcIso(nextMondayDate, '09:00', timeZone);

  return {
    laterToday,
    tomorrow,
    nextWeek,
  };
}
