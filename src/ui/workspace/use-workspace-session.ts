import { useEffect, useMemo, useSyncExternalStore } from 'react';
import type { AppServices } from '../../application/index.ts';
import { createBrowserHashRouter } from './router.ts';
import {
  createWorkspaceSession,
  type WorkspaceSession,
  type WorkspaceState,
} from './workspace-session.ts';

const TIME_SENSITIVE_REFRESH_INTERVAL_MS = 30_000;

/**
 * Thin React adapter binding WorkspaceSession to React rendering and browser focus/interval lifecycle.
 */
export function useWorkspaceSession(services: AppServices): {
  readonly state: WorkspaceState;
  readonly session: WorkspaceSession;
} {
  const session = useMemo(
    () =>
      createWorkspaceSession({
        services,
        router: createBrowserHashRouter(),
      }),
    [services],
  );

  const state = useSyncExternalStore(session.subscribe, session.getState);

  useEffect(() => {
    const stop = session.start();
    let effectDisposed = false;
    let resumeQueued = false;
    let resumeInFlight: Promise<void> | null = null;

    const triggerResumeRefresh = () => {
      if (effectDisposed || resumeQueued || resumeInFlight !== null) {
        return;
      }
      resumeQueued = true;
      queueMicrotask(() => {
        resumeQueued = false;
        if (effectDisposed) return;
        const promise = session.refreshTimeSensitive().finally(() => {
          if (resumeInFlight === promise) {
            resumeInFlight = null;
          }
        });
        resumeInFlight = promise;
      });
    };

    const onFocus = () => {
      triggerResumeRefresh();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        triggerResumeRefresh();
      }
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibilityChange);
    const intervalId = window.setInterval(() => {
      void session.refreshTimeSensitive();
    }, TIME_SENSITIVE_REFRESH_INTERVAL_MS);

    return () => {
      effectDisposed = true;
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.clearInterval(intervalId);
      stop();
    };
  }, [session]);

  return { state, session };
}
