// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MovePickerTarget } from '../../src/ui/components/MoveToPicker.tsx';
import type { DragPayload } from '../../src/ui/workspace/drag-and-drop.ts';
import { createInMemoryRouter } from '../../src/ui/workspace/router.ts';
import {
  useWorkspace,
  WorkspaceProvider,
} from '../../src/ui/workspace/workspace-context.tsx';
import {
  createWorkspaceSession,
  type WorkspaceSession,
} from '../../src/ui/workspace/workspace-session.ts';
import { createTestServices } from '../fakes/test-app-services.ts';

function ConsumerProbe() {
  const { state, session, dragging, setDragging, openMovePicker } = useWorkspace();
  return (
    <div>
      <span data-testid="route-kind">{state.route.kind}</span>
      <span data-testid="dragging-id">{dragging ? dragging.id : 'none'}</span>
      <button
        type="button"
        onClick={() => setDragging({ kind: 'task', id: 'task-42' })}
      >
        Start drag
      </button>
      <button
        type="button"
        onClick={() =>
          openMovePicker({ kind: 'task', taskId: 'task-42', currentListId: null })
        }
      >
        Open move picker
      </button>
      <button type="button" onClick={() => session.navigation.navigate({ kind: 'today' })}>
        Go today
      </button>
    </div>
  );
}

function Harness({
  openMovePicker,
}: {
  readonly openMovePicker: (target: MovePickerTarget) => void;
}) {
  const [session] = useState<WorkspaceSession>(() => {
    const { services } = createTestServices();
    return createWorkspaceSession({
      services,
      router: createInMemoryRouter({ kind: 'tasks' }),
    });
  });
  const state = useSyncExternalStore(session.subscribe, session.getState);
  const [dragging, setDragging] = useState<DragPayload | null>(null);

  useEffect(() => session.start(), [session]);

  return (
    <WorkspaceProvider
      state={state}
      session={session}
      dragging={dragging}
      setDragging={setDragging}
      openMovePicker={openMovePicker}
    >
      <ConsumerProbe />
    </WorkspaceProvider>
  );
}

describe('ui/WorkspaceProvider & useWorkspace', () => {
  afterEach(() => {
    cleanup();
  });

  it('throws a clear error when useWorkspace is called outside WorkspaceProvider', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      expect(() => render(<ConsumerProbe />)).toThrow(
        'useWorkspace must be used within a WorkspaceProvider',
      );
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('provides state, session, dragging updates, and openMovePicker across descendants', async () => {
    const openMovePicker = vi.fn();
    render(<Harness openMovePicker={openMovePicker} />);

    expect(screen.getByTestId('route-kind').textContent).toBe('tasks');
    expect(screen.getByTestId('dragging-id').textContent).toBe('none');

    fireEvent.click(screen.getByRole('button', { name: 'Start drag' }));
    expect(screen.getByTestId('dragging-id').textContent).toBe('task-42');

    fireEvent.click(screen.getByRole('button', { name: 'Open move picker' }));
    expect(openMovePicker).toHaveBeenCalledWith({
      kind: 'task',
      taskId: 'task-42',
      currentListId: null,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Go today' }));
    await waitFor(() => {
      expect(screen.getByTestId('route-kind').textContent).toBe('today');
    });
  });
});
