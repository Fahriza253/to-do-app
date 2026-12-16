// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App.tsx';
import { createTestServices } from '../fakes/test-app-services.ts';

vi.mock('virtual:pwa-register', () => ({
  registerSW: () => async () => {},
}));

function installLayoutRects(tree: HTMLElement): void {
  const scrollContainer = tree.parentElement as HTMLElement;
  scrollContainer.getBoundingClientRect = () =>
    ({
      left: 0,
      right: 260,
      top: 0,
      bottom: 420,
      width: 260,
      height: 420,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    }) as DOMRect;

  const rows = Array.from(tree.querySelectorAll<HTMLElement>('[data-sidebar-drop-row]'));
  rows.forEach((row, index) => {
    const top = index * 40;
    const bottom = top + 40;
    row.getBoundingClientRect = () =>
      ({
        left: 8,
        right: 252,
        top,
        bottom,
        width: 244,
        height: 40,
        x: 8,
        y: top,
        toJSON: () => ({}),
      }) as DOMRect;
  });
}

function getTreeOrderLabels(tree: HTMLElement): string[] {
  const rows = Array.from(tree.querySelectorAll<HTMLElement>('[data-sidebar-drop-row]'));
  return rows.map((row) => row.dataset.sidebarDropKind + ':' + (row.textContent ?? '').trim());
}

describe('ui/sidebar pointer drag reorder and grouping', () => {
  beforeEach(() => {
    window.location.hash = '#/tasks';
    localStorage.clear();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => true,
      }),
    });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('reorders ungrouped lists when dropped onto bottom edge and creates floating overlay', async () => {
    const { services } = createTestServices();
    await services.createList({ name: 'Alpha' });
    await services.createList({ name: 'Beta' });
    await services.createList({ name: 'Gamma' });

    render(<App services={services} />);
    const tree = await screen.findByRole('tree', { name: 'Lists' });
    installLayoutRects(tree);

    const alphaRow = tree.querySelectorAll<HTMLElement>('[data-sidebar-drop-row]')[0]!;

    fireEvent.pointerDown(alphaRow, { pointerId: 1, button: 0, clientX: 50, clientY: 20 });
    fireEvent.pointerMove(window, { pointerId: 1, clientX: 50, clientY: 75 });

    const overlay = await screen.findByTestId('sidebar-drag-overlay');
    expect(overlay.textContent).toContain('Alpha');
    expect(screen.queryByText('Group')).toBeNull();

    fireEvent.pointerUp(window, { pointerId: 1, clientX: 50, clientY: 75 });

    await waitFor(() => {
      expect(screen.queryByTestId('sidebar-drag-overlay')).toBeNull();
      const rows = Array.from(tree.querySelectorAll<HTMLElement>('[data-sidebar-drop-row]'));
      expect(rows.map((r) => r.dataset.sidebarDropKind)).toEqual([
        'root-list',
        'root-list',
        'root-list',
      ]);
      expect(rows[0]!.textContent).toContain('Beta');
      expect(rows[1]!.textContent).toContain('Alpha');
      expect(rows[2]!.textContent).toContain('Gamma');
    });
  });

  it('groups two ungrouped lists when dropped onto center zone with Group cue', async () => {
    const { services } = createTestServices();
    await services.createList({ name: 'Alpha' });
    await services.createList({ name: 'Beta' });

    render(<App services={services} />);
    const tree = await screen.findByRole('tree', { name: 'Lists' });
    installLayoutRects(tree);

    const alphaRow = tree.querySelectorAll<HTMLElement>('[data-sidebar-drop-row]')[0]!;

    fireEvent.pointerDown(alphaRow, { pointerId: 2, button: 0, clientX: 50, clientY: 20 });
    fireEvent.pointerMove(window, { pointerId: 2, clientX: 50, clientY: 60 });

    expect(await within(tree).findByText('Group')).toBeTruthy();

    fireEvent.pointerUp(window, { pointerId: 2, clientX: 50, clientY: 60 });

    await waitFor(() => {
      const groupRow = tree.querySelector<HTMLElement>('[data-sidebar-drop-kind="group"]');
      expect(groupRow).not.toBeNull();
      const children = tree.querySelectorAll<HTMLElement>('[data-sidebar-drop-kind="child-list"]');
      expect(children.length).toBe(2);
    });
  });

  it('moves an ungrouped list into a group and un-nests a child list back to root-end', async () => {
    const { services } = createTestServices();
    const gRes = await services.createGroup({ name: 'Work' });
    expect(gRes.ok).toBe(true);
    if (!gRes.ok) return;
    await services.createList({ name: 'Sprint', groupId: gRes.value.id });
    await services.createList({ name: 'Loose' });

    render(<App services={services} />);
    const tree = await screen.findByRole('tree', { name: 'Lists' });
    installLayoutRects(tree);

    // Rows: [0] group Work (0..40), [1] child Sprint (40..80), [2] root-list Loose (80..120)
    const looseRow = tree.querySelectorAll<HTMLElement>('[data-sidebar-drop-row]')[2]!;

    fireEvent.pointerDown(looseRow, { pointerId: 3, button: 0, clientX: 60, clientY: 100 });
    fireEvent.pointerMove(window, { pointerId: 3, clientX: 60, clientY: 20 });

    expect(await within(tree).findByText('Move in')).toBeTruthy();

    fireEvent.pointerUp(window, { pointerId: 3, clientX: 60, clientY: 20 });

    await waitFor(() => {
      const children = tree.querySelectorAll<HTMLElement>('[data-sidebar-drop-kind="child-list"]');
      expect(children.length).toBe(2);
    });

    installLayoutRects(tree);
    // Now drag Sprint ([1]) past last row down to root-end (clientY: 240)
    const sprintRow = tree.querySelectorAll<HTMLElement>('[data-sidebar-drop-row]')[1]!;
    fireEvent.pointerDown(sprintRow, { pointerId: 4, button: 0, clientX: 60, clientY: 60 });
    fireEvent.pointerMove(window, { pointerId: 4, clientX: 60, clientY: 240 });
    fireEvent.pointerUp(window, { pointerId: 4, clientX: 60, clientY: 240 });

    await waitFor(() => {
      const rootLists = tree.querySelectorAll<HTMLElement>('[data-sidebar-drop-kind="root-list"]');
      expect(rootLists.length).toBe(1);
      expect(rootLists[0]!.textContent).toContain('Sprint');
    });
  });

  it('reorders groups relative to one another and cancels cleanly on Escape', async () => {
    const { services } = createTestServices();
    await services.createGroup({ name: 'FirstGroup' });
    await services.createGroup({ name: 'SecondGroup' });

    render(<App services={services} />);
    const tree = await screen.findByRole('tree', { name: 'Lists' });
    installLayoutRects(tree);

    // First try drag and cancel with Escape
    const firstGroupRow = tree.querySelectorAll<HTMLElement>('[data-sidebar-drop-row]')[0]!;
    fireEvent.pointerDown(firstGroupRow, { pointerId: 5, button: 0, clientX: 60, clientY: 20 });
    fireEvent.pointerMove(window, { pointerId: 5, clientX: 60, clientY: 75 });
    expect(await screen.findByTestId('sidebar-drag-overlay')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('sidebar-drag-overlay')).toBeNull();
    fireEvent.pointerUp(window, { pointerId: 5, clientX: 60, clientY: 75 });

    // Order should be unchanged after Escape cancel
    expect(getTreeOrderLabels(tree)[0]).toContain('FirstGroup');

    // Now complete the drag past SecondGroup bottom edge
    fireEvent.pointerDown(firstGroupRow, { pointerId: 6, button: 0, clientX: 60, clientY: 20 });
    fireEvent.pointerMove(window, { pointerId: 6, clientX: 60, clientY: 75 });
    fireEvent.pointerUp(window, { pointerId: 6, clientX: 60, clientY: 75 });

    await waitFor(() => {
      const labels = getTreeOrderLabels(tree);
      expect(labels[0]).toContain('SecondGroup');
      expect(labels[1]).toContain('FirstGroup');
    });
  });

  it('auto-expands a collapsed group after hovering over it during drag', async () => {
    const { services } = createTestServices();
    const gRes = await services.createGroup({ name: 'CollapsedGrp' });
    expect(gRes.ok).toBe(true);
    if (!gRes.ok) return;
    await services.createList({ name: 'HiddenChild', groupId: gRes.value.id });
    await services.createList({ name: 'Mover' });

    localStorage.setItem('todo-app-collapsed-groups', JSON.stringify([gRes.value.id]));

    render(<App services={services} />);
    const tree = await screen.findByRole('tree', { name: 'Lists' });
    expect(within(tree).queryByText('HiddenChild')).toBeNull();

    installLayoutRects(tree);
    vi.useFakeTimers();

    const moverRow = tree.querySelectorAll<HTMLElement>('[data-sidebar-drop-row]')[1]!;
    fireEvent.pointerDown(moverRow, { pointerId: 7, button: 0, clientX: 60, clientY: 60 });
    fireEvent.pointerMove(window, { pointerId: 7, clientX: 60, clientY: 20 });

    await act(async () => {
      vi.advanceTimersByTime(460);
    });
    vi.useRealTimers();

    expect(within(tree).getByText('HiddenChild')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.pointerUp(window, { pointerId: 7, clientX: 60, clientY: 20 });
  });
});
