import React, { createContext, useContext, useMemo } from 'react';
import type { Locale } from '../../domain/index.ts';
import { translate } from './formatters.ts';

interface I18nContextValue {
  readonly locale: Locale;
  readonly t: (key: string, params?: Readonly<Record<string, string | number>>) => string;
}

const I18nContext = createContext<I18nContextValue>({
  locale: 'en',
  t: (key, params) => translate('en', key, params),
});

export function I18nProvider({
  locale,
  children,
}: {
  readonly locale: Locale;
  readonly children: React.ReactNode;
}) {
  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      t: (key, params) => translate(locale, key, params),
    }),
    [locale],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}
