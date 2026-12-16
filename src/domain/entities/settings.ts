/**
 * Settings record (singleton).
 * Ref: PRODUCT.md Section 5.2, FR-LOC-01 to FR-LOC-05.
 */
export type Locale = 'en' | 'id';
export type ThemeMode = 'light' | 'dark' | 'system';

export const CURRENT_SCHEMA_VERSION = 1;

export interface Settings {
  readonly locale: Locale;
  readonly theme: ThemeMode;
  readonly schemaVersion: number;
}

export function createDefaultSettings(locale: Locale = 'en'): Settings {
  return {
    locale,
    theme: 'system',
    schemaVersion: CURRENT_SCHEMA_VERSION,
  };
}
