import { Check, FolderSimple, House, List as ListIcon } from '@phosphor-icons/react';
import type { SidebarRootNode } from '../../application/index.ts';
import { useI18n } from '../i18n/i18n.tsx';
import type { MovePickerTarget } from './MoveToPicker.tsx';

/**
 * Scrollable destination list inside MoveToPicker.
 */
export function MoveToDestinationList({
  target,
  filteredTree,
  rootLabel,
  showRootOption,
  isRootSelected,
  hasAnyMatches,
  onMoveTask,
  onMoveList,
  onClose,
}: {
  readonly target: MovePickerTarget;
  readonly filteredTree: readonly SidebarRootNode[];
  readonly rootLabel: string;
  readonly showRootOption: boolean;
  readonly isRootSelected: boolean;
  readonly hasAnyMatches: boolean;
  readonly onMoveTask: (taskId: string, targetListId: string | null) => void;
  readonly onMoveList: (listId: string, targetGroupId: string | null) => void;
  readonly onClose: () => void;
}) {
  const { t } = useI18n();

  if (!hasAnyMatches) {
    return (
      <p
        className="px-[var(--space-3)] py-[var(--space-4)] text-center text-[var(--color-text-secondary)]"
        style={{ font: 'var(--text-body)' }}
      >
        {t('movePicker.noMatches')}
      </p>
    );
  }

  return (
    <ul className="space-y-[var(--space-0-5)]">
      {showRootOption && (
        <li>
          <button
            type="button"
            onClick={() => {
              if (target.kind === 'task') {
                onMoveTask(target.taskId, null);
              } else {
                onMoveList(target.listId, null);
              }
              onClose();
            }}
            className="touch-target w-full flex items-center justify-between gap-[var(--space-2)] min-h-[var(--size-control)] px-[var(--space-3)] py-[var(--space-2)] rounded-[var(--radius-md)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] cursor-pointer text-left"
            style={{ font: 'var(--text-body)' }}
          >
            <span className="flex items-center gap-[var(--space-2)] min-w-0">
              <House
                size={20}
                weight="regular"
                aria-hidden="true"
                className="text-[var(--color-text-secondary)] shrink-0"
              />
              <span className="truncate">{rootLabel}</span>
            </span>
            {isRootSelected && (
              <Check
                size={18}
                weight="regular"
                aria-hidden="true"
                className="text-[var(--color-primary-text)] shrink-0"
              />
            )}
          </button>
        </li>
      )}

      {target.kind === 'list'
        ? filteredTree.map((node) => {
            if (node.kind !== 'group') return null;
            const selected = target.currentGroupId === node.group.id;
            return (
              <li key={node.group.id}>
                <button
                  type="button"
                  onClick={() => {
                    onMoveList(target.listId, node.group.id);
                    onClose();
                  }}
                  className="touch-target w-full flex items-center justify-between gap-[var(--space-2)] min-h-[var(--size-control)] px-[var(--space-3)] py-[var(--space-2)] rounded-[var(--radius-md)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] cursor-pointer text-left"
                  style={{ font: 'var(--text-body)' }}
                >
                  <span className="flex items-center gap-[var(--space-2)] min-w-0">
                    <FolderSimple
                      size={20}
                      weight="regular"
                      aria-hidden="true"
                      className="text-[var(--color-text-secondary)] shrink-0"
                    />
                    <span className="truncate">{node.group.name}</span>
                  </span>
                  {selected && (
                    <Check
                      size={18}
                      weight="regular"
                      aria-hidden="true"
                      className="text-[var(--color-primary-text)] shrink-0"
                    />
                  )}
                </button>
              </li>
            );
          })
        : filteredTree.map((node) => {
            if (node.kind === 'list') {
              const selected = target.currentListId === node.list.id;
              return (
                <li key={node.list.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onMoveTask(target.taskId, node.list.id);
                      onClose();
                    }}
                    className="touch-target w-full flex items-center justify-between gap-[var(--space-2)] min-h-[var(--size-control)] px-[var(--space-3)] py-[var(--space-2)] rounded-[var(--radius-md)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] cursor-pointer text-left"
                    style={{ font: 'var(--text-body)' }}
                  >
                    <span className="flex items-center gap-[var(--space-2)] min-w-0">
                      <ListIcon
                        size={20}
                        weight="regular"
                        aria-hidden="true"
                        className="text-[var(--color-text-secondary)] shrink-0"
                      />
                      <span className="truncate">{node.list.name}</span>
                    </span>
                    {selected && (
                      <Check
                        size={18}
                        weight="regular"
                        aria-hidden="true"
                        className="text-[var(--color-primary-text)] shrink-0"
                      />
                    )}
                  </button>
                </li>
              );
            }

            if (node.lists.length === 0) return null;

            return (
              <li key={node.group.id} className="pt-[var(--space-2)]">
                <div
                  className="flex items-center gap-[var(--space-2)] px-[var(--space-3)] py-[var(--space-1)] text-[var(--color-text-tertiary)]"
                  style={{ font: 'var(--text-caption-medium)' }}
                >
                  <FolderSimple size={16} weight="regular" aria-hidden="true" />
                  <span className="truncate">{node.group.name}</span>
                </div>
                <ul className="pl-[var(--space-4)] space-y-[var(--space-0-5)]">
                  {node.lists.map((list) => {
                    const selected = target.currentListId === list.id;
                    return (
                      <li key={list.id}>
                        <button
                          type="button"
                          onClick={() => {
                            onMoveTask(target.taskId, list.id);
                            onClose();
                          }}
                          className="touch-target w-full flex items-center justify-between gap-[var(--space-2)] min-h-[var(--size-control)] px-[var(--space-3)] py-[var(--space-2)] rounded-[var(--radius-md)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] cursor-pointer text-left"
                          style={{ font: 'var(--text-body)' }}
                        >
                          <span className="flex items-center gap-[var(--space-2)] min-w-0">
                            <ListIcon
                              size={20}
                              weight="regular"
                              aria-hidden="true"
                              className="text-[var(--color-text-secondary)] shrink-0"
                            />
                            <span className="truncate">{list.name}</span>
                          </span>
                          {selected && (
                            <Check
                              size={18}
                              weight="regular"
                              aria-hidden="true"
                              className="text-[var(--color-primary-text)] shrink-0"
                            />
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
    </ul>
  );
}
