import type { Clock } from '../../application/index.ts';
import type { LocalDateTimeParts, TimeZoneProjector } from '../../domain/index.ts';
import { intlTimeZoneProjector } from './intl-timezone.ts';

/**
 * System clock adapter using Date and IntlTimeZoneProjector.
 * Ref: PRODUCT.md Section 10.3.
 */
export class SystemClock implements Clock {
  constructor(private readonly projector: TimeZoneProjector = intlTimeZoneProjector) {}

  now(): string {
    return new Date().toISOString();
  }

  timeZone(): string {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  }

  todayDate(): string {
    return this.toLocalParts(this.now()).date;
  }

  toLocalParts(utcIso: string): LocalDateTimeParts {
    return this.projector.toLocalDateTimeParts(utcIso, this.timeZone());
  }

  localToUtcIso(dateStr: string, timeStr: string): string {
    return this.projector.localDateTimeToUtcIso(dateStr, timeStr, this.timeZone());
  }

  toLocalDateTimeParts(utcIso: string, timeZone: string): LocalDateTimeParts {
    return this.projector.toLocalDateTimeParts(utcIso, timeZone);
  }

  localDateTimeToUtcIso(dateStr: string, timeStr: string, timeZone: string): string {
    return this.projector.localDateTimeToUtcIso(dateStr, timeStr, timeZone);
  }
}
