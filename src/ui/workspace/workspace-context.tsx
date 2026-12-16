import type React from 'react';
import { createContext, useContext, useMemo } from 'react';
import type { MovePickerTarget } from '../components/MoveToPicker.tsx';
import type { DragPayload } from './drag-and-drop.ts';
import type { WorkspaceSession, WorkspaceState } from './workspace-session.ts';

export interface WorkspaceContextValue {
  readonly state: WorkspaceState;
  readonly session: WorkspaceSession;
  readonly dragging: DragPayload | null;
  readonly setDragging: (next: DragPayload | null) => void;
  readonly openMovePicker: (target: MovePickerTarget) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

/**
 * Scoped React context distributing WorkspaceSession, WorkspaceState, and cross-pane
 * drag/move-picker interactions across AppShell pane and container shells.
 */
export function WorkspaceProvider({
  state,
  session,
  dragging,
  setDragging,
  openMovePicker,
  children,
}: WorkspaceContextValue & { readonly children: React.ReactNode }) {
  const value = useMemo<WorkspaceContextValue>(
    () => ({
      state,
      session,
      dragging,
      setDragging,
      openMovePicker,
    }),
    [state, session, dragging, setDragging, openMovePicker],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace(): WorkspaceContextValue {
  const value = useContext(WorkspaceContext);
  if (!value) {
    throw new Error('useWorkspace must be used within a WorkspaceProvider');
  }
  return value;
}
