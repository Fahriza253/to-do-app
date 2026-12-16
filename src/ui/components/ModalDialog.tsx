import type React from 'react';
import { useEffect, useRef } from 'react';

export type ModalDialogVariant = 'dialog' | 'sheet';

export interface ModalDialogProps {
  readonly open: boolean;
  readonly labelledBy: string;
  readonly describedBy?: string;
  readonly variant?: ModalDialogVariant;
  readonly initialFocusRef?: React.RefObject<HTMLElement | null>;
  readonly onClose: () => void;
  readonly children: React.ReactNode;
}

function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const selectors = [
    'button:not([disabled])',
    '[href]',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])',
  ].join(', ');
  return Array.from(container.querySelectorAll<HTMLElement>(selectors)).filter(
    (el) => !el.hasAttribute('aria-hidden'),
  );
}

/**
 * Shared accessible modal <dialog> shell (DESIGN_SYSTEM.md C-10, C-14).
 * Owns top-layer showModal/close lifecycle, focus trap, Escape/backdrop dismiss,
 * previous-focus restoration, and centered-dialog or responsive-sheet framing.
 */
export function ModalDialog({
  open,
  labelledBy,
  describedBy,
  variant = 'dialog',
  initialFocusRef,
  onClose,
  children,
}: ModalDialogProps) {
  if (!open) return null;
  return (
    <ModalDialogFrame
      labelledBy={labelledBy}
      describedBy={describedBy}
      variant={variant}
      initialFocusRef={initialFocusRef}
      onClose={onClose}
    >
      {children}
    </ModalDialogFrame>
  );
}

function ModalDialogFrame({
  labelledBy,
  describedBy,
  variant,
  initialFocusRef,
  onClose,
  children,
}: Omit<ModalDialogProps, 'open'> & { readonly variant: ModalDialogVariant }) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const initialFocusRefRef = useRef(initialFocusRef);
  initialFocusRefRef.current = initialFocusRef;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }

    const focusTimer = requestAnimationFrame(() => {
      const explicitTarget = initialFocusRefRef.current?.current;
      if (explicitTarget && !explicitTarget.hasAttribute('disabled')) {
        explicitTarget.focus();
        return;
      }
      const firstFocusable = getFocusableElements(dialog)[0];
      firstFocusable?.focus();
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key === 'Tab') {
        const focusables = getFocusableElements(dialog);
        if (focusables.length === 0) return;
        const first = focusables[0]!;
        const last = focusables[focusables.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    const handleBackdropMouseDown = (e: MouseEvent) => {
      if (e.target === dialog) {
        onCloseRef.current();
      }
    };

    dialog.addEventListener('mousedown', handleBackdropMouseDown);
    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      cancelAnimationFrame(focusTimer);
      dialog.removeEventListener('mousedown', handleBackdropMouseDown);
      window.removeEventListener('keydown', handleKeyDown, true);
      if (typeof dialog.close === 'function') {
        if (dialog.open) dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
      if (previousFocusRef.current?.isConnected) {
        previousFocusRef.current.focus();
      }
    };
  }, []);

  const dialogClassName =
    variant === 'sheet'
      ? 'motion-scrim fixed inset-0 z-50 m-0 w-full h-full max-w-none max-h-none border-0 p-0 flex items-end md:items-center justify-center bg-transparent md:p-[var(--space-4)] backdrop:bg-[var(--color-bg-scrim)]'
      : 'motion-scrim fixed inset-0 z-50 m-0 w-full h-full max-w-none max-h-none border-0 flex items-center justify-center p-[var(--space-4)] bg-transparent backdrop:bg-[var(--color-bg-scrim)]';

  const panelClassName =
    variant === 'sheet'
      ? 'motion-dialog w-full md:max-w-[var(--size-dialog-max)] max-h-[80vh] flex flex-col bg-[var(--color-bg-elevated)] border border-[var(--color-border-hairline)] rounded-t-[var(--radius-xl)] md:rounded-[var(--radius-lg)] overflow-hidden shadow-[var(--shadow-dialog)]'
      : 'motion-dialog w-[min(var(--size-dialog-max),calc(100%-var(--space-8)))] rounded-[var(--radius-lg)] bg-[var(--color-bg-elevated)] border border-[var(--color-border-hairline)] p-[var(--space-6)] shadow-[var(--shadow-dialog)]';

  return (
    <dialog
      ref={dialogRef}
      aria-modal="true"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onCancel={(e) => {
        e.preventDefault();
        onCloseRef.current();
      }}
      className={dialogClassName}
    >
      <div className={panelClassName}>
        {variant === 'sheet' && (
          <div className="md:hidden flex justify-center pt-[var(--space-2)]" aria-hidden="true">
            <span className="w-[calc(var(--space-8)+var(--space-1))] h-[var(--space-1)] rounded-[var(--radius-full)] bg-[var(--color-border-control)]" />
          </div>
        )}
        {children}
      </div>
    </dialog>
  );
}
