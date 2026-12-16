import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  DotsSixVertical,
  Plus,
  Trash,
  WarningCircle,
} from '@phosphor-icons/react';
import type React from 'react';
import { memo, useCallback, useRef, useState } from 'react';
import { MAX_TITLE_LENGTH, type Step } from '../../domain/index.ts';
import { useI18n } from '../i18n/i18n.tsx';
import { ActionMenu, type ActionMenuItem } from './ActionMenu.tsx';
import { WindowedList } from './WindowedList.tsx';

export function TaskDetailStepsSection({
  taskId,
  steps,
  onCreateStep,
  onUpdateStepTitle,
  onToggleStepComplete,
  onDeleteStep,
  onReorderStep,
  onPromoteStep,
}: {
  readonly taskId: string;
  readonly steps: readonly Step[];
  readonly onCreateStep: (taskId: string, title: string) => Promise<boolean>;
  readonly onUpdateStepTitle: (stepId: string, title: string) => Promise<string | null>;
  readonly onToggleStepComplete: (stepId: string, isCompleted: boolean) => void;
  readonly onDeleteStep: (stepId: string) => void;
  readonly onReorderStep: (stepId: string, targetIndex: number) => void;
  readonly onPromoteStep: (stepId: string) => void;
}) {
  const { t } = useI18n();

  const [newStepTitle, setNewStepTitle] = useState('');
  const [stepErrorKey, setStepErrorKey] = useState<string | null>(null);
  const newStepInputRef = useRef<HTMLInputElement | null>(null);

  const [editingStepId, setEditingStepId] = useState<string | null>(null);
  const [editingStepDraft, setEditingStepDraft] = useState('');
  const [editingStepError, setEditingStepError] = useState<string | null>(null);

  const draggingStepRef = useRef<string | null>(null);
  const [stepDropTarget, setStepDropTarget] = useState<{
    readonly stepId: string;
    readonly pos: 'above' | 'below';
  } | null>(null);

  const handleAddStepKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const trimmed = newStepTitle.trim();
    if (trimmed.length === 0) {
      if (newStepTitle.length > 0) setStepErrorKey('errors.TITLE_EMPTY');
      newStepInputRef.current?.focus();
      return;
    }
    if (trimmed.length > MAX_TITLE_LENGTH) {
      setStepErrorKey('errors.TITLE_TOO_LONG');
      newStepInputRef.current?.focus();
      return;
    }

    const ok = await onCreateStep(taskId, trimmed);
    if (ok) {
      setNewStepTitle('');
      setStepErrorKey(null);
      requestAnimationFrame(() => newStepInputRef.current?.focus());
    }
  };

  const commitStepEdit = useCallback(
    async (step: Step) => {
      const trimmed = editingStepDraft.trim();
      if (trimmed.length === 0) {
        setEditingStepError('errors.TITLE_EMPTY');
        setEditingStepDraft(step.title);
        setEditingStepId(null);
        return;
      }
      if (trimmed.length > MAX_TITLE_LENGTH) {
        setEditingStepError('errors.TITLE_TOO_LONG');
        return;
      }
      if (trimmed !== step.title) {
        const errKey = await onUpdateStepTitle(step.id, trimmed);
        if (errKey) {
          setEditingStepError(errKey);
          return;
        }
      }
      setEditingStepError(null);
      setEditingStepId(null);
    },
    [editingStepDraft, onUpdateStepTitle],
  );

  const handleStartStepEdit = useCallback((step: Step) => {
    setEditingStepId(step.id);
    setEditingStepDraft(step.title);
    setEditingStepError(null);
  }, []);

  const handleChangeStepDraft = useCallback((val: string) => {
    setEditingStepDraft(val);
    setEditingStepError(null);
  }, []);

  const handleCommitStepEdit = useCallback(
    (step: Step) => {
      void commitStepEdit(step);
    },
    [commitStepEdit],
  );

  const handleCancelStepEdit = useCallback((step: Step) => {
    setEditingStepDraft(step.title);
    setEditingStepError(null);
    setEditingStepId(null);
  }, []);

  const handleDragStartStep = useCallback((id: string, e: React.DragEvent) => {
    draggingStepRef.current = id;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', `step:${id}`);
  }, []);

  const handleDragOverStep = useCallback((id: string, e: React.DragEvent) => {
    const activeDragId = draggingStepRef.current;
    if (!activeDragId || activeDragId === id) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const pos = e.clientY < rect.top + rect.height / 2 ? 'above' : 'below';
    setStepDropTarget({ stepId: id, pos });
  }, []);

  const handleDropOnStep = useCallback(
    (id: string, targetIdxBase: number, e: React.DragEvent) => {
      e.preventDefault();
      const activeDragId = draggingStepRef.current;
      if (!activeDragId || activeDragId === id) {
        setStepDropTarget(null);
        return;
      }
      const rect = e.currentTarget.getBoundingClientRect();
      const pos = e.clientY < rect.top + rect.height / 2 ? 'above' : 'below';
      const fromIndex = steps.findIndex((s) => s.id === activeDragId);
      let targetIndex = pos === 'above' ? targetIdxBase : targetIdxBase + 1;
      if (fromIndex !== -1 && fromIndex < targetIndex) {
        targetIndex -= 1;
      }
      draggingStepRef.current = null;
      setStepDropTarget(null);
      onReorderStep(activeDragId, targetIndex);
    },
    [steps, onReorderStep],
  );

  const handleDragEndStep = useCallback(() => {
    draggingStepRef.current = null;
    setStepDropTarget(null);
  }, []);

  return (
    <section aria-label={t('steps.sectionLabel')}>
      {steps.length > 0 && (
        <WindowedList
          as="ul"
          items={steps}
          ariaLabel={t('steps.sectionLabel')}
          className="divide-y divide-[var(--color-border-soft)]"
          estimatedRowHeight={44}
          renderItem={(step, index) => (
            <StepRow
              key={step.id}
              step={step}
              index={index}
              totalSteps={steps.length}
              isEditing={editingStepId === step.id}
              editingStepDraft={editingStepDraft}
              dropPos={stepDropTarget?.stepId === step.id ? stepDropTarget.pos : null}
              onToggleComplete={onToggleStepComplete}
              onStartEdit={handleStartStepEdit}
              onChangeDraft={handleChangeStepDraft}
              onCommitEdit={handleCommitStepEdit}
              onCancelEdit={handleCancelStepEdit}
              onReorder={onReorderStep}
              onPromote={onPromoteStep}
              onDelete={onDeleteStep}
              onDragStartStep={handleDragStartStep}
              onDragOverStep={handleDragOverStep}
              onDropOnStep={handleDropOnStep}
              onDragEndStep={handleDragEndStep}
            />
          )}
        />
      )}

      {editingStepError !== null && (
        <div
          role="alert"
          className="mt-[var(--space-1)] flex items-center gap-[var(--space-1)] text-[var(--color-danger-text)]"
          style={{ font: 'var(--text-caption)' }}
        >
          <WarningCircle size={16} weight="regular" aria-hidden="true" />
          <span>{t(editingStepError)}</span>
        </div>
      )}

      {/* Add step input (FR-STP-01) */}
      <div className="mt-[var(--space-1)] relative flex items-center">
        <Plus
          size={18}
          weight="regular"
          aria-hidden="true"
          className="absolute left-[var(--space-2)] text-[var(--color-primary-text)] pointer-events-none"
        />
        <input
          ref={newStepInputRef}
          type="text"
          value={newStepTitle}
          aria-label={t('steps.addPlaceholder')}
          placeholder={t('steps.addPlaceholder')}
          onChange={(e) => {
            setNewStepTitle(e.target.value);
            if (stepErrorKey !== null) setStepErrorKey(null);
          }}
          onKeyDown={(e) => void handleAddStepKeyDown(e)}
          className="w-full h-[var(--size-input)] pl-[var(--space-8)] pr-[var(--space-3)] rounded-[var(--radius-md)] bg-transparent text-[var(--color-text-primary)] placeholder:text-[var(--color-text-tertiary)] border border-transparent hover:bg-[var(--color-bg-hover)] focus:bg-[var(--color-bg-surface)] focus:border-2 focus:border-[var(--color-focus-ring)] focus:outline-none"
          style={{ font: 'var(--text-body)' }}
        />
      </div>

      {stepErrorKey !== null && (
        <div
          role="alert"
          className="mt-[var(--space-1)] flex items-center gap-[var(--space-1)] text-[var(--color-danger-text)]"
          style={{ font: 'var(--text-caption)' }}
        >
          <WarningCircle size={16} weight="regular" aria-hidden="true" />
          <span>{t(stepErrorKey)}</span>
        </div>
      )}
    </section>
  );
}

const StepRow = memo(function StepRow({
  step,
  index,
  totalSteps,
  isEditing,
  editingStepDraft,
  dropPos,
  onToggleComplete,
  onStartEdit,
  onChangeDraft,
  onCommitEdit,
  onCancelEdit,
  onReorder,
  onPromote,
  onDelete,
  onDragStartStep,
  onDragOverStep,
  onDropOnStep,
  onDragEndStep,
}: {
  readonly step: Step;
  readonly index: number;
  readonly totalSteps: number;
  readonly isEditing: boolean;
  readonly editingStepDraft: string;
  readonly dropPos: 'above' | 'below' | null;
  readonly onToggleComplete: (stepId: string, isCompleted: boolean) => void;
  readonly onStartEdit: (step: Step) => void;
  readonly onChangeDraft: (val: string) => void;
  readonly onCommitEdit: (step: Step) => void;
  readonly onCancelEdit: (step: Step) => void;
  readonly onReorder: (stepId: string, targetIndex: number) => void;
  readonly onPromote: (stepId: string) => void;
  readonly onDelete: (stepId: string) => void;
  readonly onDragStartStep: (stepId: string, e: React.DragEvent) => void;
  readonly onDragOverStep: (stepId: string, e: React.DragEvent) => void;
  readonly onDropOnStep: (stepId: string, index: number, e: React.DragEvent) => void;
  readonly onDragEndStep: () => void;
}) {
  const { t } = useI18n();

  const stepMenuItems: ActionMenuItem[] = [
    {
      id: 'step-up',
      label: t('tasks.moveUp'),
      icon: <ArrowUp size={18} weight="regular" />,
      disabled: index === 0,
      onSelect: () => onReorder(step.id, index - 1),
    },
    {
      id: 'step-down',
      label: t('tasks.moveDown'),
      icon: <ArrowDown size={18} weight="regular" />,
      disabled: index === totalSteps - 1,
      onSelect: () => onReorder(step.id, index + 1),
    },
    {
      id: 'promote',
      label: t('steps.promoteToTask'),
      icon: <ArrowUpRight size={18} weight="regular" />,
      onSelect: () => onPromote(step.id),
    },
    {
      id: 'delete-step',
      label: t('steps.delete'),
      icon: <Trash size={18} weight="regular" />,
      danger: true,
      dividerBefore: true,
      onSelect: () => onDelete(step.id),
    },
  ];

  return (
    <li
      draggable={!isEditing}
      onDragStart={(e) => onDragStartStep(step.id, e)}
      onDragOver={(e) => onDragOverStep(step.id, e)}
      onDrop={(e) => onDropOnStep(step.id, index, e)}
      onDragEnd={onDragEndStep}
      className="group relative flex items-center gap-[var(--space-1)] min-h-[var(--size-input)] py-[var(--space-1)]"
    >
      {dropPos === 'above' && (
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[var(--space-0-5)] bg-[var(--color-focus-ring)] pointer-events-none"
        />
      )}

      <span
        aria-hidden="true"
        title={t('steps.reorderHandle', { title: step.title })}
        className="hidden sm:inline-flex items-center justify-center w-[var(--space-4)] text-[var(--color-text-tertiary)] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 cursor-grab shrink-0"
      >
        <DotsSixVertical size={16} weight="regular" />
      </span>

      <button
        type="button"
        role="checkbox"
        aria-checked={step.isCompleted}
        aria-label={
          step.isCompleted
            ? t('steps.markIncomplete', { title: step.title })
            : t('steps.markComplete', { title: step.title })
        }
        onClick={() => onToggleComplete(step.id, !step.isCompleted)}
        className="touch-target motion-press inline-flex items-center justify-center w-[var(--space-8)] h-[var(--space-8)] shrink-0 cursor-pointer rounded-[var(--radius-full)]"
      >
        <span
          aria-hidden="true"
          className={`inline-flex items-center justify-center w-[var(--space-5)] h-[var(--space-5)] rounded-[var(--radius-full)] border-[1.5px] transition-colors duration-[var(--duration-fast)] ease-[var(--ease-out)] ${
            step.isCompleted
              ? 'bg-[var(--color-primary)] border-[var(--color-primary)] text-[var(--color-text-on-primary)]'
              : 'bg-transparent border-[var(--color-border-control)]'
          }`}
        >
          {step.isCompleted && (
            <Check size={12} weight="bold" className="motion-check-icon" />
          )}
        </span>
      </button>

      {isEditing ? (
        <input
          type="text"
          autoFocus
          value={editingStepDraft}
          aria-label={t('steps.editLabel')}
          onChange={(e) => onChangeDraft(e.target.value)}
          onBlur={() => onCommitEdit(step)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              onCommitEdit(step);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              onCancelEdit(step);
            }
          }}
          className="flex-1 min-w-0 h-[var(--space-8)] px-[var(--space-2)] rounded-[var(--radius-sm)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] border-2 border-[var(--color-focus-ring)] focus:outline-none"
          style={{ font: 'var(--text-body)' }}
        />
      ) : (
        <button
          type="button"
          onClick={() => onStartEdit(step)}
          className={`flex-1 min-w-0 text-left px-[var(--space-1)] py-[var(--space-1)] rounded-[var(--radius-sm)] hover:bg-[var(--color-bg-hover)] cursor-text break-words ${
            step.isCompleted
              ? 'line-through text-[var(--color-text-tertiary)]'
              : 'text-[var(--color-text-primary)]'
          }`}
          style={{ font: 'var(--text-body)' }}
        >
          {step.title}
        </button>
      )}

      <div className="opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:opacity-100">
        <ActionMenu
          ariaLabel={t('steps.moreActions', { title: step.title })}
          items={stepMenuItems}
          iconSize={18}
        />
      </div>

      {dropPos === 'below' && (
        <div
          aria-hidden="true"
          className="absolute inset-x-0 bottom-0 h-[var(--space-0-5)] bg-[var(--color-focus-ring)] pointer-events-none"
        />
      )}
    </li>
  );
});
