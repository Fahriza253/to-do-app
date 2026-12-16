import { MagnifyingGlass, X } from '@phosphor-icons/react';
import { useId, useMemo, useRef, useState } from 'react';
import type { SidebarRootNode } from '../../application/index.ts';
import { useI18n } from '../i18n/i18n.tsx';
import { ModalDialog } from './ModalDialog.tsx';
import { MoveToDestinationList } from './MoveToDestinationList.tsx';
import { Tooltip } from './Tooltip.tsx';

/**
 * Searchable Move-to picker for tasks and lists (C-10, FR-TSK-08, FR-LST-06, BR-12).
 * Only active (non-deleted) containers from sidebarTree are shown.
 */
export type MovePickerTarget =
  | {
      readonly kind: 'task';
      readonly taskId: string;
      readonly currentListId: string | null;
    }
  | {
      readonly kind: 'list';
      readonly listId: string;
      readonly currentGroupId: string | null;
    };

export function MoveToPicker({
  target,
  sidebarTree,
  onMoveTask,
  onMoveList,
  onClose,
}: {
  readonly target: MovePickerTarget | null;
  readonly sidebarTree: readonly SidebarRootNode[];
  readonly onMoveTask: (taskId: string, targetListId: string | null) => void;
  readonly onMoveList: (listId: string, targetGroupId: string | null) => void;
  readonly onClose: () => void;
}) {
  if (!target) return null;
  const targetKey =
    target.kind === 'task' ? `task:${target.taskId}` : `list:${target.listId}`;
  return (
    <MoveToPickerContent
      key={targetKey}
      target={target}
      sidebarTree={sidebarTree}
      onMoveTask={onMoveTask}
      onMoveList={onMoveList}
      onClose={onClose}
    />
  );
}

function MoveToPickerContent({
  target,
  sidebarTree,
  onMoveTask,
  onMoveList,
  onClose,
}: {
  readonly target: MovePickerTarget;
  readonly sidebarTree: readonly SidebarRootNode[];
  readonly onMoveTask: (taskId: string, targetListId: string | null) => void;
  readonly onMoveList: (listId: string, targetGroupId: string | null) => void;
  readonly onClose: () => void;
}) {
  const { t } = useI18n();
  const titleId = useId();
  const [query, setQuery] = useState('');
  const searchRef = useRef<HTMLInputElement | null>(null);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredTree = useMemo(() => {
    if (normalizedQuery.length === 0) return sidebarTree;

    if (target.kind === 'list') {
      return sidebarTree.filter(
        (node) =>
          node.kind === 'group' &&
          node.group.name.toLowerCase().includes(normalizedQuery),
      );
    }

    const result: SidebarRootNode[] = [];
    for (const node of sidebarTree) {
      if (node.kind === 'list') {
        if (node.list.name.toLowerCase().includes(normalizedQuery)) {
          result.push(node);
        }
      } else {
        const groupMatches = node.group.name.toLowerCase().includes(normalizedQuery);
        const matchingLists = groupMatches
          ? node.lists
          : node.lists.filter((l) => l.name.toLowerCase().includes(normalizedQuery));
        if (matchingLists.length > 0) {
          result.push({
            kind: 'group',
            group: node.group,
            lists: matchingLists,
          });
        }
      }
    }
    return result;
  }, [target.kind, sidebarTree, normalizedQuery]);

  const rootLabel =
    target.kind === 'task' ? t('movePicker.noList') : t('movePicker.noGroup');
  const showRootOption =
    normalizedQuery.length === 0 || rootLabel.toLowerCase().includes(normalizedQuery);
  const isRootSelected =
    target.kind === 'task'
      ? target.currentListId === null
      : target.currentGroupId === null;

  const hasAnyMatches =
    showRootOption ||
    (target.kind === 'list'
      ? filteredTree.some((n) => n.kind === 'group')
      : filteredTree.some((n) => n.kind === 'list' || n.lists.length > 0));

  return (
    <ModalDialog
      open
      variant="sheet"
      labelledBy={titleId}
      initialFocusRef={searchRef}
      onClose={onClose}
    >
      <div className="flex items-center justify-between px-[var(--space-4)] pt-[var(--space-3)] pb-[var(--space-2)]">
        <h2
          id={titleId}
          className="text-[var(--color-text-primary)]"
          style={{ font: 'var(--text-title-md)' }}
        >
          {t('movePicker.title')}
        </h2>
        <Tooltip label={t('app.close')}>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('app.close')}
            className="motion-press touch-target inline-flex items-center justify-center w-[var(--size-control)] h-[var(--size-control)] rounded-[var(--radius-md)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] cursor-pointer"
          >
            <X size={20} weight="regular" aria-hidden="true" />
          </button>
        </Tooltip>
      </div>

      <div className="px-[var(--space-4)] pb-[var(--space-3)]">
        <div className="relative flex items-center">
          <MagnifyingGlass
            size={18}
            weight="regular"
            aria-hidden="true"
            className="absolute left-[var(--space-3)] text-[var(--color-text-tertiary)] pointer-events-none"
          />
          <input
            ref={searchRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('movePicker.searchPlaceholder')}
            aria-label={t('movePicker.searchPlaceholder')}
            className="w-full h-[var(--size-input)] pl-[var(--space-10)] pr-[var(--space-3)] rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-tertiary)] border border-[var(--color-border-control)] focus:outline-none focus:border-2 focus:border-[var(--color-focus-ring)]"
            style={{ font: 'var(--text-body)' }}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-[var(--space-2)] pb-[calc(var(--space-4)+env(safe-area-inset-bottom))]">
        <MoveToDestinationList
          target={target}
          filteredTree={filteredTree}
          rootLabel={rootLabel}
          showRootOption={showRootOption}
          isRootSelected={isRootSelected}
          hasAnyMatches={hasAnyMatches}
          onMoveTask={onMoveTask}
          onMoveList={onMoveList}
          onClose={onClose}
        />
      </div>
    </ModalDialog>
  );
}
