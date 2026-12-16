import { formatHashRoute, parseHashRoute, type AppRoute } from '../routing/use-route.ts';

/**
 * Router port consumed by WorkspaceSession.
 * Two adapters justify this seam: browser hash routing in production and in-memory routing in tests.
 */
export interface WorkspaceRouter {
  getRoute(): AppRoute;
  navigate(next: AppRoute): void;
  subscribe(listener: (route: AppRoute) => void): () => void;
}

export function createInMemoryRouter(
  initialRoute: AppRoute = { kind: 'tasks' },
): WorkspaceRouter {
  let current = initialRoute;
  const listeners = new Set<(route: AppRoute) => void>();

  return {
    getRoute: () => current,
    navigate: (next) => {
      current = next;
      for (const listener of listeners) {
        listener(current);
      }
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export function createBrowserHashRouter(): WorkspaceRouter {
  const listeners = new Set<(route: AppRoute) => void>();

  const readCurrent = (): AppRoute =>
    parseHashRoute(typeof window !== 'undefined' ? window.location.hash : '');

  let current = readCurrent();

  const onHashChange = () => {
    current = readCurrent();
    for (const listener of listeners) {
      listener(current);
    }
  };

  let listening = false;
  const ensureWindowListener = () => {
    if (!listening && typeof window !== 'undefined') {
      window.addEventListener('hashchange', onHashChange);
      listening = true;
    }
  };
  const maybeCleanupWindowListener = () => {
    if (listening && listeners.size === 0 && typeof window !== 'undefined') {
      window.removeEventListener('hashchange', onHashChange);
      listening = false;
    }
  };

  return {
    getRoute: () => current,
    navigate: (next) => {
      const nextHash = formatHashRoute(next);
      if (typeof window !== 'undefined' && window.location.hash !== nextHash) {
        window.location.hash = nextHash;
      }
      current = next;
      for (const listener of listeners) {
        listener(current);
      }
    },
    subscribe: (listener) => {
      ensureWindowListener();
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        maybeCleanupWindowListener();
      };
    },
  };
}
