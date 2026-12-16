import { ArrowCounterClockwise, X } from '@phosphor-icons/react';
import { Tooltip } from '../components/Tooltip.tsx';
import { useI18n } from '../i18n/i18n.tsx';

/**
 * Persistent Update Ready snackbar (C-12, NFR-OFF-03).
 */
export function UpdateSnackbar({
  visible,
  onReload,
  onDismiss,
}: {
  readonly visible: boolean;
  readonly onReload: () => void;
  readonly onDismiss: () => void;
}) {
  const { t } = useI18n();

  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="motion-snackbar fixed bottom-[calc(var(--space-6)+env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 z-50 flex items-center justify-between gap-[var(--space-4)] min-w-[var(--size-empty-max)] max-w-[calc(var(--size-dialog-max)+var(--space-12)+var(--space-3))] min-h-[var(--size-row)] px-[var(--space-4)] py-[var(--space-3)] rounded-[var(--radius-md)] bg-[var(--color-snackbar-bg)] text-[var(--color-snackbar-text)] border border-[var(--color-border-hairline)]"
      style={{ boxShadow: 'var(--shadow-popover)' }}
    >
      <span style={{ font: 'var(--text-body)' }}>{t('pwa.updateReady')}</span>
      <div className="flex items-center gap-[var(--space-2)] shrink-0">
        <button
          type="button"
          onClick={onReload}
          className="motion-press touch-target inline-flex items-center gap-[var(--space-1)] px-[var(--space-2)] h-[var(--size-control)] rounded-[var(--radius-sm)] text-[var(--color-snackbar-action)] hover:bg-[var(--color-bg-hover)]/10 whitespace-nowrap shrink-0 cursor-pointer"
          style={{ font: 'var(--text-button)' }}
        >
          <ArrowCounterClockwise size={18} weight="regular" aria-hidden="true" />
          <span>{t('pwa.reload')}</span>
        </button>
        <Tooltip label={t('pwa.dismiss')}>
          <button
            type="button"
            onClick={onDismiss}
            aria-label={t('pwa.dismiss')}
            className="motion-press touch-target inline-flex items-center justify-center w-[var(--size-control)] h-[var(--size-control)] rounded-[var(--radius-sm)] text-[var(--color-snackbar-text)] opacity-80 hover:opacity-100 cursor-pointer"
          >
            <X size={18} weight="regular" aria-hidden="true" />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}
