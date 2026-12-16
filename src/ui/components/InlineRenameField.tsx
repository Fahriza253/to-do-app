import { WarningCircle } from '@phosphor-icons/react';
import { useEffect, useRef } from 'react';

/**
 * Reusable accessible inline rename input (GLOSSARY.md: Inline Rename).
 * Auto-focuses and selects text on activation, commits on Enter/non-empty blur,
 * cancels on Escape or empty blur, and displays inline validation errors.
 */
export function InlineRenameField({
  draft,
  ariaLabel,
  errorMessage,
  autoFocusKey,
  onChangeDraft,
  onCommit,
  onCancel,
  className = '',
  font = 'var(--text-body-medium)',
}: {
  readonly draft: string;
  readonly ariaLabel: string;
  readonly errorMessage: string | null;
  readonly autoFocusKey?: string;
  readonly onChangeDraft: (next: string) => void;
  readonly onCommit: () => void | Promise<void>;
  readonly onCancel: () => void;
  readonly className?: string;
  readonly font?: string;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    });
    return () => cancelAnimationFrame(rafId);
  }, [autoFocusKey]);

  return (
    <div className={`flex-1 min-w-0 ${className}`}>
      <input
        ref={inputRef}
        type="text"
        value={draft}
        aria-label={ariaLabel}
        aria-invalid={errorMessage !== null ? true : undefined}
        onChange={(e) => onChangeDraft(e.target.value)}
        onBlur={() => {
          if (draft.trim().length === 0) {
            onCancel();
          } else {
            void onCommit();
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            void onCommit();
          } else if (e.key === 'Escape') {
            e.preventDefault();
            onCancel();
          }
        }}
        className={`w-full h-[var(--space-8)] px-[var(--space-2)] rounded-[var(--radius-sm)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] focus:outline-none border-2 ${
          errorMessage !== null
            ? 'border-[var(--color-danger-text)]'
            : 'border-[var(--color-focus-ring)]'
        }`}
        style={{ font }}
      />
      {errorMessage !== null && (
        <div
          role="alert"
          className="mt-[var(--space-1)] flex items-center gap-[var(--space-1)] text-[var(--color-danger-text)]"
          style={{ font: 'var(--text-caption)' }}
        >
          <WarningCircle size={14} weight="regular" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}
    </div>
  );
}
