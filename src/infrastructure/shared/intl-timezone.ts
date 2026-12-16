import {
  daysFromCivil,
  formatEpochMsAsUtcIso,
  parseIsoToEpochMs,
  UTC_PROJECTOR,
  type LocalDateTimeParts,
  type TimeZoneProjector,
} from '../../domain/index.ts';

/**
 * Intl.DateTimeFormat-backed TimeZoneProjector adapter for web/JS runtimes.
 * Preserves 4-iteration DST wall-clock convergence without leaking Intl into domain.
 */

const WEEKDAY_MAP: Readonly<Record<string, number>> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export class IntlTimeZoneProjector implements TimeZoneProjector {
  private readonly formatters = new Map<string, Intl.DateTimeFormat>();

  private getFormatter(timeZone: string): Intl.DateTimeFormat {
    let formatter = this.formatters.get(timeZone);
    if (!formatter) {
      formatter = new Intl.DateTimeFormat('en-US', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        weekday: 'short',
        hourCycle: 'h23',
      });
      this.formatters.set(timeZone, formatter);
    }
    return formatter;
  }

  toLocalDateTimeParts(utcIso: string, timeZone: string): LocalDateTimeParts {
    if (timeZone === 'UTC' || timeZone === 'Etc/UTC') {
      return UTC_PROJECTOR.toLocalDateTimeParts(utcIso, timeZone);
    }

    const epochMs = parseIsoToEpochMs(utcIso);
    if (epochMs === null) {
      throw new Error(`Invalid UTC ISO timestamp: ${utcIso}`);
    }

    const parts = this.getFormatter(timeZone).formatToParts(new Date(epochMs));
    let year = 0;
    let month = 0;
    let day = 0;
    let hour = 0;
    let minute = 0;
    let second = 0;
    let weekdayStr = 'Sun';

    for (const part of parts) {
      if (part.type === 'year') year = Number(part.value);
      else if (part.type === 'month') month = Number(part.value);
      else if (part.type === 'day') day = Number(part.value);
      else if (part.type === 'hour') hour = Number(part.value) % 24;
      else if (part.type === 'minute') minute = Number(part.value);
      else if (part.type === 'second') second = Number(part.value);
      else if (part.type === 'weekday') weekdayStr = part.value;
    }

    return {
      date: `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`,
      time: `${pad2(hour)}:${pad2(minute)}`,
      year,
      month,
      day,
      hour,
      minute,
      second,
      weekday: WEEKDAY_MAP[weekdayStr] ?? 0,
    };
  }

  localDateTimeToUtcIso(dateStr: string, timeStr: string, timeZone: string): string {
    if (timeZone === 'UTC' || timeZone === 'Etc/UTC') {
      return UTC_PROJECTOR.localDateTimeToUtcIso(dateStr, timeStr, timeZone);
    }

    const targetUtcIso = UTC_PROJECTOR.localDateTimeToUtcIso(dateStr, timeStr, 'UTC');
    const targetWallMs = parseIsoToEpochMs(targetUtcIso);
    if (targetWallMs === null) {
      throw new Error(`Invalid local date/time: ${dateStr} ${timeStr}`);
    }

    let guessMs = targetWallMs;
    for (let i = 0; i < 4; i++) {
      const p = this.toLocalDateTimeParts(formatEpochMsAsUtcIso(guessMs), timeZone);
      const actualWallSec =
        daysFromCivil(p.year, p.month, p.day) * 86_400 +
        p.hour * 3_600 +
        p.minute * 60 +
        p.second;
      const diff = targetWallMs - actualWallSec * 1_000;
      if (diff === 0) break;
      guessMs += diff;
    }

    return formatEpochMsAsUtcIso(guessMs);
  }
}

export const intlTimeZoneProjector = new IntlTimeZoneProjector();
