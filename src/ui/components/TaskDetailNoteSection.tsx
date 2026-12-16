import { WarningCircle } from '@phosphor-icons/react';
import type React from 'react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MAX_NOTE_LENGTH } from '../../domain/index.ts';
import { formatNumber } from '../i18n/formatters.ts';
import { useI18n } from '../i18n/i18n.tsx';

const NOTE_COUNTER_THRESHOLD = 9000;
const NOTE_AUTOSAVE_DEBOUNCE_MS = 400;
const URL_SPLIT_REGEX = /(https?:\/\/[^\s<>()]+[^\s<>().,;:!?"'\]])/g;
const URL_MATCH_REGEX = /^https?:\/\/[^\s<>()]+[^\s<>().,;:!?"'\]]$/;

function renderPlainTextWithLinks(text: string): React.ReactNode {
  const parts = text.split(URL_SPLIT_REGEX);
  let offset = 0;
  return parts.map((part) => {
    const start = offset;
    offset += part.length;
    if (URL_MATCH_REGEX.test(part)) {
      return (
        <a
          key={start}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="underline text-[var(--color-text-link)] active:text-[var(--color-text-link-pressed)] break-all"
        >
          {part}
        </a>
      );
    }
    return <span key={start}>{part}</span>;
  });
}

export function TaskDetailNoteSection({
  taskId,
  taskNote,
  onUpdateNote,
}: {
  readonly taskId: string;
  readonly taskNote: string;
  readonly onUpdateNote: (taskId: string, note: string) => Promise<string | null>;
}) {
  const { locale, t } = useI18n();

  const [noteDraft, setNoteDraft] = useState<string | null>(null);
  const [editingNote, setEditingNote] = useState(taskNote.trim().length === 0);
  const [noteErrorKey, setNoteErrorKey] = useState<string | null>(null);
  const noteDebounceRef = useRef<number | null>(null);
  const noteAreaRef = useRef<HTMLTextAreaElement | null>(null);
  const shouldFocusNoteRef = useRef(false);
  const lastCommittedNoteRef = useRef(taskNote);

  const displayedNote = noteDraft ?? taskNote;

  useLayoutEffect(() => {
    if (editingNote && shouldFocusNoteRef.current) {
      shouldFocusNoteRef.current = false;
      noteAreaRef.current?.focus();
    }
  }, [editingNote]);

  useEffect(() => {
    return () => {
      if (noteDebounceRef.current !== null) {
        window.clearTimeout(noteDebounceRef.current);
      }
    };
  }, []);

  const flushNoteSave = useCallback(
    async (targetTaskId: string, draft: string) => {
      if (noteDebounceRef.current !== null) {
        window.clearTimeout(noteDebounceRef.current);
        noteDebounceRef.current = null;
      }
      if (draft === lastCommittedNoteRef.current) {
        setNoteDraft((prev) => (prev === draft ? null : prev));
        return;
      }
      if (draft.length > MAX_NOTE_LENGTH) {
        setNoteErrorKey('errors.NOTE_TOO_LONG');
        return;
      }
      const errKey = await onUpdateNote(targetTaskId, draft);
      if (errKey) {
        setNoteErrorKey(errKey);
      } else {
        lastCommittedNoteRef.current = draft;
        setNoteErrorKey(null);
        setNoteDraft((prev) => (prev === draft ? null : prev));
      }
    },
    [onUpdateNote],
  );

  const handleNoteChange = (nextVal: string) => {
    setNoteDraft(nextVal);
    if (nextVal.length > MAX_NOTE_LENGTH) {
      setNoteErrorKey('errors.NOTE_TOO_LONG');
      return;
    }
    setNoteErrorKey(null);
    if (noteDebounceRef.current !== null) {
      window.clearTimeout(noteDebounceRef.current);
    }
    noteDebounceRef.current = window.setTimeout(() => {
      void flushNoteSave(taskId, nextVal);
    }, NOTE_AUTOSAVE_DEBOUNCE_MS);
  };

  return (
    <section>
      <div className="flex items-center justify-between mb-[var(--space-2)]">
        <label
          htmlFor="task-note-input"
          onClick={() => {
            if (!editingNote) {
              shouldFocusNoteRef.current = true;
              setEditingNote(true);
            }
          }}
          className="text-[var(--color-text-primary)]"
          style={{ font: 'var(--text-body-medium)' }}
        >
          {t('tasks.noteLabel')}
        </label>
        {displayedNote.length > NOTE_COUNTER_THRESHOLD && (
          <span
            className="tabular-nums text-[var(--color-text-tertiary)]"
            style={{ font: 'var(--text-caption)' }}
          >
            {t('tasks.noteCharCount', {
              count: formatNumber(displayedNote.length, locale),
              max: formatNumber(MAX_NOTE_LENGTH, locale),
            })}
          </span>
        )}
      </div>

      {editingNote ? (
        <textarea
          id="task-note-input"
          ref={noteAreaRef}
          value={displayedNote}
          placeholder={t('tasks.notePlaceholder')}
          onFocus={() => {
            lastCommittedNoteRef.current = taskNote;
          }}
          onChange={(e) => handleNoteChange(e.target.value)}
          onBlur={() => {
            const draftToSave = noteDraft ?? taskNote;
            void flushNoteSave(taskId, draftToSave);
            if (draftToSave.trim().length > 0 && draftToSave.length <= MAX_NOTE_LENGTH) {
              setEditingNote(false);
            }
          }}
          className={`w-full min-h-[calc(var(--space-16)+var(--space-12)+var(--space-2))] px-[var(--space-4)] py-[var(--space-3)] rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-tertiary)] focus:outline-none resize-y max-w-[72ch] ${
            noteErrorKey !== null
              ? 'border-2 border-[var(--color-danger-text)]'
              : 'border border-[var(--color-border-control)] focus:border-2 focus:border-[var(--color-focus-ring)]'
          }`}
          style={{ font: 'var(--text-body)' }}
        />
      ) : (
        <div
          role="textbox"
          tabIndex={0}
          aria-label={t('tasks.noteLabel')}
          onClick={() => {
            shouldFocusNoteRef.current = true;
            setEditingNote(true);
          }}
          onFocus={() => {
            shouldFocusNoteRef.current = true;
            setEditingNote(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              shouldFocusNoteRef.current = true;
              setEditingNote(true);
            }
          }}
          className="w-full min-h-[calc(var(--space-16)+var(--space-12)+var(--space-2))] px-[var(--space-4)] py-[var(--space-3)] rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] border border-[var(--color-border-control)] hover:bg-[var(--color-bg-hover)] whitespace-pre-wrap break-words cursor-text max-w-[72ch]"
          style={{ font: 'var(--text-body)' }}
        >
          {renderPlainTextWithLinks(displayedNote)}
        </div>
      )}

      {noteErrorKey !== null && (
        <div
          role="alert"
          className="mt-[var(--space-1)] flex items-center gap-[var(--space-1)] text-[var(--color-danger-text)]"
          style={{ font: 'var(--text-caption)' }}
        >
          <WarningCircle size={16} weight="regular" aria-hidden="true" />
          <span>{t(noteErrorKey)}</span>
        </div>
      )}
    </section>
  );
}
