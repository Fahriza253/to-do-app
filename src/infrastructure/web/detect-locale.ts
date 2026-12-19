import type { Locale } from '../../domain/index.ts';

/**
 * Detects initial UI locale from browser navigator language.
 * Shared across web persistence adapters.
 */
export function detectDeviceLocale(): Locale {
  if (typeof navigator !== 'undefined' && typeof navigator.language === 'string') {
    if (navigator.language.toLowerCase().startsWith('id')) {
      return 'id';
    }
  }
  return 'en';
}
