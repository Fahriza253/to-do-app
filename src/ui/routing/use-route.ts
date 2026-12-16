import { useCallback, useEffect, useState } from 'react';

/**
 * Hash-based offline-safe view routing (M2).
 * Ref: PRODUCT.md Section 10.7 (M2), NFR-OFF-01.
 */
export type AppRoute =
  | { readonly kind: 'tasks' }
  | { readonly kind: 'today' }
  | { readonly kind: 'upcoming' }
  | { readonly kind: 'trash' }
  | { readonly kind: 'settings' }
  | { readonly kind: 'search' }
  | { readonly kind: 'list'; readonly listId: string };

export function parseHashRoute(hash: string): AppRoute {
  const cleaned = hash.replace(/^#\/?/, '');
  if (cleaned === '' || cleaned === 'tasks') return { kind: 'tasks' };
  if (cleaned === 'today') return { kind: 'today' };
  if (cleaned === 'upcoming') return { kind: 'upcoming' };
  if (cleaned === 'trash') return { kind: 'trash' };
  if (cleaned === 'settings') return { kind: 'settings' };
  if (cleaned === 'search') return { kind: 'search' };
  if (cleaned.startsWith('list/')) {
    const listId = decodeURIComponent(cleaned.slice('list/'.length));
    if (listId.length > 0) {
      return { kind: 'list', listId };
    }
  }
  return { kind: 'tasks' };
}

export function formatHashRoute(route: AppRoute): string {
  switch (route.kind) {
    case 'tasks':
      return '#/tasks';
    case 'today':
      return '#/today';
    case 'upcoming':
      return '#/upcoming';
    case 'trash':
      return '#/trash';
    case 'settings':
      return '#/settings';
    case 'search':
      return '#/search';
    case 'list':
      return `#/list/${encodeURIComponent(route.listId)}`;
  }
}

export function useRoute(): {
  readonly route: AppRoute;
  readonly navigate: (next: AppRoute) => void;
} {
  const [route, setRoute] = useState<AppRoute>(() =>
    parseHashRoute(typeof window !== 'undefined' ? window.location.hash : ''),
  );

  useEffect(() => {
    const onHashChange = () => {
      setRoute(parseHashRoute(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    const nextHash = formatHashRoute(next);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    setRoute(next);
  }, []);

  return { route, navigate };
}
