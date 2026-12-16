import { Desktop, Moon, Sun } from '@phosphor-icons/react';
import type React from 'react';
import type { AppError, PickTextFileResult } from '../../application/index.ts';
import type { Locale, Settings, ThemeMode } from '../../domain/index.ts';
import { useI18n } from '../i18n/i18n.tsx';
import { PWAInstallButton } from '../pwa/PWAInstallButton.tsx';
import { SettingsDataSection } from './SettingsDataSection.tsx';

function handleRadioGroupKeyDown<T extends string>(
  e: React.KeyboardEvent,
  options: readonly { readonly value: T }[],
  current: T,
  onSelect: (val: T) => void,
) {
  const idx = options.findIndex((o) => o.value === current);
  if (idx === -1) return;

  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
    e.preventDefault();
    const next = options[(idx + 1) % options.length];
    if (next) onSelect(next.value);
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
    e.preventDefault();
    const prev = options[(idx - 1 + options.length) % options.length];
    if (prev) onSelect(prev.value);
  }
}

/**
 * Settings screen (C-16, FR-LOC-03, FR-LOC-05, FR-DAT-01 to FR-DAT-06).
 * Language, Appearance, Data Export/Import, and PWA Install controls.
 */
export function SettingsView({
  settings,
  onChangeLocale,
  onChangeTheme,
  onExportData,
  onPickImportFile,
  onImportData,
}: {
  readonly settings: Settings;
  readonly onChangeLocale: (locale: Locale) => void;
  readonly onChangeTheme: (theme: ThemeMode) => void;
  readonly onExportData: () => Promise<void>;
  readonly onPickImportFile: () => Promise<PickTextFileResult>;
  readonly onImportData: (
    rawJson: string,
    mode: 'merge' | 'replace',
  ) => Promise<AppError | null>;
}) {
  const { t } = useI18n();

  const languageOptions: readonly { readonly value: Locale; readonly label: string }[] = [
    { value: 'en', label: t('settings.languageEnglish') },
    { value: 'id', label: t('settings.languageIndonesian') },
  ];

  const themeOptions: readonly {
    readonly value: ThemeMode;
    readonly label: string;
    readonly icon: React.ReactNode;
  }[] = [
    {
      value: 'light',
      label: t('settings.themeLight'),
      icon: <Sun size={18} weight="regular" aria-hidden="true" />,
    },
    {
      value: 'dark',
      label: t('settings.themeDark'),
      icon: <Moon size={18} weight="regular" aria-hidden="true" />,
    },
    {
      value: 'system',
      label: t('settings.themeSystem'),
      icon: <Desktop size={18} weight="regular" aria-hidden="true" />,
    },
  ];

  return (
    <div className="max-w-[var(--size-settings-max)] space-y-[var(--space-6)]">
      {/* Language Section */}
      <section aria-labelledby="settings-language-heading">
        <h2
          id="settings-language-heading"
          className="text-[var(--color-text-primary)]"
          style={{ font: 'var(--text-title-md)' }}
        >
          {t('settings.languageSection')}
        </h2>
        <p
          className="mt-[var(--space-1)] text-[var(--color-text-secondary)]"
          style={{ font: 'var(--text-body)' }}
        >
          {t('settings.languageDescription')}
        </p>

        <div
          role="radiogroup"
          aria-labelledby="settings-language-heading"
          onKeyDown={(e) =>
            handleRadioGroupKeyDown(e, languageOptions, settings.locale, onChangeLocale)
          }
          className="mt-[var(--space-3)] inline-flex flex-wrap items-center gap-[var(--space-1)] p-[var(--space-0-5)] rounded-[var(--radius-md)] bg-[var(--color-bg-hover)] min-h-[var(--size-control)]"
        >
          {languageOptions.map((option) => {
            const selected = settings.locale === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => onChangeLocale(option.value)}
                className={`touch-target motion-press inline-flex items-center justify-center px-[var(--space-4)] h-[calc(var(--size-control)-var(--space-1))] rounded-[var(--radius-sm)] whitespace-nowrap shrink-0 cursor-pointer ${
                  selected
                    ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] border border-[var(--color-border-hairline)]'
                    : 'bg-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] border border-transparent'
                }`}
                style={{ font: 'var(--text-button)' }}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Appearance Section */}
      <section
        aria-labelledby="settings-appearance-heading"
        className="pt-[var(--space-5)] border-t border-[var(--color-border-soft)]"
      >
        <h2
          id="settings-appearance-heading"
          className="text-[var(--color-text-primary)]"
          style={{ font: 'var(--text-title-md)' }}
        >
          {t('settings.appearanceSection')}
        </h2>
        <p
          className="mt-[var(--space-1)] text-[var(--color-text-secondary)]"
          style={{ font: 'var(--text-body)' }}
        >
          {t('settings.appearanceDescription')}
        </p>

        <div
          role="radiogroup"
          aria-labelledby="settings-appearance-heading"
          onKeyDown={(e) =>
            handleRadioGroupKeyDown(e, themeOptions, settings.theme, onChangeTheme)
          }
          className="mt-[var(--space-3)] inline-flex flex-wrap items-center gap-[var(--space-1)] p-[var(--space-0-5)] rounded-[var(--radius-md)] bg-[var(--color-bg-hover)] min-h-[var(--size-control)]"
        >
          {themeOptions.map((option) => {
            const selected = settings.theme === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => onChangeTheme(option.value)}
                className={`touch-target motion-press inline-flex items-center justify-center gap-[var(--space-2)] px-[var(--space-4)] h-[calc(var(--size-control)-var(--space-1))] rounded-[var(--radius-sm)] whitespace-nowrap shrink-0 cursor-pointer ${
                  selected
                    ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] border border-[var(--color-border-hairline)]'
                    : 'bg-transparent text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] border border-transparent'
                }`}
                style={{ font: 'var(--text-button)' }}
              >
                {option.icon}
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      <SettingsDataSection
        onExportData={onExportData}
        onPickImportFile={onPickImportFile}
        onImportData={onImportData}
      />

      {/* PWA Install Section (automatically hidden if already installed) */}
      <PWAInstallButton />
    </div>
  );
}
