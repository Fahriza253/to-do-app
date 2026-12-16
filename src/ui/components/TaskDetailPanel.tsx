import {
  ArrowLeft,
  Check,
  FolderOpen,
  Trash,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import { useEffect, useId, useRef, useState } from 'react';
import { MAX_TITLE_LENGTH } from '../../domain/index.ts';
import { formatMonthDay } from '../i18n/formatters.ts';
import { useI18n } from '../i18n/i18n.tsx';
import { useWorkspace } from '../workspace/workspace-context.tsx';
import {
  DateTimePickerModal,
  type DateTimePickerMode,
} from './DateTimePickerModal.tsx';
import { TaskDetailNoteSection } from './TaskDetailNoteSection.tsx';
import { TaskDetailScheduleSection } from './TaskDetailScheduleSection.tsx';
import { TaskDetailStepsSection } from './TaskDetailStepsSection.tsx';
import { Tooltip } from './Tooltip.tsx';

/**
 * Task detail panel (C-07, FR-TSK-04, FR-STP-01..08, FR-NOT-01..03).
 */
export function TaskDetailPanel() {
  const { locale, t } = useI18n();
  const { state, session, openMovePicker } = useWorkspace();
  const { selectedTaskDetail: detail, bootstrap, schedulePresets } = state;

  const [titleDraft, setTitleDraft] = useState<string | null>(null);
  const [titleErrorKey, setTitleErrorKey] = useState<string | null>(null);
  const titleErrorId = useId();
  const titleAreaRef = useRef<HTMLTextAreaElement | null>(null);
  const cancellingTitleRef = useRef(false);

  const [pickerMode, setPickerMode] = useState<DateTimePickerMode | null>(null);

  const displayedTitle = titleDraft ?? detail?.task.title ?? '';

  useEffect(() => {
    const el = titleAreaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [displayedTitle]);

  if (!detail || !bootstrap || !schedulePresets) {
    return null;
  }

  const { task, steps, reminderLocalParts, isOverdue } = detail;

  const commitTitle = async (rawDraft: string) => {
    const trimmed = rawDraft.trim();
    if (trimmed.length === 0) {
      setTitleErrorKey('errors.TITLE_EMPTY');
      setTitleDraft(null);
      return;
    }
    if (trimmed.length > MAX_TITLE_LENGTH) {
      setTitleErrorKey('errors.TITLE_TOO_LONG');
      return;
    }
    if (trimmed === task.title) {
      setTitleErrorKey(null);
      setTitleDraft(null);
      return;
    }
    const errKey = await session.tasks.updateTitle(task.id, trimmed);
    if (errKey) {
      setTitleErrorKey(errKey);
    } else {
      setTitleErrorKey(null);
      setTitleDraft(null);
    }
  };

  const closeDetail = () => session.tasks.select(null);

  return (
    <aside
      aria-label={t('tasks.detailTitle')}
      className="flex flex-col h-full bg-[var(--color-bg-surface)] border-l border-[var(--color-border-hairline)]"
    >
      {/* Top close / mobile back bar */}
      <div className="flex items-center justify-between px-[var(--space-4)] pt-[var(--space-3)] pb-[var(--space-1)] shrink-0">
        <button
          type="button"
          onClick={closeDetail}
          aria-label={t('app.back')}
          className="md:hidden touch-target motion-press inline-flex items-center gap-[var(--space-2)] h-[var(--size-control)] px-[var(--space-2)] -ml-[var(--space-2)] rounded-[var(--radius-md)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] cursor-pointer"
          style={{ font: 'var(--text-button)' }}
        >
          <ArrowLeft size={20} weight="regular" aria-hidden="true" />
          <span>{t('app.back')}</span>
        </button>

        <span className="hidden md:inline-block" />

        <Tooltip label={t('app.close')}>
          <button
            type="button"
            onClick={closeDetail}
            aria-label={t('app.close')}
            className="hidden md:inline-flex touch-target motion-press items-center justify-center w-[var(--size-control)] h-[var(--size-control)] rounded-[var(--radius-md)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] cursor-pointer"
          >
            <X size={20} weight="regular" aria-hidden="true" />
          </button>
        </Tooltip>
      </div>

      {/* Scrollable body */}
      <div className="flex-1 overflow-y-auto px-[var(--space-5)] pb-[var(--space-5)] space-y-[var(--space-5)]">
        {/* 1. Header: checkbox + borderless auto-height title textarea (C-07) */}
        <div>
          <div className="flex items-start gap-[var(--space-2)]">
            <button
              type="button"
              role="checkbox"
              aria-checked={task.isCompleted}
              aria-label={
                task.isCompleted
                  ? t('tasks.markIncomplete', { title: task.title })
                  : t('tasks.markComplete', { title: task.title })
              }
              onClick={() => void session.tasks.toggleComplete(task.id, !task.isCompleted)}
              className="touch-target motion-press relative inline-flex items-center justify-center w-[var(--space-8)] h-[var(--space-8)] -ml-[var(--space-1)] shrink-0 cursor-pointer rounded-[var(--radius-full)]"
            >
              <span
                aria-hidden="true"
                className={`inline-flex items-center justify-center w-[var(--space-5)] h-[var(--space-5)] rounded-[var(--radius-full)] border-[1.5px] transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] ${
                  task.isCompleted
                    ? 'bg-[var(--color-primary)] border-[var(--color-primary)] text-[var(--color-text-on-primary)]'
                    : 'bg-transparent border-[var(--color-border-control)]'
                }`}
              >
                {task.isCompleted && (
                  <Check size={12} weight="bold" className="motion-check-icon" />
                )}
              </span>
            </button>

            <textarea
              ref={titleAreaRef}
              rows={1}
              value={displayedTitle}
              aria-label={t('tasks.taskTitleLabel')}
              aria-invalid={titleErrorKey !== null ? true : undefined}
              aria-describedby={titleErrorKey !== null ? titleErrorId : undefined}
              onChange={(e) => {
                setTitleDraft(e.target.value);
                if (titleErrorKey !== null) setTitleErrorKey(null);
              }}
              onBlur={() => {
                if (cancellingTitleRef.current) {
                  cancellingTitleRef.current = false;
                  return;
                }
                void commitTitle(titleDraft ?? task.title);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  e.currentTarget.blur();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  cancellingTitleRef.current = true;
                  setTitleDraft(null);
                  setTitleErrorKey(null);
                  e.currentTarget.blur();
                }
              }}
              className={`flex-1 min-w-0 resize-none overflow-hidden rounded-[var(--radius-md)] px-[var(--space-2)] py-[var(--space-1)] bg-transparent hover:bg-[var(--color-bg-hover)] focus:bg-[var(--color-bg-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--color-focus-ring)] ${
                task.isCompleted
                  ? 'line-through text-[var(--color-text-tertiary)]'
                  : 'text-[var(--color-text-primary)]'
              }`}
              style={{ font: 'var(--text-title-md)' }}
            />
          </div>

          {titleErrorKey !== null && (
            <div
              id={titleErrorId}
              role="alert"
              className="mt-[var(--space-1)] ml-[var(--space-8)] flex items-center gap-[var(--space-1)] text-[var(--color-danger-text)]"
              style={{ font: 'var(--text-caption)' }}
            >
              <WarningCircle size={16} weight="regular" aria-hidden="true" />
              <span>{t(titleErrorKey)}</span>
            </div>
          )}
        </div>

        {/* 2. Steps section (FR-STP-01..08) */}
        <TaskDetailStepsSection
          taskId={task.id}
          steps={steps}
          onCreateStep={session.steps.create}
          onUpdateStepTitle={session.steps.updateTitle}
          onToggleStepComplete={(id, done) => void session.steps.toggleComplete(id, done)}
          onDeleteStep={(id) => void session.steps.delete(id)}
          onReorderStep={(id, idx) => void session.steps.reorder(id, idx)}
          onPromoteStep={(id) => void session.steps.promote(id)}
        />

        {/* 3. Remind me & Add due date action rows (C-07, C-10, C-11b, FR-REM, FR-DUE) */}
        <TaskDetailScheduleSection
          task={task}
          reminderLocalParts={reminderLocalParts}
          isOverdue={isOverdue}
          todayDate={bootstrap.todayDate}
          timeZone={bootstrap.timeZone}
          notificationPermission={bootstrap.notificationPermission}
          schedulePresets={schedulePresets}
          onUpdateReminder={session.tasks.updateReminder}
          onUpdateDueDateTime={session.tasks.updateDueDateTime}
          onOpenPicker={setPickerMode}
        />

        {/* 4. Plain-text Note (C-07, FR-NOT-01..03, AC-14) */}
        <TaskDetailNoteSection
          taskId={task.id}
          taskNote={task.note}
          onUpdateNote={session.tasks.updateNote}
        />
      </div>

      {/* Pinned footer bar (C-07) */}
      <footer className="shrink-0 flex items-center justify-between gap-[var(--space-2)] px-[var(--space-5)] py-[var(--space-3)] border-t border-[var(--color-border-hairline)] pb-[calc(var(--space-3)+env(safe-area-inset-bottom))]">
        <span
          className="tabular-nums text-[var(--color-text-tertiary)] truncate"
          style={{ font: 'var(--text-caption)' }}
        >
          {t('tasks.createdOn', { date: formatMonthDay(task.createdAt, locale) })}
        </span>

        <div className="flex items-center gap-[var(--space-1)] shrink-0">
          <button
            type="button"
            onClick={() => openMovePicker({ kind: 'task', taskId: task.id, currentListId: task.listId })}
            className="touch-target motion-press inline-flex items-center gap-[var(--space-1)] h-[var(--size-control)] px-[var(--space-3)] rounded-[var(--radius-md)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] whitespace-nowrap shrink-0 cursor-pointer"
            style={{ font: 'var(--text-button)' }}
          >
            <FolderOpen size={18} weight="regular" aria-hidden="true" />
            <span>{t('tasks.moveTo')}</span>
          </button>

          <button
            type="button"
            onClick={() => void session.tasks.delete(task.id)}
            className="touch-target motion-press inline-flex items-center gap-[var(--space-1)] h-[var(--size-control)] px-[var(--space-3)] rounded-[var(--radius-md)] text-[var(--color-danger-text)] hover:bg-[var(--color-danger-subtle)] whitespace-nowrap shrink-0 cursor-pointer"
            style={{ font: 'var(--text-button)' }}
          >
            <Trash size={18} weight="regular" aria-hidden="true" />
            <span>{t('tasks.delete')}</span>
          </button>
        </div>
      </footer>

      <DateTimePickerModal
        mode={pickerMode}
        todayDate={bootstrap.todayDate}
        onResolveLocalDateTime={session.resolveLocalDateTime}
        onConfirmReminder={(utcIso) => session.tasks.updateReminder(task.id, utcIso)}
        onConfirmDueDate={(localDate) => session.tasks.updateDueDateTime(task.id, localDate)}
        onConfirmDueTime={(localTime) =>
          session.tasks.updateDueDateTime(task.id, task.dueDate, localTime)
        }
        onClose={() => setPickerMode(null)}
      />
    </aside>
  );
}
