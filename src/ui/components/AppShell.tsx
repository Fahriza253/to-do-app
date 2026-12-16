import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useI18n } from '../i18n/i18n.tsx';
import type { AppRoute } from '../routing/use-route.ts';
import type { DragPayload } from '../workspace/drag-and-drop.ts';
import { WorkspaceProvider } from '../workspace/workspace-context.tsx';
import type {
  WorkspaceSession,
  WorkspaceState,
} from '../workspace/workspace-session.ts';
import { MoveToPicker, type MovePickerTarget } from './MoveToPicker.tsx';
import { SidebarNav } from './SidebarNav.tsx';
import { Snackbar, type UndoSnackbarState } from './Snackbar.tsx';
import { TaskDetailPanel } from './TaskDetailPanel.tsx';
import { WorkspaceMainPane } from './WorkspaceMainPane.tsx';

/**
 * Responsive 3-pane App Shell (C-01 to C-08, PRODUCT.md section 8.1, design system section 5.3).
 * Coordinates responsive drawer state, cross-pane drag payload, and global shortcuts.
 */
export function AppShell({
  state,
  session,
  snackbar,
  announcement,
}: {
  readonly state: WorkspaceState;
  readonly session: WorkspaceSession;
  readonly snackbar: UndoSnackbarState | null;
  readonly announcement: string;
}) {
  const { t } = useI18n();
  const {
    bootstrap,
    schedulePresets,
    sidebarTree,
    selectedTaskDetail,
    route,
  } = state;

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarInstant, setSidebarInstant] = useState(true);
  const [moveTarget, setMoveTarget] = useState<MovePickerTarget | null>(null);
  const [dragging, setDragging] = useState<DragPayload | null>(null);

  const sidebarId = useId();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const sidebarToggleRef = useRef<HTMLButtonElement | null>(null);
  const pendingSearchFocusRef = useRef(false);

  const closeDrawers = useCallback((instant = false) => {
    setSidebarInstant(instant);
    setSidebarOpen(false);
  }, []);

  const dismissSidebar = useCallback((instant = false) => {
    setSidebarInstant(instant);
    setSidebarOpen(false);
    sidebarToggleRef.current?.focus();
  }, []);

  const toggleSidebar = useCallback(() => {
    setSidebarInstant(false);
    setSidebarOpen((prev) => !prev);
  }, []);

  useEffect(() => {
    if (sidebarOpen && pendingSearchFocusRef.current) {
      pendingSearchFocusRef.current = false;
      searchInputRef.current?.focus();
    }
  }, [sidebarOpen]);

  // Global keyboard shortcuts (PRODUCT.md section 8.4)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSidebarInstant(true);
        if (sidebarOpen) {
          searchInputRef.current?.focus();
        } else {
          pendingSearchFocusRef.current = true;
          setSidebarOpen(true);
        }
      } else if (e.key === 'Escape') {
        if (moveTarget) {
          setMoveTarget(null);
        } else if (sidebarOpen) {
          dismissSidebar(true);
        } else if (selectedTaskDetail) {
          session.tasks.select(null);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [moveTarget, sidebarOpen, selectedTaskDetail, session, dismissSidebar]);

  const handleSelectRoute = useCallback(
    (next: AppRoute) => {
      session.navigation.navigate(next);
      closeDrawers(false);
    },
    [session, closeDrawers],
  );

  const isTaskListRoute = route.kind === 'tasks' || route.kind === 'list';

  return (
    <WorkspaceProvider
      state={state}
      session={session}
      dragging={dragging}
      setDragging={setDragging}
      openMovePicker={setMoveTarget}
    >
      <div className="h-full w-full flex bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)] overflow-hidden">
        {/* Screen reader move announcements (DESIGN_SYSTEM.md C-02, 12.3) */}
        <div className="sr-only" aria-live="polite" role="status">
          {announcement}
        </div>

        {/* Tablet drawer scrim (768px - 1023px) */}
        <div
          data-open={sidebarOpen ? 'true' : 'false'}
          data-instant={sidebarInstant ? 'true' : 'false'}
          className="motion-drawer-scrim hidden md:block lg:hidden fixed inset-0 z-40 bg-[var(--color-bg-scrim)]"
          aria-hidden="true"
          onClick={() => dismissSidebar(false)}
        />

        {/* Single responsive sidebar nav across mobile, tablet, and desktop */}
        <nav
          id={sidebarId}
          aria-label={t('app.name')}
          data-open={sidebarOpen ? 'true' : 'false'}
          data-instant={sidebarInstant ? 'true' : 'false'}
          className="motion-drawer-left fixed inset-0 z-50 md:inset-y-0 md:left-0 md:right-auto md:w-[var(--size-sidebar)] md:shadow-[var(--shadow-dialog)] lg:shadow-none lg:static lg:z-auto lg:w-[var(--size-sidebar)] shrink-0 h-full border-r border-[var(--color-border-hairline)] bg-[var(--color-bg-sidebar)] overflow-hidden"
        >
          <div className="h-full">
            <SidebarNav
              onSelectRoute={handleSelectRoute}
              onCloseMobileOrTabletDrawers={() => dismissSidebar(false)}
              searchInputRef={searchInputRef}
            />
          </div>
        </nav>

        {/* Main Task Pane (C-03) */}
        <WorkspaceMainPane
          isSidebarOpen={sidebarOpen}
          sidebarId={sidebarId}
          sidebarToggleRef={sidebarToggleRef}
          onToggleSidebar={toggleSidebar}
        />

        {/* Single responsive Task Detail Panel across mobile, tablet, and desktop */}
        {selectedTaskDetail && bootstrap && schedulePresets && (
          <>
            <div
              className="motion-scrim hidden md:block lg:hidden fixed inset-0 z-30 bg-[var(--color-bg-scrim)]"
              aria-hidden="true"
              onClick={() => session.tasks.select(null)}
            />
            <div className="motion-detail-panel fixed inset-0 z-40 w-full md:left-auto md:w-[var(--size-detail)] lg:static lg:inset-auto lg:z-auto lg:shrink-0 h-full overflow-hidden bg-[var(--color-bg-surface)] md:shadow-[var(--shadow-dialog)] lg:shadow-none">
              <TaskDetailPanel key={selectedTaskDetail.task.id} />
            </div>
          </>
        )}

        {/* Move to picker modal/sheet (C-10) */}
        <MoveToPicker
          target={moveTarget}
          sidebarTree={sidebarTree}
          onMoveTask={(id, targetListId) => void session.tasks.move(id, targetListId)}
          onMoveList={(listId, targetGroupId) =>
            void session.containers.moveList(listId, targetGroupId)
          }
          onClose={() => setMoveTarget(null)}
        />

        {/* Undo Snackbar (C-12) */}
        <Snackbar
          snackbar={snackbar}
          hasMobileComposer={
            isTaskListRoute || route.kind === 'today' || route.kind === 'upcoming'
          }
          onDismiss={session.feedback.dismissSnackbar}
        />
      </div>
    </WorkspaceProvider>
  );
}
