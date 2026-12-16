import { useEffect } from 'react';
import type { Locale, ThemeMode } from '../../domain/index.ts';

/**
 * Applies active theme mode (light, dark, system) and locale to document root.
 * Ref: DESIGN_SYSTEM.md Section 11, 13.1, 14; PRODUCT.md FR-LOC-03, FR-LOC-05.
 */
export function useThemeAndLocaleEffect(theme: ThemeMode, locale: Locale): void {
  useEffect(() => {
    const root = document.documentElement;
    root.lang = locale;

    if (theme === 'system') {
      root.removeAttribute('data-theme');
    } else {
      root.setAttribute('data-theme', theme);
    }
  }, [theme, locale]);
}
