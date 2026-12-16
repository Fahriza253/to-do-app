import {
  CalendarBlank,
  CaretRight,
  House,
  List as ListIcon,
  MagnifyingGlass,
  Sun,
  WarningCircle,
} from '@phosphor-icons/react';
import type React from 'react';
import { useState } from 'react';
import type {
  ListViewData,
  SearchResultItem,
  TaskListItem,
  TodayViewData,
  UpcomingViewData,
} from '../../application/index.ts';
import { formatNumber, formatPluralCount, formatShortDate } from '../i18n/formatters.ts';
import { useI18n } from '../i18n/i18n.tsx';
import { EmptyState } from './EmptyState.tsx';
import { QuickAddInput } from './QuickAddInput.tsx';
import { WindowedList } from './WindowedList.tsx';

export type TaskRowRenderArgs = {
  readonly item: TaskListItem;
  readonly idx?: number;
  readonly totalCount?: number;
  readonly orderedTaskIds?: readonly string[];
  readonly canReorder: boolean;
  readonly showListName: boolean;
  readonly matchLabel?: string;
};

export function TaskListViewContent({
  routeKind,
  viewTitle,
  listViewData,
  onCreateTask,
  renderTaskRow,
}: {
  readonly routeKind: 'tasks' | 'list';
  readonly viewTitle: string;
  readonly listViewData: ListViewData;
  readonly onCreateTask: (title: string) => Promise<boolean>;
  readonly renderTaskRow: (args: TaskRowRenderArgs) => React.ReactNode;
}) {
  const { locale, t } = useI18n();
  const [completedExpanded, setCompletedExpanded] = useState(false);
  const { incomplete, completed } = listViewData;
  const isEmpty = incomplete.length === 0 && completed.length === 0;
  const incompleteIds = incomplete.map((item) => item.task.id);

  return (
    <>
      <QuickAddInput
        autoFocusOnMount={routeKind === 'tasks' && isEmpty}
        onCreateTask={onCreateTask}
      />

      {isEmpty ? (
        routeKind === 'list' ? (
          <EmptyState
            icon={<ListIcon size={32} weight="regular" />}
            tileColor="var(--color-tint-lavender)"
            iconColor="var(--color-primary-text)"
            title={t('empty.listTitle')}
            description={t('empty.listDescription')}
          />
        ) : (
          <EmptyState
            icon={<House size={32} weight="regular" />}
            tileColor="var(--color-tint-lavender)"
            iconColor="var(--color-primary-text)"
            title={t('empty.tasksTitle')}
            description={t('empty.tasksDescription')}
          />
        )
      ) : (
        <div className="space-y-[var(--space-4)] pb-[calc(var(--size-row)+var(--space-8))] md:pb-0">
          {incomplete.length > 0 && (
            <WindowedList
              as="ul"
              items={incomplete}
              ariaLabel={viewTitle}
              renderItem={(item, idx) =>
                renderTaskRow({
                  item,
                  idx,
                  totalCount: incomplete.length,
                  orderedTaskIds: incompleteIds,
                  canReorder: true,
                  showListName: false,
                })
              }
            />
          )}

          {completed.length > 0 && (
            <section aria-label={t('views.completed')}>
              <button
                type="button"
                aria-expanded={completedExpanded}
                onClick={() => setCompletedExpanded((prev) => !prev)}
                className="touch-target motion-press inline-flex items-center gap-[var(--space-2)] h-[var(--size-control)] px-[var(--space-3)] rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] border border-[var(--color-border-hairline)] hover:bg-[var(--color-bg-hover)] cursor-pointer"
              >
                <CaretRight
                  size={16}
                  weight="regular"
                  aria-hidden="true"
                  data-open={completedExpanded ? 'true' : 'false'}
                  className="motion-caret text-[var(--color-text-secondary)]"
                />
                <span
                  className="text-[var(--color-text-primary)]"
                  style={{ font: 'var(--text-body-medium)' }}
                >
                  {t('views.completed')}
                </span>
                <span
                  className="tabular-nums text-[var(--color-text-tertiary)]"
                  style={{ font: 'var(--text-caption-medium)' }}
                >
                  {formatNumber(completed.length, locale)}
                </span>
              </button>

              {completedExpanded && (
                <WindowedList
                  as="ul"
                  items={completed}
                  ariaLabel={t('views.completed')}
                  className={`${completed.length <= 100 ? 'motion-disclosure ' : ''}mt-[var(--space-2)] space-y-[var(--space-1)]`}
                  renderItem={(item) =>
                    renderTaskRow({
                      item,
                      canReorder: false,
                      showListName: false,
                    })
                  }
                />
              )}
            </section>
          )}
        </div>
      )}
    </>
  );
}

export function TodayViewContent({
  todayViewData,
  onCreateTask,
  renderTaskRow,
}: {
  readonly todayViewData: TodayViewData;
  readonly onCreateTask: (title: string) => Promise<boolean>;
  readonly renderTaskRow: (args: TaskRowRenderArgs) => React.ReactNode;
}) {
  const { locale, t } = useI18n();
  const { overdue, today } = todayViewData;
  const isEmpty = overdue.length === 0 && today.length === 0;

  return (
    <>
      <QuickAddInput autoFocusOnMount={false} onCreateTask={onCreateTask} />

      {isEmpty ? (
        <EmptyState
          icon={<Sun size={32} weight="regular" />}
          tileColor="var(--color-tint-yellow)"
          iconColor="var(--color-today-tile-icon)"
          title={t('empty.todayTitle')}
          description={t('empty.todayDescription')}
        />
      ) : (
        <div className="space-y-[var(--space-6)] pb-[calc(var(--size-row)+var(--space-8))] md:pb-0">
          {overdue.length > 0 && (
            <section aria-label={t('views.overdue')}>
              <div className="flex items-center gap-[var(--space-2)] mb-[var(--space-2)]">
                <WarningCircle
                  size={16}
                  weight="regular"
                  aria-hidden="true"
                  className="text-[var(--color-danger-text)]"
                />
                <h2
                  className="text-[var(--color-danger-text)]"
                  style={{ font: 'var(--text-body-medium)' }}
                >
                  {t('views.overdue')}
                </h2>
                <span
                  className="tabular-nums text-[var(--color-danger-text)]"
                  style={{ font: 'var(--text-caption-medium)' }}
                >
                  {formatNumber(overdue.length, locale)}
                </span>
              </div>
              <WindowedList
                as="ul"
                items={overdue}
                ariaLabel={t('views.overdue')}
                renderItem={(item) =>
                  renderTaskRow({
                    item,
                    canReorder: false,
                    showListName: true,
                  })
                }
              />
            </section>
          )}

          {today.length > 0 && (
            <section aria-label={t('views.todayTitle')}>
              <div className="flex items-center gap-[var(--space-2)] mb-[var(--space-2)]">
                <h2
                  className="text-[var(--color-text-primary)]"
                  style={{ font: 'var(--text-body-medium)' }}
                >
                  {t('views.todayTitle')}
                </h2>
                <span
                  className="tabular-nums text-[var(--color-text-tertiary)]"
                  style={{ font: 'var(--text-caption-medium)' }}
                >
                  {formatNumber(today.length, locale)}
                </span>
              </div>
              <WindowedList
                as="ul"
                items={today}
                ariaLabel={t('views.todayTitle')}
                renderItem={(item) =>
                  renderTaskRow({
                    item,
                    canReorder: false,
                    showListName: true,
                  })
                }
              />
            </section>
          )}
        </div>
      )}
    </>
  );
}

export function UpcomingViewContent({
  todayDate,
  upcomingViewData,
  onCreateTask,
  renderTaskRow,
}: {
  readonly todayDate: string;
  readonly upcomingViewData: UpcomingViewData;
  readonly onCreateTask: (title: string) => Promise<boolean>;
  readonly renderTaskRow: (args: TaskRowRenderArgs) => React.ReactNode;
}) {
  const { locale, t } = useI18n();
  const { groups } = upcomingViewData;

  return (
    <>
      <QuickAddInput autoFocusOnMount={false} onCreateTask={onCreateTask} />

      {groups.length === 0 ? (
        <EmptyState
          icon={<CalendarBlank size={32} weight="regular" />}
          tileColor="var(--color-tint-sky)"
          iconColor="var(--color-text-link)"
          title={t('empty.upcomingTitle')}
          description={t('empty.upcomingDescription')}
        />
      ) : (
        <div className="space-y-[var(--space-6)] pb-[calc(var(--size-row)+var(--space-8))] md:pb-0">
          {groups.map((group) => {
            const headingLabel = formatShortDate(group.date, locale, todayDate);
            return (
              <section key={group.date} aria-label={headingLabel}>
                <div className="flex items-center gap-[var(--space-2)] mb-[var(--space-2)]">
                  <h2
                    className="text-[var(--color-text-primary)]"
                    style={{ font: 'var(--text-body-medium)' }}
                  >
                    {headingLabel}
                  </h2>
                  <span
                    className="tabular-nums text-[var(--color-text-tertiary)]"
                    style={{ font: 'var(--text-caption-medium)' }}
                  >
                    {formatNumber(group.items.length, locale)}
                  </span>
                </div>
                <WindowedList
                  as="ul"
                  items={group.items}
                  ariaLabel={headingLabel}
                  renderItem={(item) =>
                    renderTaskRow({
                      item,
                      canReorder: false,
                      showListName: true,
                    })
                  }
                />
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}

export function SearchViewContent({
  searchQuery,
  searchResults,
  renderTaskRow,
}: {
  readonly searchQuery: string;
  readonly searchResults: readonly SearchResultItem[];
  readonly renderTaskRow: (args: TaskRowRenderArgs) => React.ReactNode;
}) {
  const { locale, t } = useI18n();
  const trimmed = searchQuery.trim();

  if (trimmed.length === 0) {
    return (
      <EmptyState
        icon={<MagnifyingGlass size={32} weight="regular" />}
        tileColor="var(--color-tint-gray)"
        iconColor="var(--color-text-secondary)"
        title={t('empty.searchIdleTitle')}
        description={t('empty.searchIdleDescription')}
      />
    );
  }

  if (searchResults.length === 0) {
    return (
      <EmptyState
        icon={<MagnifyingGlass size={32} weight="regular" />}
        tileColor="var(--color-tint-gray)"
        iconColor="var(--color-text-secondary)"
        title={t('empty.searchEmptyTitle', { query: trimmed })}
        description={t('empty.searchEmptyDescription')}
      />
    );
  }

  return (
    <div>
      <p
        className="mb-[var(--space-3)] text-[var(--color-text-secondary)] tabular-nums"
        style={{ font: 'var(--text-caption-medium)' }}
      >
        {formatPluralCount(
          locale,
          searchResults.length,
          'search.resultsOne',
          'search.resultsOther',
        )}
      </p>

      <WindowedList
        as="ul"
        items={searchResults}
        ariaLabel={t('views.searchTitle')}
        estimatedRowHeight={64}
        renderItem={(result) => {
          const matchedFieldsText = result.matchedIn
            .map((field) =>
              field === 'title'
                ? t('search.fieldTitle')
                : field === 'step'
                  ? t('search.fieldStep')
                  : t('search.fieldNote'),
            )
            .join(', ');

          return renderTaskRow({
            item: {
              task: result.task,
              steps: result.stepCount,
              listName: result.listName,
              isOverdue: result.isOverdue,
              isDueToday: result.isDueToday,
              reminderLocalDate: result.reminderLocalDate,
            },
            canReorder: false,
            showListName: true,
            matchLabel: t('search.matchedIn', { fields: matchedFieldsText }),
          });
        }}
      />
    </div>
  );
}
