import { ArrowUUpLeft, X } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../i18n/i18n.tsx';
import { Tooltip } from './Tooltip.tsx';

/**
 * Timed Undo Snackbar (C-12, FR-GRP-03, FR-LST-05, FR-TSK-07, FR-STP-04).
 * Auto-dismisses after 8 seconds; timer pauses on hover and keyboard focus.
 */
export interface UndoSnackbarState {
  readonly id: string;
  readonly message: string;
  readonly onUndo?: () => Promise<void> | void;
}

const AUTO_DISMISS_MS = 8000;

export function Snackbar({
  snackbar,
  hasMobileComposer,
  onDismiss,
}: {
  readonly snackbar: UndoSnackbarState | null;
  readonly hasMobileComposer: boolean;
  readonly onDismiss: () => void;
}) {
  if (!snackbar) return null;
  return (
    <SnackbarContent
      key={snackbar.id}
      snackbar={snackbar}
      hasMobileComposer={hasMobileComposer}
      onDismiss={onDismiss}
    />
  );
}

function SnackbarContent({
  snackbar,
  hasMobileComposer,
  onDismiss,
}: {
  readonly snackbar: UndoSnackbarState;
  readonly hasMobileComposer: boolean;
  readonly onDismiss: () => void;
}) {
  const { t } = useI18n();
  const [paused, setPaused] = useState(false);
  const remainingRef = useRef<number>(AUTO_DISMISS_MS);
  const startedAtRef = useRef<number>(0);

  useEffect(() => {
    if (paused) return;
    startedAtRef.current = Date.now();
    const timer = window.setTimeout(() => {
      onDismiss();
    }, remainingRef.current);

    return () => {
      window.clearTimeout(timer);
      const elapsed = Date.now() - startedAtRef.current;
      remainingRef.current = Math.max(0, remainingRef.current - elapsed);
    };
  }, [paused, onDismiss]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onDismiss();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onDismiss]);

  const bottomPositionClass = hasMobileComposer
    ? 'bottom-[calc(var(--size-row)+var(--space-4)+var(--space-2)+env(safe-area-inset-bottom))] md:bottom-[calc(var(--space-6)+env(safe-area-inset-bottom))]'
    : 'bottom-[calc(var(--space-6)+env(safe-area-inset-bottom))]';

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`motion-snackbar fixed left-1/2 -translate-x-1/2 z-50 flex items-center justify-between gap-[var(--space-4)] min-w-[var(--size-empty-max)] max-w-[calc(var(--size-dialog-max)+var(--space-12)+var(--space-3))] min-h-[var(--size-row)] px-[var(--space-4)] py-[var(--space-3)] rounded-[var(--radius-md)] bg-[var(--color-snackbar-bg)] text-[var(--color-snackbar-text)] border border-[var(--color-border-hairline)] ${bottomPositionClass}`}
      style={{ boxShadow: 'var(--shadow-popover)' }}
    >
      <span style={{ font: 'var(--text-body)' }}>{snackbar.message}</span>
      <div className="flex items-center gap-[var(--space-2)] shrink-0">
        {snackbar.onUndo && (
          <button
            type="button"
            onClick={() => {
              const fn = snackbar.onUndo;
              onDismiss();
              if (fn) void fn();
            }}
            className="motion-press touch-target inline-flex items-center gap-[var(--space-1)] px-[var(--space-2)] h-[var(--size-control)] rounded-[var(--radius-sm)] text-[var(--color-snackbar-action)] hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
            style={{ font: 'var(--text-button)' }}
          >
            <ArrowUUpLeft size={18} weight="regular" aria-hidden="true" />
            <span>{t('snackbar.undo')}</span>
          </button>
        )}
        <Tooltip label={t('snackbar.dismiss')}>
          <button
            type="button"
            onClick={onDismiss}
            aria-label={t('snackbar.dismiss')}
            className="motion-press touch-target inline-flex items-center justify-center w-[var(--size-control)] h-[var(--size-control)] rounded-[var(--radius-sm)] text-[var(--color-snackbar-text)] opacity-80 hover:opacity-100 cursor-pointer"
          >
            <X size={18} weight="regular" aria-hidden="true" />
          </button>
        </Tooltip>
      </div>
    </div>
  );
}
