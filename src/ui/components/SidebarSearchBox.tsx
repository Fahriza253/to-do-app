import { MagnifyingGlass, X } from '@phosphor-icons/react';
import type React from 'react';
import { useMemo, useState } from 'react';
import { useI18n } from '../i18n/i18n.tsx';
import type { AppRoute } from '../routing/use-route.ts';
import { Tooltip } from './Tooltip.tsx';

/**
 * Search box at the top of SidebarNav (C-09, FR-SRC-01).
 */
export function SidebarSearchBox({
  searchQuery,
  routeKind,
  searchInputRef,
  onChangeQuery,
  onNavigateSearch,
  onCloseMobileOrTabletDrawers,
}: {
  readonly searchQuery: string;
  readonly routeKind: AppRoute['kind'];
  readonly searchInputRef: React.RefObject<HTMLInputElement | null>;
  readonly onChangeQuery: (query: string) => void;
  readonly onNavigateSearch: () => void;
  readonly onCloseMobileOrTabletDrawers: () => void;
}) {
  const { t } = useI18n();
  const [searchFocused, setSearchFocused] = useState(false);

  const isMac = useMemo(
    () =>
      typeof navigator !== 'undefined' &&
      /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent),
    [],
  );

  return (
    <div className="relative flex items-center">
      <MagnifyingGlass
        size={18}
        weight="regular"
        aria-hidden="true"
        className="absolute left-[var(--space-3)] text-[var(--color-text-tertiary)] pointer-events-none"
      />
      <input
        ref={searchInputRef}
        type="search"
        value={searchQuery}
        aria-label={t('nav.searchPlaceholder')}
        placeholder={t('nav.searchPlaceholder')}
        onFocus={() => setSearchFocused(true)}
        onBlur={() => setSearchFocused(false)}
        onChange={(e) => {
          const val = e.target.value;
          onChangeQuery(val);
          if (val.trim().length > 0 && routeKind !== 'search') {
            onNavigateSearch();
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            if (searchQuery.length > 0) {
              e.preventDefault();
              e.stopPropagation();
              onChangeQuery('');
            } else {
              e.currentTarget.blur();
            }
          } else if (e.key === 'Enter') {
            e.preventDefault();
            if (routeKind !== 'search') {
              onNavigateSearch();
            }
            onCloseMobileOrTabletDrawers();
          }
        }}
        className="w-full h-[var(--size-input)] pl-[var(--space-10)] pr-[var(--space-12)] rounded-[var(--radius-md)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-tertiary)] border border-[var(--color-border-control)] focus:outline-none focus:border-2 focus:border-[var(--color-focus-ring)]"
        style={{ font: 'var(--text-body)' }}
      />
      {searchQuery.length > 0 ? (
        <div className="absolute right-[var(--space-1)] flex items-center">
          <Tooltip label={t('search.clearSearch')}>
            <button
              type="button"
              onClick={() => {
                onChangeQuery('');
                searchInputRef.current?.focus();
              }}
              aria-label={t('search.clearSearch')}
              className="touch-target motion-press inline-flex items-center justify-center w-[var(--space-8)] h-[var(--space-8)] rounded-[var(--radius-sm)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] cursor-pointer"
            >
              <X size={16} weight="regular" aria-hidden="true" />
            </button>
          </Tooltip>
        </div>
      ) : (
        !searchFocused && (
          <kbd
            aria-hidden="true"
            className="hidden [@media(hover:hover)_and_(pointer:fine)]:lg:inline-flex items-center px-[var(--space-1)] py-[var(--space-0-5)] rounded-[var(--radius-sm)] bg-[var(--color-bg-hover)] text-[var(--color-text-tertiary)] absolute right-[var(--space-2)] pointer-events-none"
            style={{ font: 'var(--text-caption)' }}
          >
            {isMac ? t('nav.searchShortcutMac') : t('nav.searchShortcut')}
          </kbd>
        )
      )}
    </div>
  );
}
