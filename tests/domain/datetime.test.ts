import { describe, expect, it } from 'vitest';
import {
  addDaysToLocalDate,
  addDaysUtc,
  compareIsoInstants,
  computeDueDatePresets,
  computeDueDatePresetsFromParts,
  computeReminderPresets,
  getLocalDateTimeParts,
  isValidIsoUtc,
  isValidLocalDate,
  isValidLocalTime,
  localDateTimeToUtcIso,
  UTC_PROJECTOR,
} from '../../src/domain/index.ts';
import { intlTimeZoneProjector, SystemClock } from '../../src/infrastructure/index.ts';
import { FakeClock } from '../fakes/in-memory-ports.ts';

describe('domain/datetime (Section 10.4 Rule 7, BR-07, AC-07, FR-DUE-01)', () => {
  it('validates local dates and ISO timestamps with pure civil-calendar rules', () => {
    expect(isValidLocalDate('2024-02-29')).toBe(true);
    expect(isValidLocalDate('2000-02-29')).toBe(true);
    expect(isValidLocalDate('1900-02-29')).toBe(false);
    expect(isValidLocalDate('2100-02-29')).toBe(false);
    expect(isValidLocalDate('2026-02-29')).toBe(false);
    expect(isValidLocalDate('2026-04-31')).toBe(false);
    expect(isValidLocalDate('2026-12-31')).toBe(true);

    expect(isValidLocalTime('00:00')).toBe(true);
    expect(isValidLocalTime('23:59')).toBe(true);
    expect(isValidLocalTime('24:00')).toBe(false);

    expect(isValidIsoUtc('2026-11-14T09:00:00.000Z')).toBe(true);
    expect(isValidIsoUtc('2026-11-14T16:00:00.5+07:00')).toBe(true);
    expect(isValidIsoUtc('2026-02-30T00:00:00.000Z')).toBe(false);
    expect(isValidIsoUtc('2026-11-14T24:00:00.000Z')).toBe(false);
    expect(isValidIsoUtc('2026-11-14T09:00:00+25:00')).toBe(false);
    expect(isValidIsoUtc('not-a-date')).toBe(false);

    expect(
      compareIsoInstants('2026-11-14T14:00:00+07:00', '2026-11-14T07:00:00.000Z'),
    ).toBe(0);
    expect(
      compareIsoInstants('2026-11-14T07:00:00.5Z', '2026-11-14T07:00:00.499Z'),
    ).toBe(1);
  });

  it('adds days forward and backward across month, leap-day, and year boundaries', () => {
    expect(addDaysToLocalDate('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysToLocalDate('2026-01-01', -1)).toBe('2025-12-31');
    expect(addDaysToLocalDate('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDaysToLocalDate('2024-03-01', -1)).toBe('2024-02-29');
    expect(addDaysToLocalDate('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDaysToLocalDate('2026-03-01', -1)).toBe('2026-02-28');
    expect(addDaysUtc('2026-11-14T09:00:00.000Z', -30)).toBe('2026-10-15T09:00:00.000Z');
  });

  it('supports pure UTC_PROJECTOR and computeDueDatePresetsFromParts without Intl', () => {
    const parts = UTC_PROJECTOR.toLocalDateTimeParts('2026-11-14T23:45:12.000Z', 'UTC');
    expect(parts).toEqual({
      date: '2026-11-14',
      time: '23:45',
      year: 2026,
      month: 11,
      day: 14,
      hour: 23,
      minute: 45,
      second: 12,
      weekday: 6,
    });
    expect(UTC_PROJECTOR.localDateTimeToUtcIso('2026-11-14', '23:45', 'UTC')).toBe(
      '2026-11-14T23:45:00.000Z',
    );
    expect(computeDueDatePresetsFromParts(parts)).toEqual({
      today: '2026-11-14',
      tomorrow: '2026-11-15',
      nextWeek: '2026-11-16',
    });
  });

  it('converts floating local date/time across DST transitions via IntlTimeZoneProjector', () => {
    // America/New_York springs forward on 2026-03-08 (EST -05:00 -> EDT -04:00)
    const springNextDay = localDateTimeToUtcIso(
      '2026-03-09',
      '09:00',
      'America/New_York',
      intlTimeZoneProjector,
    );
    expect(springNextDay).toBe('2026-03-09T13:00:00.000Z');
    expect(
      getLocalDateTimeParts(springNextDay, 'America/New_York', intlTimeZoneProjector).time,
    ).toBe('09:00');

    // America/New_York falls back on 2026-11-01 (EDT -04:00 -> EST -05:00)
    const fallNextDay = localDateTimeToUtcIso(
      '2026-11-02',
      '09:00',
      'America/New_York',
      intlTimeZoneProjector,
    );
    expect(fallNextDay).toBe('2026-11-02T14:00:00.000Z');
    expect(
      getLocalDateTimeParts(fallNextDay, 'America/New_York', intlTimeZoneProjector).time,
    ).toBe('09:00');
  });

  it('AC-07 / BR-07: computes presets at 14:10 local time (Later today = 17:10)', () => {
    // 2026-11-14 is Saturday; Asia/Jakarta is UTC+7
    const nowUtc = localDateTimeToUtcIso(
      '2026-11-14',
      '14:10',
      'Asia/Jakarta',
      intlTimeZoneProjector,
    );
    const presets = computeReminderPresets(nowUtc, 'Asia/Jakarta', intlTimeZoneProjector);

    expect(presets.laterToday).not.toBeNull();
    expect(
      getLocalDateTimeParts(presets.laterToday!, 'Asia/Jakarta', intlTimeZoneProjector).date,
    ).toBe('2026-11-14');
    expect(
      getLocalDateTimeParts(presets.laterToday!, 'Asia/Jakarta', intlTimeZoneProjector).time,
    ).toBe('17:10');

    expect(
      getLocalDateTimeParts(presets.tomorrow, 'Asia/Jakarta', intlTimeZoneProjector).date,
    ).toBe('2026-11-15');
    expect(
      getLocalDateTimeParts(presets.tomorrow, 'Asia/Jakarta', intlTimeZoneProjector).time,
    ).toBe('09:00');

    // Next Monday from Saturday 2026-11-14 is 2026-11-16
    expect(
      getLocalDateTimeParts(presets.nextWeek, 'Asia/Jakarta', intlTimeZoneProjector).date,
    ).toBe('2026-11-16');
    expect(
      getLocalDateTimeParts(presets.nextWeek, 'Asia/Jakarta', intlTimeZoneProjector).time,
    ).toBe('09:00');
  });

  it('BR-07: rounds Later today up to the next 5 minutes when not on a 5-min boundary', () => {
    const nowUtc = localDateTimeToUtcIso('2026-11-14', '14:11', 'UTC', UTC_PROJECTOR);
    const presets = computeReminderPresets(nowUtc, 'UTC', UTC_PROJECTOR);
    expect(getLocalDateTimeParts(presets.laterToday!, 'UTC', UTC_PROJECTOR).time).toBe(
      '17:15',
    );
  });

  it('AC-07 / BR-07: hides Later today at 22:30 and when rounding crosses midnight', () => {
    const lateUtc = localDateTimeToUtcIso(
      '2026-11-14',
      '22:30',
      'Asia/Jakarta',
      intlTimeZoneProjector,
    );
    expect(
      computeReminderPresets(lateUtc, 'Asia/Jakarta', intlTimeZoneProjector).laterToday,
    ).toBeNull();

    const nearMidnightRound = localDateTimeToUtcIso(
      '2026-11-14',
      '20:56',
      'UTC',
      UTC_PROJECTOR,
    );
    expect(computeReminderPresets(nearMidnightRound, 'UTC', UTC_PROJECTOR).laterToday).toBeNull();
  });

  it('BR-07: on Monday, Next week is 7 days from now at 09:00', () => {
    // 2026-11-16 is Monday
    const mondayUtc = localDateTimeToUtcIso('2026-11-16', '10:00', 'UTC', UTC_PROJECTOR);
    const presets = computeReminderPresets(mondayUtc, 'UTC', UTC_PROJECTOR);
    expect(getLocalDateTimeParts(presets.nextWeek, 'UTC', UTC_PROJECTOR).date).toBe(
      '2026-11-23',
    );
    expect(getLocalDateTimeParts(presets.nextWeek, 'UTC', UTC_PROJECTOR).time).toBe('09:00');
  });

  it('FR-DUE-01 / FR-LOC-04: computes today, tomorrow, and next-Monday due date presets', () => {
    const satUtc = localDateTimeToUtcIso(
      '2026-11-14',
      '23:30',
      'Asia/Jakarta',
      intlTimeZoneProjector,
    );
    expect(computeDueDatePresets(satUtc, 'Asia/Jakarta', intlTimeZoneProjector)).toEqual({
      today: '2026-11-14',
      tomorrow: '2026-11-15',
      nextWeek: '2026-11-16',
    });

    const monUtc = localDateTimeToUtcIso('2026-11-16', '08:00', 'UTC', UTC_PROJECTOR);
    expect(computeDueDatePresets(monUtc, 'UTC', UTC_PROJECTOR)).toEqual({
      today: '2026-11-16',
      tomorrow: '2026-11-17',
      nextWeek: '2026-11-23',
    });
  });

  it('wires Clock convenience timezone methods on FakeClock and SystemClock', () => {
    const fake = new FakeClock('2026-11-14T20:00:00.000Z', 'Asia/Jakarta');
    expect(fake.todayDate()).toBe('2026-11-15');
    expect(fake.toLocalParts('2026-11-14T20:00:00.000Z').time).toBe('03:00');
    expect(fake.localToUtcIso('2026-11-15', '03:00')).toBe('2026-11-14T20:00:00.000Z');

    const sys = new SystemClock();
    expect(isValidLocalDate(sys.todayDate())).toBe(true);
  });
});
