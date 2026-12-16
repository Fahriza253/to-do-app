import type { Locale } from '../../domain/index.ts';
import en from './en.json';
import id from './id.json';

/**
 * Runtime i18n dictionary registry and Intl-based formatting helpers.
 * Ref: PRODUCT.md FR-LOC-01 to FR-LOC-06, DESIGN_SYSTEM.md Section 10.6.
 */

export type Dictionary = typeof en;

const DICTIONARIES: Record<Locale, Dictionary> = {
  en,
  id,
};

function resolveKey(dict: Dictionary, path: string): string {
  const segments = path.split('.');
  let current: unknown = dict;
  for (const seg of segments) {
    if (typeof current === 'object' && current !== null && seg in current) {
      current = (current as Record<string, unknown>)[seg];
    } else {
      return path;
    }
  }
  return typeof current === 'string' ? current : path;
}

export function translate(
  locale: Locale,
  key: string,
  params?: Readonly<Record<string, string | number>>,
): string {
  const dict = DICTIONARIES[locale] ?? DICTIONARIES.en;
  let template = resolveKey(dict, key);
  if (template === key && locale !== 'en') {
    template = resolveKey(DICTIONARIES.en, key);
  }
  if (!params) return template;

  return template.replace(/\{(\w+)\}/g, (_match, name: string) => {
    const val = params[name];
    return val !== undefined ? String(val) : `{${name}}`;
  });
}

export function formatShortDate(
  localDateStr: string,
  locale: Locale,
  todayDateStr: string,
): string {
  const [y, m, d] = localDateStr.split('-').map(Number);
  if (!y || !m || !d) return localDateStr;

  const targetUtc = Date.UTC(y, m - 1, d);
  const [ty, tm, td] = todayDateStr.split('-').map(Number);
  if (ty && tm && td) {
    const todayUtc = Date.UTC(ty, tm - 1, td);
    const diffDays = Math.round((targetUtc - todayUtc) / 86_400_000);
    if (diffDays === 0) return translate(locale, 'dates.today');
    if (diffDays === 1) return translate(locale, 'dates.tomorrow');
    if (diffDays === -1) return translate(locale, 'dates.yesterday');
  }

  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(targetUtc));
}

export function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale).format(value);
}

export function formatMonthDay(utcIso: string, locale: Locale): string {
  const ms = Date.parse(utcIso);
  if (!Number.isFinite(ms)) return utcIso;
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
  }).format(new Date(ms));
}

export function formatPluralCount(
  locale: Locale,
  count: number,
  oneKey: string,
  otherKey: string,
): string {
  const rule = new Intl.PluralRules(locale).select(count);
  const key = rule === 'one' ? oneKey : otherKey;
  return translate(locale, key, { count: formatNumber(count, locale) });
}

export function formatTimeOfDay(
  utcIso: string,
  locale: Locale,
  timeZone: string,
): string {
  const ms = Date.parse(utcIso);
  if (!Number.isFinite(ms)) return utcIso;
  return new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
  }).format(new Date(ms));
}

export function formatLocalTimeString(hhmm: string, locale: Locale): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  return new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(2026, 0, 1, h, m)));
}

export function formatShortWeekdayAndTime(
  utcIso: string,
  locale: Locale,
  timeZone: string,
): string {
  const ms = Date.parse(utcIso);
  if (!Number.isFinite(ms)) return utcIso;
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
  }).format(new Date(ms));
}

export function formatReminderDateTime(
  utcIso: string,
  localDateStr: string,
  locale: Locale,
  todayDateStr: string,
  timeZone: string,
): string {
  const ms = Date.parse(utcIso);
  if (!Number.isFinite(ms)) return utcIso;
  const dayLabel = formatShortDate(localDateStr, locale, todayDateStr);
  const timeLabel = formatTimeOfDay(utcIso, locale, timeZone);
  return translate(locale, 'dates.dayWithTime', {
    day: dayLabel,
    time: timeLabel,
  });
}

export function formatDueChipLabel(
  dueDate: string,
  dueTime: string | null,
  locale: Locale,
  todayDateStr: string,
): string {
  const dayLabel = formatShortDate(dueDate, locale, todayDateStr);
  if (dueTime === null) return dayLabel;
  return translate(locale, 'dates.dayWithTime', {
    day: dayLabel,
    time: formatLocalTimeString(dueTime, locale),
  });
}

export function getLocaleFirstDayOfWeek(locale: Locale): 0 | 1 {
  try {
    const intlLocale = new Intl.Locale(locale) as Intl.Locale & {
      getWeekInfo?: () => { readonly firstDay?: number };
      weekInfo?: { readonly firstDay?: number };
    };
    const info = intlLocale.getWeekInfo?.() ?? intlLocale.weekInfo;
    if (info?.firstDay !== undefined) {
      return info.firstDay === 7 ? 0 : 1;
    }
  } catch {
    // Fallback below
  }
  return locale === 'id' ? 1 : 0;
}

export function formatCalendarMonthYear(
  year: number,
  month1To12: number,
  locale: Locale,
): string {
  return new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month1To12 - 1, 1)));
}

export function formatCalendarDayLabel(
  year: number,
  month1To12: number,
  day: number,
  locale: Locale,
): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month1To12 - 1, day)));
}

export function getShortWeekdayLabels(
  locale: Locale,
  firstDayOfWeek: 0 | 1,
): readonly string[] {
  const fmt = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    timeZone: 'UTC',
  });
  // 2026-02-01 is Sunday (0)
  const labels: string[] = [];
  for (let offset = 0; offset < 7; offset += 1) {
    const dayOfWeek = (firstDayOfWeek + offset) % 7;
    labels.push(fmt.format(new Date(Date.UTC(2026, 1, 1 + dayOfWeek))));
  }
  return labels;
}
