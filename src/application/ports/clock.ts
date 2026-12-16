import type { LocalDateTimeParts, TimeZoneProjector } from '../../domain/index.ts';

/**
 * Clock port for deterministic time and timezone injection.
 * Extends TimeZoneProjector so application/query logic never touches Intl directly.
 * Ref: PRODUCT.md Section 10.3, 10.4 (Rule 5).
 */
export interface Clock extends TimeZoneProjector {
  /** Current instant as an ISO 8601 UTC string. */
  now(): string;
  /** Current IANA timezone identifier (e.g. "Asia/Jakarta"). */
  timeZone(): string;
  /** Current local YYYY-MM-DD date in the active timezone. */
  todayDate(): string;
  /** Projects an arbitrary UTC ISO instant into local parts in the active timezone. */
  toLocalParts(utcIso: string): LocalDateTimeParts;
  /** Converts a local YYYY-MM-DD + HH:mm in the active timezone to UTC ISO. */
  localToUtcIso(dateStr: string, timeStr: string): string;
}
