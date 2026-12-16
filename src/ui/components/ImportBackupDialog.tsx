import type React from 'react';
import { useState } from 'react';
import { useI18n } from '../i18n/i18n.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';

/**
 * Data import mode selector dialog (FR-DAT-03, DESIGN_SYSTEM.md C-14, C-16).
 * Defaults to Merge. Choosing Replace everything transitions to an explicit
 * destructive confirmation prompting the user to export first.
 */
export function ImportBackupDialog({
  open,
  onConfirm,
  onCancel,
}: {
  readonly open: boolean;
  readonly onConfirm: (mode: 'merge' | 'replace') => void;
  readonly onCancel: () => void;
}) {
  if (!open) return null;
  return <ImportBackupDialogContent onConfirm={onConfirm} onCancel={onCancel} />;
}

function ImportBackupDialogContent({
  onConfirm,
  onCancel,
}: {
  readonly onConfirm: (mode: 'merge' | 'replace') => void;
  readonly onCancel: () => void;
}) {
  const { t } = useI18n();
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');
  const [confirmingReplace, setConfirmingReplace] = useState(false);

  if (confirmingReplace) {
    return (
      <ConfirmDialog
        open
        title={t('settings.importReplaceConfirmTitle')}
        body={t('settings.importReplaceConfirmBody')}
        confirmLabel={t('settings.importReplaceConfirmAction')}
        cancelLabel={t('app.cancel')}
        confirmTone="danger"
        initialFocus="cancel"
        onConfirm={() => onConfirm('replace')}
        onCancel={() => setConfirmingReplace(false)}
      />
    );
  }

  const handleModeKeyDown = (e: React.KeyboardEvent) => {
    if (
      e.key === 'ArrowDown' ||
      e.key === 'ArrowRight' ||
      e.key === 'ArrowUp' ||
      e.key === 'ArrowLeft'
    ) {
      e.preventDefault();
      setMode((prev) => (prev === 'merge' ? 'replace' : 'merge'));
    }
  };

  return (
    <ConfirmDialog
      open
      title={t('settings.importDialogTitle')}
      body={t('settings.importModeLabel')}
      confirmLabel={t('settings.importSubmit')}
      cancelLabel={t('app.cancel')}
      confirmTone="primary"
      initialFocus="confirm"
      onConfirm={() => {
        if (mode === 'replace') {
          setConfirmingReplace(true);
        } else {
          onConfirm('merge');
        }
      }}
      onCancel={onCancel}
    >
      <div
        role="radiogroup"
        aria-label={t('settings.importDialogTitle')}
        onKeyDown={handleModeKeyDown}
        className="space-y-[var(--space-2)]"
      >
        {(['merge', 'replace'] as const).map((option) => {
          const selected = mode === option;
          const label =
            option === 'merge'
              ? t('settings.importMergeLabel')
              : t('settings.importReplaceLabel');
          const description =
            option === 'merge'
              ? t('settings.importMergeDescription')
              : t('settings.importReplaceDescription');
          return (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => setMode(option)}
              className={`touch-target w-full text-left p-[var(--space-3)] rounded-[var(--radius-md)] border transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] cursor-pointer ${
                selected
                  ? 'bg-[var(--color-primary-subtle)] border-[var(--color-primary)]'
                  : 'bg-[var(--color-bg-surface)] border-[var(--color-border-hairline)] hover:bg-[var(--color-bg-hover)]'
              }`}
            >
              <div className="flex items-center gap-[var(--space-2)]">
                <span
                  aria-hidden="true"
                  className={`inline-flex items-center justify-center w-[var(--space-4)] h-[var(--space-4)] rounded-full border shrink-0 ${
                    selected
                      ? 'border-[var(--color-primary)] bg-[var(--color-primary)]'
                      : 'border-[var(--color-border-control)] bg-transparent'
                  }`}
                >
                  {selected && (
                    <span className="w-[var(--space-1)] h-[var(--space-1)] rounded-full bg-[var(--color-text-on-primary)]" />
                  )}
                </span>
                <span
                  className="text-[var(--color-text-primary)]"
                  style={{ font: 'var(--text-body-medium)' }}
                >
                  {label}
                </span>
              </div>
              <p
                className="mt-[var(--space-1)] pl-[var(--space-6)] text-[var(--color-text-secondary)]"
                style={{ font: 'var(--text-caption)' }}
              >
                {description}
              </p>
            </button>
          );
        })}
      </div>
    </ConfirmDialog>
  );
}
