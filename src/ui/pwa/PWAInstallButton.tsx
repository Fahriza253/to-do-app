import { DownloadSimple } from '@phosphor-icons/react';
import { useState } from 'react';
import { ConfirmDialog } from '../components/ConfirmDialog.tsx';
import { useI18n } from '../i18n/i18n.tsx';
import { usePWAInstall } from './use-pwa-install.ts';

/**
 * In-app PWA install trigger styled exclusively with Design System tokens.
 * Ref: DESIGN_SYSTEM.md C-08, C-14; pwa-integration skill Section 5.
 */
export function PWAInstallButton() {
  const { t } = useI18n();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled || (!isInstallable && !isIOS)) {
    return null;
  }

  return (
    <section
      className="pt-[var(--space-5)] border-t border-[var(--color-border-soft)]"
      aria-labelledby="settings-install-heading"
    >
      <h2
        id="settings-install-heading"
        className="text-[var(--color-text-primary)]"
        style={{ font: 'var(--text-title-md)' }}
      >
        {t('settings.installSection')}
      </h2>
      <p
        className="mt-[var(--space-1)] text-[var(--color-text-secondary)]"
        style={{ font: 'var(--text-body)' }}
      >
        {t('settings.installDescription')}
      </p>

      <div className="mt-[var(--space-3)]">
        {isInstallable ? (
          <button
            type="button"
            onClick={() => void install()}
            className="touch-target motion-press inline-flex items-center gap-[var(--space-2)] h-[var(--size-control)] px-[var(--space-4)] rounded-[var(--radius-md)] border border-[var(--color-border-control)] bg-transparent text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] whitespace-nowrap shrink-0 cursor-pointer"
            style={{ font: 'var(--text-button)' }}
          >
            <DownloadSimple size={20} weight="regular" aria-hidden="true" />
            <span>{t('settings.installButton')}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setShowIOSGuide(true)}
            className="touch-target motion-press inline-flex items-center gap-[var(--space-2)] h-[var(--size-control)] px-[var(--space-4)] rounded-[var(--radius-md)] border border-[var(--color-border-control)] bg-transparent text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] whitespace-nowrap shrink-0 cursor-pointer"
            style={{ font: 'var(--text-button)' }}
          >
            <DownloadSimple size={20} weight="regular" aria-hidden="true" />
            <span>{t('settings.installIOSButton')}</span>
          </button>
        )}
      </div>

      <ConfirmDialog
        open={showIOSGuide}
        title={t('settings.installIOSTitle')}
        singleActionLabel={t('app.close')}
        onCancel={() => setShowIOSGuide(false)}
      >
        <div
          className="space-y-[var(--space-2)] text-[var(--color-text-secondary)]"
          style={{ font: 'var(--text-body)' }}
        >
          <p>{t('settings.installIOSStep1')}</p>
          <p>{t('settings.installIOSStep2')}</p>
        </div>
      </ConfirmDialog>
    </section>
  );
}
