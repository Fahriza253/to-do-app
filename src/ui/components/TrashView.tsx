import {
  ArrowCounterClockwise,
  CheckCircle,
  FolderSimple,
  List as ListIcon,
  Trash,
} from '@phosphor-icons/react';
import { useState } from 'react';
import type { TrashEntry } from '../../application/index.ts';
import { formatMonthDay, formatPluralCount } from '../i18n/formatters.ts';
import { useI18n } from '../i18n/i18n.tsx';
import { ActionMenu, type ActionMenuItem } from './ActionMenu.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import { EmptyState } from './EmptyState.tsx';
import { Tooltip } from './Tooltip.tsx';

/**
 * Trash view displaying soft-deleted groups, lists, and tasks (FR-TRS-01..04, DESIGN_SYSTEM.md C-15).
 * Cascades deleted together appear as a single parent entry with child counts.
 */
export function TrashView({
  entries,
  onRestore,
  onDeleteForever,
  onEmptyTrash,
}: {
  readonly entries: readonly TrashEntry[];
  readonly onRestore: (entry: TrashEntry) => void;
  readonly onDeleteForever: (entry: TrashEntry) => void;
  readonly onEmptyTrash: () => void;
}) {
  const { locale, t } = useI18n();
  const [confirmDeleteEntry, setConfirmDeleteEntry] = useState<TrashEntry | null>(null);
  const [confirmEmptyOpen, setConfirmEmptyOpen] = useState(false);

  if (entries.length === 0) {
    return (
      <EmptyState
        icon={<Trash size={32} weight="regular" />}
        tileColor="var(--color-tint-gray)"
        iconColor="var(--color-text-secondary)"
        title={t('empty.trashTitle')}
        description={t('empty.trashDescription')}
      />
    );
  }

  return (
    <div className="space-y-[var(--space-4)]">
      {/* Toolbar with Empty trash (C-15) */}
      <div className="flex items-center justify-between gap-[var(--space-3)]">
        <p
          className="text-[var(--color-text-secondary)]"
          style={{ font: 'var(--text-caption)' }}
        >
          {t('empty.trashDescription')}
        </p>

        <button
          type="button"
          onClick={() => setConfirmEmptyOpen(true)}
          className="touch-target motion-press inline-flex items-center gap-[var(--space-2)] h-[var(--size-control)] px-[var(--space-4)] rounded-[var(--radius-md)] border border-[var(--color-border-control)] bg-transparent text-[var(--color-danger-text)] hover:bg-[var(--color-danger-subtle)] whitespace-nowrap shrink-0 cursor-pointer"
          style={{ font: 'var(--text-button)' }}
        >
          <span>Deleta All</span>
        </button>
      </div>

      {/* Trash entry list (C-15) */}
      <ul aria-label={t('views.trashTitle')} className="space-y-[var(--space-1)] list-none m-0 p-0">
        {entries.map((entry) => {
          const formattedDate = formatMonthDay(entry.deletedAt, locale);
          const deletedLabel = t('trash.deletedOn', { date: formattedDate });

          let cascadeSummary: string | null = null;
          if (entry.childListCount > 0 && entry.childTaskCount > 0) {
            cascadeSummary = t('trash.cascadeListsAndTasks', {
              lists: formatPluralCount(
                locale,
                entry.childListCount,
                'plurals.listOne',
                'plurals.listOther',
              ),
              tasks: formatPluralCount(
                locale,
                entry.childTaskCount,
                'plurals.taskOne',
                'plurals.taskOther',
              ),
            });
          } else if (entry.childListCount > 0) {
            cascadeSummary = formatPluralCount(
              locale,
              entry.childListCount,
              'plurals.listOne',
              'plurals.listOther',
            );
          } else if (entry.childTaskCount > 0) {
            cascadeSummary = formatPluralCount(
              locale,
              entry.childTaskCount,
              'plurals.taskOne',
              'plurals.taskOther',
            );
          }

          const icon =
            entry.kind === 'group' ? (
              <FolderSimple
                size={20}
                weight="regular"
                aria-hidden="true"
                className="text-[var(--color-text-secondary)] shrink-0"
              />
            ) : entry.kind === 'list' ? (
              <ListIcon
                size={20}
                weight="regular"
                aria-hidden="true"
                className="text-[var(--color-text-secondary)] shrink-0"
              />
            ) : (
              <CheckCircle
                size={20}
                weight="regular"
                aria-hidden="true"
                className="text-[var(--color-text-secondary)] shrink-0"
              />
            );

          const mobileMenuItems: ActionMenuItem[] = [
            {
              id: 'restore',
              label: t('trash.restore'),
              icon: <ArrowCounterClockwise size={18} weight="regular" />,
              onSelect: () => onRestore(entry),
            },
            {
              id: 'delete-forever',
              label: t('trash.deleteForever'),
              icon: <Trash size={18} weight="regular" />,
              danger: true,
              dividerBefore: true,
              onSelect: () => setConfirmDeleteEntry(entry),
            },
          ];

          return (
            <li
              key={`${entry.kind}:${entry.id}`}
              className="flex items-center gap-[var(--space-3)] min-h-[var(--size-row)] px-[var(--space-3)] py-[var(--space-2)] rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] border border-[var(--color-border-hairline)]"
            >
              {icon}

              <div className="flex-1 min-w-0">
                <div
                  className="truncate text-[var(--color-text-primary)]"
                  style={{ font: 'var(--text-body)' }}
                >
                  {entry.name}
                </div>
                <div
                  className="mt-[var(--space-0-5)] flex flex-wrap items-center gap-x-[var(--space-3)] gap-y-[var(--space-0-5)] text-[var(--color-text-secondary)] tabular-nums"
                  style={{ font: 'var(--text-caption)' }}
                >
                  <span>{deletedLabel}</span>
                  {cascadeSummary && <span>{cascadeSummary}</span>}
                </div>
              </div>

              {/* Desktop & tablet inline actions */}
              <div className="hidden md:flex items-center gap-[var(--space-2)] shrink-0">
                <Tooltip label={t('trash.restore')}>
                  <button
                    type="button"
                    aria-label={t('trash.restore')}
                    onClick={() => onRestore(entry)}
                    className="touch-target motion-press inline-flex items-center justify-center w-[var(--space-8)] h-[var(--space-8)] rounded-[var(--radius-md)] border border-[var(--color-border-control)] bg-transparent text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] cursor-pointer"
                  >
                    <ArrowCounterClockwise size={16} weight="regular" aria-hidden="true" />
                  </button>
                </Tooltip>

                <Tooltip label={t('trash.deleteForever')}>
                  <button
                    type="button"
                    aria-label={t('trash.deleteForever')}
                    onClick={() => setConfirmDeleteEntry(entry)}
                    className="touch-target motion-press inline-flex items-center justify-center w-[var(--space-8)] h-[var(--space-8)] rounded-[var(--radius-md)] border border-[var(--color-border-control)] bg-transparent text-[var(--color-danger-text)] hover:bg-[var(--color-danger-subtle)] cursor-pointer"
                  >
                    <Trash size={16} weight="regular" aria-hidden="true" />
                  </button>
                </Tooltip>
              </div>

              {/* Narrow width overflow menu (C-15) */}
              <div className="md:hidden shrink-0">
                <ActionMenu
                  ariaLabel={t('trash.moreActions', { name: entry.name })}
                  items={mobileMenuItems}
                />
              </div>
            </li>
          );
        })}
      </ul>

      {/* Single Delete forever confirmation (C-14) */}
      <ConfirmDialog
        open={confirmDeleteEntry !== null}
        title={t('trash.deleteForeverTitle')}
        body={t('trash.deleteForeverBody')}
        confirmLabel={t('trash.deleteForever')}
        cancelLabel={t('app.cancel')}
        confirmTone="danger"
        initialFocus="cancel"
        onConfirm={() => {
          if (confirmDeleteEntry) {
            onDeleteForever(confirmDeleteEntry);
          }
          setConfirmDeleteEntry(null);
        }}
        onCancel={() => setConfirmDeleteEntry(null)}
      />

      {/* Empty trash confirmation (C-14) */}
      <ConfirmDialog
        open={confirmEmptyOpen}
        title={t('trash.emptyTrashTitle')}
        body={t('trash.emptyTrashBody')}
        confirmLabel={t('trash.emptyTrash')}
        cancelLabel={t('app.cancel')}
        confirmTone="danger"
        initialFocus="cancel"
        onConfirm={() => {
          onEmptyTrash();
          setConfirmEmptyOpen(false);
        }}
        onCancel={() => setConfirmEmptyOpen(false)}
      />
    </div>
  );
}
