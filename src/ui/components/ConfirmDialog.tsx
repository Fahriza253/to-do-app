import { WarningCircle } from '@phosphor-icons/react';
import type React from 'react';
import { useId, useRef } from 'react';
import { useI18n } from '../i18n/i18n.tsx';
import { ModalDialog } from './ModalDialog.tsx';

export interface ImportProblemItem {
  readonly id: string;
  readonly text: string;
}

/**
 * Accessible confirmation & error dialog (DESIGN_SYSTEM.md C-14).
 * Puts initial focus on Cancel for destructive prompts, delegates dialog lifecycle
 * and focus management to ModalDialog.
 */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  cancelLabel,
  confirmTone = 'primary',
  initialFocus = 'cancel',
  singleActionLabel,
  problems,
  footerText,
  onConfirm,
  onCancel,
  children,
}: {
  readonly open: boolean;
  readonly title: string;
  readonly body?: string;
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
  readonly confirmTone?: 'primary' | 'danger';
  readonly initialFocus?: 'cancel' | 'confirm';
  readonly singleActionLabel?: string;
  readonly problems?: readonly ImportProblemItem[];
  readonly footerText?: string;
  readonly onConfirm?: () => void;
  readonly onCancel: () => void;
  readonly children?: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <ConfirmDialogContent
      title={title}
      body={body}
      confirmLabel={confirmLabel}
      cancelLabel={cancelLabel}
      confirmTone={confirmTone}
      initialFocus={initialFocus}
      singleActionLabel={singleActionLabel}
      problems={problems}
      footerText={footerText}
      onConfirm={onConfirm}
      onCancel={onCancel}
    >
      {children}
    </ConfirmDialogContent>
  );
}

function ConfirmDialogContent({
  title,
  body,
  confirmLabel,
  cancelLabel,
  confirmTone,
  initialFocus,
  singleActionLabel,
  problems,
  footerText,
  onConfirm,
  onCancel,
  children,
}: {
  readonly title: string;
  readonly body?: string;
  readonly confirmLabel?: string;
  readonly cancelLabel?: string;
  readonly confirmTone: 'primary' | 'danger';
  readonly initialFocus: 'cancel' | 'confirm';
  readonly singleActionLabel?: string;
  readonly problems?: readonly ImportProblemItem[];
  readonly footerText?: string;
  readonly onConfirm?: () => void;
  readonly onCancel: () => void;
  readonly children?: React.ReactNode;
}) {
  const { t } = useI18n();
  const titleId = useId();
  const descId = useId();
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);
  const singleBtnRef = useRef<HTMLButtonElement | null>(null);

  const initialFocusRef = singleActionLabel
    ? singleBtnRef
    : initialFocus === 'confirm' && confirmTone !== 'danger'
      ? confirmBtnRef
      : cancelBtnRef;

  const confirmClasses =
    confirmTone === 'danger'
      ? 'bg-[var(--color-danger-fill)] hover:bg-[var(--color-danger-fill-hover)] text-[var(--color-text-on-primary)]'
      : 'bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] active:bg-[var(--color-primary-pressed)] text-[var(--color-text-on-primary)]';

  return (
    <ModalDialog
      open
      variant="dialog"
      labelledBy={titleId}
      describedBy={body ? descId : undefined}
      initialFocusRef={initialFocusRef}
      onClose={onCancel}
    >
      <h2
        id={titleId}
        className="text-[var(--color-text-primary)]"
        style={{ font: 'var(--text-title-md)' }}
      >
        {title}
      </h2>

      {body && (
        <p
          id={descId}
          className="mt-[var(--space-4)] text-[var(--color-text-secondary)]"
          style={{ font: 'var(--text-body)' }}
        >
          {body}
        </p>
      )}

      {children && <div className="mt-[var(--space-4)]">{children}</div>}

      {problems && problems.length > 0 && (
        <ul
          aria-label={title}
          className="mt-[var(--space-4)] max-h-[calc(var(--space-16)*3+var(--space-12))] overflow-y-auto space-y-[var(--space-2)] p-[var(--space-3)] rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] border border-[var(--color-border-hairline)]"
        >
          {problems.map((problem) => (
            <li
              key={problem.id}
              className="flex items-start gap-[var(--space-2)] text-[var(--color-text-primary)] break-words"
              style={{ font: 'var(--text-mono)' }}
            >
              <WarningCircle
                size={16}
                weight="regular"
                aria-hidden="true"
                className="text-[var(--color-danger-text)] shrink-0 mt-[var(--space-0-5)]"
              />
              <span>{problem.text}</span>
            </li>
          ))}
        </ul>
      )}

      {footerText && (
        <p
          className="mt-[var(--space-3)] text-[var(--color-text-secondary)]"
          style={{ font: 'var(--text-body)' }}
        >
          {footerText}
        </p>
      )}

      <div className="mt-[var(--space-6)] flex flex-col-reverse md:flex-row md:justify-end gap-[var(--space-2)]">
        {singleActionLabel ? (
          <button
            ref={singleBtnRef}
            type="button"
            onClick={onCancel}
            className="motion-press touch-target w-full md:w-auto inline-flex items-center justify-center h-[var(--size-control)] px-[var(--space-4)] rounded-[var(--radius-md)] border border-[var(--color-border-control)] bg-transparent text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] whitespace-nowrap cursor-pointer"
            style={{ font: 'var(--text-button)' }}
          >
            {singleActionLabel}
          </button>
        ) : (
          <>
            <button
              ref={cancelBtnRef}
              type="button"
              onClick={onCancel}
              className="motion-press touch-target w-full md:w-auto inline-flex items-center justify-center h-[var(--size-control)] px-[var(--space-4)] rounded-[var(--radius-md)] border border-[var(--color-border-control)] bg-transparent text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] whitespace-nowrap cursor-pointer"
              style={{ font: 'var(--text-button)' }}
            >
              {cancelLabel ?? t('app.cancel')}
            </button>
            {confirmLabel && onConfirm && (
              <button
                ref={confirmBtnRef}
                type="button"
                onClick={onConfirm}
                className={`motion-press touch-target w-full md:w-auto inline-flex items-center justify-center h-[var(--size-control)] px-[var(--space-4)] rounded-[var(--radius-md)] whitespace-nowrap cursor-pointer ${confirmClasses}`}
                style={{ font: 'var(--text-button)' }}
              >
                {confirmLabel}
              </button>
            )}
          </>
        )}
      </div>
    </ModalDialog>
  );
}
