import type { LocalDateTimeParts, TimeZoneProjector } from './types.ts';

/**
 * Pure integer civil-calendar arithmetic and ISO-8601 UTC parsing/formatting.
 * Zero dependency on JS Date or Intl APIs.
 * Ref: PRODUCT.md Section 5.1, 7 (BR-05, BR-07, BR-08, BR-10), 10.4 (Rule 7).
 */

const ISO_UTC_CAPTURE_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|([+-])(\d{2}):(\d{2}))$/;
const LOCAL_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const LOCAL_TIME_REGEX = /^(\d{2}):(\d{2})$/;

const MS_PER_SECOND = 1_000;
const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3_600;
const SECONDS_PER_DAY = 86_400;
const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function getDaysInMonth(year: number, month: number): number {
  if (month === 2 && isLeapYear(year)) return 29;
  return DAYS_IN_MONTH[month - 1] ?? 0;
}

export function isValidCivilDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (month < 1 || month > 12 || day < 1) return false;
  return day <= getDaysInMonth(year, month);
}

/**
 * Howard Hinnant's civil-to-days algorithm (1970-01-01 == 0).
 */
export function daysFromCivil(year: number, month: number, day: number): number {
  const y = month <= 2 ? year - 1 : year;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (month + (month > 2 ? -3 : 9)) + 2) / 5) + day - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146_097 + doe - 719_468;
}

/**
 * Howard Hinnant's days-to-civil algorithm (0 == 1970-01-01).
 */
export function civilFromDays(daysSinceEpoch: number): {
  readonly year: number;
  readonly month: number;
  readonly day: number;
} {
  const z = daysSinceEpoch + 719_468;
  const era = Math.floor(z / 146_097);
  const doe = z - era * 146_097;
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1_460) + Math.floor(doe / 36_524) - Math.floor(doe / 146_096)) /
      365,
  );
  const y = yoe + era * 400;
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const day = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const month = mp + (mp < 10 ? 3 : -9);
  return {
    year: y + (month <= 2 ? 1 : 0),
    month,
    day,
  };
}

/** 1970-01-01 (day 0) was Thursday (4). */
export function weekdayFromDays(daysSinceEpoch: number): number {
  return (((daysSinceEpoch + 4) % 7) + 7) % 7;
}

export function parseIsoToEpochMs(value: string): number | null {
  const match = ISO_UTC_CAPTURE_REGEX.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);
  const fracStr = match[7];
  const zone = match[8];
  const sign = match[9];
  const offHourStr = match[10];
  const offMinStr = match[11];

  if (!isValidCivilDate(year, month, day)) return null;
  if (hour > 23 || minute > 59 || second > 59) return null;

  const ms = fracStr ? Number(fracStr.padEnd(3, '0')) : 0;

  let offsetMinutes = 0;
  if (zone !== 'Z') {
    const offHour = Number(offHourStr);
    const offMin = Number(offMinStr);
    if (offHour > 23 || offMin > 59) return null;
    const totalOffset = offHour * 60 + offMin;
    offsetMinutes = sign === '-' ? -totalOffset : totalOffset;
  }

  const days = daysFromCivil(year, month, day);
  const totalSec =
    days * SECONDS_PER_DAY +
    hour * SECONDS_PER_HOUR +
    minute * SECONDS_PER_MINUTE +
    second;
  return totalSec * MS_PER_SECOND + ms - offsetMinutes * SECONDS_PER_MINUTE * MS_PER_SECOND;
}

export function formatEpochMsAsUtcIso(epochMs: number): string {
  const totalSeconds = Math.floor(epochMs / MS_PER_SECOND);
  const ms = ((epochMs % MS_PER_SECOND) + MS_PER_SECOND) % MS_PER_SECOND;
  const days = Math.floor(totalSeconds / SECONDS_PER_DAY);
  const secOfDay = totalSeconds - days * SECONDS_PER_DAY;
  const hour = Math.floor(secOfDay / SECONDS_PER_HOUR);
  const minute = Math.floor((secOfDay % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
  const second = secOfDay % SECONDS_PER_MINUTE;
  const { year, month, day } = civilFromDays(days);

  return `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}:${pad2(second)}.${String(ms).padStart(3, '0')}Z`;
}

export function isValidIsoUtc(value: string): boolean {
  return parseIsoToEpochMs(value) !== null;
}

export function isValidLocalDate(value: string): boolean {
  const match = LOCAL_DATE_REGEX.exec(value);
  if (!match) return false;
  return isValidCivilDate(Number(match[1]), Number(match[2]), Number(match[3]));
}

export function isValidLocalTime(value: string): boolean {
  const match = LOCAL_TIME_REGEX.exec(value);
  if (!match) return false;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59;
}

export function compareIsoInstants(a: string, b: string): number {
  const msA = parseIsoToEpochMs(a);
  const msB = parseIsoToEpochMs(b);
  if (msA === null || msB === null) {
    throw new Error(`Invalid ISO timestamp comparison: "${a}" vs "${b}"`);
  }
  return msA - msB;
}

export function addDaysUtc(utcIso: string, days: number): string {
  const ms = parseIsoToEpochMs(utcIso);
  if (ms === null) {
    throw new Error(`Invalid UTC ISO timestamp: ${utcIso}`);
  }
  return formatEpochMsAsUtcIso(ms + days * SECONDS_PER_DAY * MS_PER_SECOND);
}

export function addDaysToLocalDate(dateStr: string, days: number): string {
  const match = LOCAL_DATE_REGEX.exec(dateStr);
  if (!match) {
    throw new Error(`Invalid local date: ${dateStr}`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!isValidCivilDate(year, month, day)) {
    throw new Error(`Invalid local date: ${dateStr}`);
  }
  const next = civilFromDays(daysFromCivil(year, month, day) + days);
  return `${String(next.year).padStart(4, '0')}-${pad2(next.month)}-${pad2(next.day)}`;
}

export const UTC_PROJECTOR: TimeZoneProjector = {
  toLocalDateTimeParts(utcIso: string): LocalDateTimeParts {
    const epochMs = parseIsoToEpochMs(utcIso);
    if (epochMs === null) {
      throw new Error(`Invalid UTC ISO timestamp: ${utcIso}`);
    }
    const totalSeconds = Math.floor(epochMs / MS_PER_SECOND);
    const days = Math.floor(totalSeconds / SECONDS_PER_DAY);
    const secOfDay = totalSeconds - days * SECONDS_PER_DAY;
    const hour = Math.floor(secOfDay / SECONDS_PER_HOUR);
    const minute = Math.floor((secOfDay % SECONDS_PER_HOUR) / SECONDS_PER_MINUTE);
    const second = secOfDay % SECONDS_PER_MINUTE;
    const { year, month, day } = civilFromDays(days);

    return {
      date: `${String(year).padStart(4, '0')}-${pad2(month)}-${pad2(day)}`,
      time: `${pad2(hour)}:${pad2(minute)}`,
      year,
      month,
      day,
      hour,
      minute,
      second,
      weekday: weekdayFromDays(days),
    };
  },

  localDateTimeToUtcIso(dateStr: string, timeStr: string): string {
    const dMatch = LOCAL_DATE_REGEX.exec(dateStr);
    const tMatch = LOCAL_TIME_REGEX.exec(timeStr);
    if (!dMatch || !tMatch) {
      throw new Error(`Invalid local date/time: ${dateStr} ${timeStr}`);
    }
    const year = Number(dMatch[1]);
    const month = Number(dMatch[2]);
    const day = Number(dMatch[3]);
    const hour = Number(tMatch[1]);
    const minute = Number(tMatch[2]);
    if (!isValidCivilDate(year, month, day) || hour > 23 || minute > 59) {
      throw new Error(`Invalid local date/time: ${dateStr} ${timeStr}`);
    }
    const totalSec =
      daysFromCivil(year, month, day) * SECONDS_PER_DAY +
      hour * SECONDS_PER_HOUR +
      minute * SECONDS_PER_MINUTE;
    return formatEpochMsAsUtcIso(totalSec * MS_PER_SECOND);
  },
};
