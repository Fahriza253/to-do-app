import { Plus, WarningCircle } from '@phosphor-icons/react';
import type React from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import { MAX_TITLE_LENGTH } from '../../domain/index.ts';
import { useI18n } from '../i18n/i18n.tsx';

/**
 * Quick-add task input (C-04, FR-TSK-01, FR-TSK-02, AC-01).
 * Desktop: top of task pane. Mobile: sticky bottom composer.
 * Pressing Enter creates the task, clears the input, and keeps focus.
 */
export function QuickAddInput({
  autoFocusOnMount = false,
  onCreateTask,
}: {
  readonly autoFocusOnMount?: boolean;
  readonly onCreateTask: (title: string) => Promise<boolean>;
}) {
  const { t } = useI18n();
  const [value, setValue] = useState('');
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const errorId = useId();

  useEffect(() => {
    if (autoFocusOnMount) {
      inputRef.current?.focus();
    }
  }, [autoFocusOnMount]);

  const handleKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();

    const trimmed = value.trim();
    if (trimmed.length === 0) {
      if (value.length > 0) {
        setErrorKey('errors.TITLE_EMPTY');
      }
      inputRef.current?.focus();
      return;
    }

    if (trimmed.length > MAX_TITLE_LENGTH) {
      setErrorKey('errors.TITLE_TOO_LONG');
      inputRef.current?.focus();
      return;
    }

    const ok = await onCreateTask(trimmed);
    if (ok) {
      setValue('');
      setErrorKey(null);
      inputRef.current?.focus();
    }
  };

  return (
    <div className="fixed inset-x-0 bottom-0 z-30 bg-[var(--color-bg-surface)] border-t border-[var(--color-border-hairline)] px-[var(--space-4)] pt-[var(--space-2)] pb-[calc(var(--space-2)+env(safe-area-inset-bottom))] md:static md:z-auto md:bg-transparent md:border-t-0 md:p-0 md:mb-[var(--space-4)]">
      <div className="relative flex items-center">
        <Plus
          size={20}
          weight="regular"
          aria-hidden="true"
          className="absolute left-[var(--space-3)] text-[var(--color-text-secondary)] pointer-events-none"
        />
        <input
          ref={inputRef}
          type="text"
          value={value}
          aria-label={t('tasks.addPlaceholder')}
          placeholder={t('tasks.addPlaceholder')}
          aria-invalid={errorKey !== null ? true : undefined}
          aria-describedby={errorKey !== null ? errorId : undefined}
          onChange={(e) => {
            setValue(e.target.value);
            if (errorKey !== null) setErrorKey(null);
          }}
          onKeyDown={(e) => void handleKeyDown(e)}
          className={`w-full h-[var(--size-row)] pl-[var(--space-10)] pr-[var(--space-4)] rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-tertiary)] focus:outline-none ${
            errorKey !== null
              ? 'border-2 border-[var(--color-danger-text)]'
              : 'border border-[var(--color-border-control)] focus:border-2 focus:border-[var(--color-focus-ring)]'
          }`}
          style={{ font: 'var(--text-body)' }}
        />
      </div>

      {errorKey !== null && (
        <div
          id={errorId}
          role="alert"
          className="mt-[var(--space-1)] flex items-center gap-[var(--space-1)] text-[var(--color-danger-text)]"
          style={{ font: 'var(--text-caption)' }}
        >
          <WarningCircle size={16} weight="regular" aria-hidden="true" className="shrink-0" />
          <span>{t(errorKey)}</span>
        </div>
      )}
    </div>
  );
}
