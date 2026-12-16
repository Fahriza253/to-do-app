/**
 * Core date/time value types and timezone projection port interface.
 * Ref: PRODUCT.md Section 5.1, 7 (BR-07), 10.4 (Rule 7).
 */

export interface LocalDateTimeParts {
  readonly date: string;
  readonly time: string;
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
  /** 0 = Sunday, 1 = Monday, ..., 6 = Saturday */
  readonly weekday: number;
}

export interface DueDatePresets {
  readonly today: string;
  readonly tomorrow: string;
  readonly nextWeek: string;
}

export interface ReminderPresets {
  readonly laterToday: string | null;
  readonly tomorrow: string;
  readonly nextWeek: string;
}

export interface TimeZoneProjector {
  toLocalDateTimeParts(utcIso: string, timeZone: string): LocalDateTimeParts;
  localDateTimeToUtcIso(dateStr: string, timeStr: string, timeZone: string): string;
}
