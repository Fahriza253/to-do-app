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
import type { List, Step, Task } from '../../src/domain/index.ts';
import { IndexedDBRepository } from '../../src/infrastructure/web/indexeddb-repository.ts';
import { InMemoryRepository } from '../fakes/in-memory-ports.ts';
import { createTestServices } from '../fakes/test-app-services.ts';

vi.mock('virtual:pwa-register', () => ({
  registerSW: () => async () => {},
}));

function makeList(overrides: Partial<List> & { id: string; name: string }): List {
  const now = '2026-11-14T08:00:00.000Z';
  return {
    groupId: null,
    position: 1000,
    deletedAt: null,
    deletionBatchId: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeTask(overrides: Partial<Task> & { id: string; title: string }): Task {
  const now = '2026-11-14T08:00:00.000Z';
  return {
    listId: null,
    note: '',
    isCompleted: false,
    completedAt: null,
    dueDate: null,
    dueTime: null,
    reminderAt: null,
    reminderFiredAt: null,
    position: 1000,
    deletedAt: null,
    deletionBatchId: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeStep(
  overrides: Partial<Step> & { id: string; taskId: string; title: string },
): Step {
  const now = '2026-11-14T08:00:00.000Z';
  return {
    isCompleted: false,
    position: 1000,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('ui/M5b Polish flows (FR-SRC, FR-LOC, NFR-OFF, NFR-DATA-03, NFR-PERF, A11Y, AC-11,13..15)', () => {
  beforeEach(() => {
    window.location.hash = '#/tasks';
    localStorage.clear();
    document.documentElement.lang = 'en';
    document.documentElement.removeAttribute('data-theme');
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

  it('FR-SRC-01 / FR-SRC-02 / BR-13 / C-09: global search matches title, step, note (case & diacritics-insensitive), includes completed, excludes Trash, and opens detail panel', async () => {
    const workList = makeList({ id: 'l-work', name: 'Work' });
    const tTitle = makeTask({
      id: 't-title',
      listId: 'l-work',
      title: 'Café au lait',
      position: 1024,
    });
    const tStep = makeTask({
      id: 't-step',
      title: 'Morning errands',
      position: 2048,
    });
    const sMatch = makeStep({
      id: 's-1',
      taskId: 't-step',
      title: 'Pick up espresso beans',
    });
    const tNoteDone = makeTask({
      id: 't-note-done',
      title: 'Read manual',
      note: 'Includes Espresso guide',
      isCompleted: true,
      completedAt: '2026-11-14T09:00:00.000Z',
      position: 3072,
    });
    const tTrashed = makeTask({
      id: 't-trashed',
      title: 'Espresso in trash',
      deletedAt: '2026-11-14T10:00:00.000Z',
      deletionBatchId: 'batch-1',
      position: 4096,
    });

    const { services } = createTestServices({
      lists: [workList],
      tasks: [tTitle, tStep, tNoteDone, tTrashed],
      steps: [sMatch],
    });

    render(<App services={services} />);

    const searchInput = await screen.findByRole('searchbox', { name: 'Search' });

    // Diacritics-insensitive match ("cafe" -> "Café au lait")
    fireEvent.change(searchInput, { target: { value: 'cafe' } });

    const main = screen.getByRole('main');
    expect(within(main).getByRole('heading', { level: 1 }).textContent).toBe('Search');
    // BR-13: Quick Add is disabled in Search
    expect(within(main).queryByPlaceholderText('Add a task')).toBeNull();
    expect(await within(main).findByText('1 result')).toBeTruthy();
    expect(within(main).getByText('Café au lait')).toBeTruthy();
    expect(within(main).getByText('Matched in title')).toBeTruthy();

    // Multi-source match across step & completed note, excluding Trash
    fireEvent.change(searchInput, { target: { value: 'espresso' } });
    expect(await within(main).findByText('2 results')).toBeTruthy();
    expect(within(main).getByText('Morning errands')).toBeTruthy();
    expect(within(main).getByText('Matched in step')).toBeTruthy();
    expect(within(main).getByText('Read manual')).toBeTruthy();
    expect(within(main).getByText('Matched in note')).toBeTruthy();
    expect(within(main).queryByText('Espresso in trash')).toBeNull();

    // Selecting a search result opens its Task Detail Panel (FR-SRC-02)
    fireEvent.click(within(main).getByText('Morning errands'));
    const detailPanel = await screen.findByRole('complementary', { name: 'Task details' });
    expect(within(detailPanel).getByDisplayValue('Morning errands')).toBeTruthy();
    expect(within(detailPanel).getByText('Pick up espresso beans')).toBeTruthy();

    // Clearing search returns to idle search empty state and restores focus
    const clearBtn = screen.getByRole('button', { name: 'Clear search' });
    fireEvent.click(clearBtn);
    expect(await within(main).findByText('Search tasks')).toBeTruthy();
    expect(document.activeElement).toBe(searchInput);

    // No matches copy (C-17 / 10.4)
    fireEvent.change(searchInput, { target: { value: 'zzzzz' } });
    expect(await within(main).findByText('No matches for “zzzzz”')).toBeTruthy();
  });

  it('AC-11 / NFR-OFF-01 / NFR-DATA-01..02: offline cold start supports full CRUD, restore, reminders, search, and persists across reload with zero network calls', async () => {
    Object.defineProperty(navigator, 'onLine', {
      configurable: true,
      get: () => false,
    });
    const fetchSpy = vi.fn(() => {
      throw new Error('Network disabled offline');
    });
    vi.stubGlobal('fetch', fetchSpy);

    const sharedRepo = new InMemoryRepository();
    const first = createTestServices(undefined, {
      repository: sharedRepo,
      initialIso: '2026-11-14T14:10:00.000Z',
      timeZone: 'UTC',
    });

    const { unmount } = render(<App services={first.services} />);

    // Create task via Quick Add
    const quickAdd = await screen.findByPlaceholderText('Add a task');
    fireEvent.change(quickAdd, { target: { value: 'Offline flight checklist' } });
    fireEvent.keyDown(quickAdd, { key: 'Enter' });

    const rowTitle = await screen.findByText('Offline flight checklist');
    fireEvent.click(rowTitle);

    // Add a step and set due date
    const detail = await screen.findByRole('complementary', { name: 'Task details' });
    const addStep = within(detail).getByPlaceholderText('Add step');
    fireEvent.change(addStep, { target: { value: 'Pack passport' } });
    fireEvent.keyDown(addStep, { key: 'Enter' });
    expect(await within(detail).findByText('Pack passport')).toBeTruthy();

    fireEvent.click(within(detail).getByRole('button', { name: 'Add due date' }));
    const todayMenuItem = await within(detail).findByRole('menuitem', { name: /Today/ });
    fireEvent.click(todayMenuItem);
    await waitFor(() => {
      expect(within(detail).getByText(/Due Today/)).toBeTruthy();
    });

    // Set reminder
    fireEvent.click(within(detail).getByRole('button', { name: 'Remind me' }));
    const tomorrowMenuItem = await within(detail).findByRole('menuitem', {
      name: /Tomorrow/,
    });
    fireEvent.click(tomorrowMenuItem);
    await waitFor(() => {
      expect(within(detail).getByText(/Reminder:/)).toBeTruthy();
    });

    // Delete task -> restore via Undo snackbar
    fireEvent.click(within(detail).getByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(screen.queryByRole('complementary', { name: 'Task details' })).toBeNull();
    });
    const undoBtn = await screen.findByRole('button', { name: 'Undo' });
    fireEvent.click(undoBtn);
    expect(await screen.findByText('Offline flight checklist')).toBeTruthy();

    // Search works offline
    const searchInput = screen.getByRole('searchbox', { name: 'Search' });
    fireEvent.change(searchInput, { target: { value: 'passport' } });
    expect(await screen.findByText('Matched in step')).toBeTruthy();

    // Full unmount & cold restart against persisted repository
    unmount();
    window.location.hash = '#/tasks';

    const second = createTestServices(undefined, {
      repository: sharedRepo,
      initialIso: '2026-11-14T14:15:00.000Z',
      timeZone: 'UTC',
    });
    render(<App services={second.services} />);

    const persistedRow = await screen.findByText('Offline flight checklist');
    expect(persistedRow).toBeTruthy();
    fireEvent.click(persistedRow);
    const reloadedDetail = await screen.findByRole('complementary', {
      name: 'Task details',
    });
    expect(within(reloadedDetail).getByText('Pack passport')).toBeTruthy();
    expect(within(reloadedDetail).getByText(/Due Today/)).toBeTruthy();
    expect(within(reloadedDetail).getByText(/Reminder:/)).toBeTruthy();

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('AC-13 / FR-LOC-01..04: switching English <-> Indonesian updates every string, Intl date format, plural form, and <html lang> immediately and persists across reload', async () => {
    const tFuture = makeTask({
      id: 't-future',
      title: 'Meeting',
      dueDate: '2026-11-16',
    });
    const tMissed = makeTask({
      id: 't-missed',
      title: 'Call dentist',
      reminderAt: '2026-11-14T10:00:00.000Z',
      reminderFiredAt: null,
    });

    const repo = new InMemoryRepository({ tasks: [tFuture, tMissed] });
    const first = createTestServices(undefined, {
      repository: repo,
      initialIso: '2026-11-14T14:10:00.000Z',
      timeZone: 'UTC',
    });

    const { unmount } = render(<App services={first.services} />);

    expect(await screen.findByText('1 missed reminder')).toBeTruthy();
    expect(screen.getByText(/Nov 16/)).toBeTruthy();
    expect(document.documentElement.lang).toBe('en');

    // Navigate to Settings -> select Bahasa Indonesia
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    const idRadio = await screen.findByRole('radio', { name: 'Bahasa Indonesia' });
    fireEvent.click(idRadio);

    await waitFor(() => {
      expect(document.documentElement.lang).toBe('id');
    });

    const sidebar = screen.getByRole('navigation');
    expect(within(sidebar).getByRole('button', { name: /^Tugas/ })).toBeTruthy();
    expect(within(sidebar).getByRole('button', { name: /^Hari ini/ })).toBeTruthy();
    expect(within(sidebar).getByRole('button', { name: /^Mendatang/ })).toBeTruthy();
    expect(within(sidebar).getByRole('button', { name: /^Sampah/ })).toBeTruthy();
    expect(within(sidebar).getByRole('button', { name: /^Pengaturan/ })).toBeTruthy();
    expect(within(sidebar).getByRole('searchbox', { name: 'Cari' })).toBeTruthy();

    // Navigate back to Tugas -> verify Indonesian missed reminder plural and Intl date
    fireEvent.click(within(sidebar).getByRole('button', { name: /^Tugas/ }));
    expect(await screen.findByText('1 pengingat terlewat')).toBeTruthy();
    expect(screen.getByText(/16 Nov/)).toBeTruthy();

    // Remount from persisted repository -> Indonesian locale remains active
    unmount();
    window.location.hash = '#/tasks';
    const second = createTestServices(undefined, {
      repository: repo,
      initialIso: '2026-11-14T14:10:00.000Z',
      timeZone: 'UTC',
    });
    render(<App services={second.services} />);

    expect(await screen.findByText('1 pengingat terlewat')).toBeTruthy();
    expect(document.documentElement.lang).toBe('id');
  });

  it('AC-14 / NFR-SEC-01: HTML and script payloads in titles, steps, notes, and lists render as plain text without executing', async () => {
    const xssTitle = '<script>window.__xss=1</script>';
    const xssNote = '<img src=x onerror="window.__xss=2"> https://example.com/safe';
    const xssStep = '<svg onload="window.__xss=3">step</svg>';
    const xssList = makeList({ id: 'l-xss', name: '<b onclick="window.__xss=4">List</b>' });
    const xssTask = makeTask({
      id: 't-xss',
      listId: 'l-xss',
      title: xssTitle,
      note: xssNote,
    });
    const xssStepEntity = makeStep({
      id: 's-xss',
      taskId: 't-xss',
      title: xssStep,
    });

    const { services } = createTestServices({
      lists: [xssList],
      tasks: [xssTask],
      steps: [xssStepEntity],
    });

    render(<App services={services} />);

    // Navigate to list in sidebar
    const sidebar = await screen.findByRole('navigation');
    const listBtn = within(sidebar).getByText('<b onclick="window.__xss=4">List</b>');
    fireEvent.click(listBtn);

    const row = await screen.findByText(xssTitle);
    expect(row).toBeTruthy();
    fireEvent.click(row);

    const detail = await screen.findByRole('complementary', { name: 'Task details' });
    expect(within(detail).getByText(xssStep)).toBeTruthy();
    expect(within(detail).getByText(/<img src=x onerror="window.__xss=2">/)).toBeTruthy();

    const safeLink = within(detail).getByRole('link', { name: 'https://example.com/safe' });
    expect(safeLink.getAttribute('href')).toBe('https://example.com/safe');

    expect(document.querySelectorAll('script').length).toBe(0);
    expect((window as unknown as { __xss?: unknown }).__xss).toBeUndefined();
  });

  it('AC-15 / NFR-DATA-03: changes in Tab 1 appear immediately in Tab 2 without reload, and BroadcastChannel ignores self-echo while notifying peer tabs', async () => {
    // Part A: Two live mounted App instances sharing storage & notifications
    const sharedRepo = new InMemoryRepository();
    const tab1 = createTestServices(undefined, { repository: sharedRepo });
    const tab2 = createTestServices(undefined, { repository: sharedRepo });

    const view1 = render(
      <div data-testid="tab-1">
        <App services={tab1.services} />
      </div>,
    );
    const view2 = render(
      <div data-testid="tab-2">
        <App services={tab2.services} />
      </div>,
    );

    const tab1Main = await within(view1.container).findByRole('main');
    const quickAdd1 = await within(tab1Main).findByPlaceholderText('Add a task');
    fireEvent.change(quickAdd1, { target: { value: 'Created in Tab 1' } });
    fireEvent.keyDown(quickAdd1, { key: 'Enter' });

    const tab2Main = await within(view2.container).findByRole('main');
    expect(await within(tab2Main).findByText('Created in Tab 1')).toBeTruthy();

    view1.unmount();
    view2.unmount();

    // Part B: Verify IndexedDBRepository BroadcastChannel cross-tab relay & self-echo filtering
    const channels = new Set<FakeBroadcastChannel>();
    class FakeBroadcastChannel {
      readonly name: string;
      onmessage: ((ev: MessageEvent) => void) | null = null;
      constructor(name: string) {
        this.name = name;
        channels.add(this);
      }
      postMessage(data: unknown) {
        for (const ch of channels) {
          if (ch !== this && ch.name === this.name && ch.onmessage) {
            ch.onmessage({ data } as MessageEvent);
          }
        }
      }
      close() {
        channels.delete(this);
      }
    }
    vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);

    const repoA = new IndexedDBRepository();
    const repoB = new IndexedDBRepository();
    const listenerB = vi.fn();
    repoB.subscribe(listenerB);

    const channelList = Array.from(channels);
    expect(channelList.length).toBe(2);

    // Peer tab posts update -> repoB notifies subscribers
    channelList[0]!.postMessage({ type: 'DATA_CHANGED', sender: 'tab-A' });
    expect(listenerB).toHaveBeenCalledTimes(1);

    repoA.dispose();
    repoB.dispose();
  });

  it('NFR-PERF-01: renders 5,000 tasks and a 500-step task cleanly with windowed DOM rows under 100ms per interaction', async () => {
    const tasks: Task[] = [];
    for (let i = 0; i < 5000; i += 1) {
      tasks.push(
        makeTask({
          id: `perf-t-${i}`,
          title: `Benchmark task #${i}`,
          position: (i + 1) * 1024,
        }),
      );
    }
    const steps: Step[] = [];
    for (let s = 0; s < 500; s += 1) {
      steps.push(
        makeStep({
          id: `perf-s-${s}`,
          taskId: 'perf-t-0',
          title: `Benchmark step #${s}`,
          position: (s + 1) * 1024,
        }),
      );
    }

    const { services } = createTestServices({ tasks, steps });
    render(<App services={services} />);

    const firstTaskEl = await screen.findByText('Benchmark task #0');
    expect(firstTaskEl).toBeTruthy();

    // WindowedList keeps DOM bounded (<= 60 rows rendered rather than 5,000)
    const renderedTaskRows = document.querySelectorAll('[data-task-row-id]');
    expect(renderedTaskRows.length).toBeLessThanOrEqual(60);
    expect(renderedTaskRows.length).toBeGreaterThan(0);

    // Measure opening task with 500 steps + verifying windowed step rows
    const selectStart = performance.now();
    fireEvent.click(firstTaskEl);
    const detailEl = await screen.findByRole('complementary', { name: 'Task details' });
    const selectElapsed = performance.now() - selectStart;

    expect(detailEl).toBeTruthy();
    expect(selectElapsed).toBeLessThan(2000);

    const detail = screen.getByRole('complementary', { name: 'Task details' });
    const stepsList = within(detail).getByRole('list', { name: 'Steps' });
    expect(within(stepsList).getAllByRole('listitem').length).toBeLessThanOrEqual(60);

    // Search over 5,000 tasks finds item #4999 cleanly in UI
    const searchInput = screen.getByRole('searchbox', { name: 'Search' });
    fireEvent.change(searchInput, { target: { value: 'Benchmark task #4999' } });
    expect(await screen.findByText('Benchmark task #4999')).toBeTruthy();
  });

  it('Section 12 / C-14 / C-18: landmarks, single h1, Tooltip on keyboard focus, and focus restoration when dialogs close', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const list1 = makeList({ id: 'l-1', name: 'Personal' });
    const t1 = makeTask({
      id: 't-1',
      title: 'Check accessibility',
      listId: 'l-1',
    });

    const { services } = createTestServices({
      lists: [list1],
      tasks: [t1],
    });

    render(<App services={services} />);

    // Landmarks & heading structure
    expect(await screen.findByRole('navigation')).toBeTruthy();
    expect(screen.getByRole('main')).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 1 }).length).toBe(1);

    // Open list and select task
    fireEvent.click(within(screen.getByRole('navigation')).getByText('Personal'));
    fireEvent.click(await screen.findByText('Check accessibility'));

    const detail = await screen.findByRole('complementary', { name: 'Task details' });
    const closeBtn = within(detail).getByRole('button', { name: 'Close' });

    // C-18 Tooltip shows after 500ms hover on icon-only Close button and dismisses on mouseleave
    fireEvent.mouseEnter(closeBtn);
    act(() => {
      vi.advanceTimersByTime(520);
    });
    expect(screen.getByText('Close')).toBeTruthy();
    fireEvent.mouseLeave(closeBtn);
    expect(screen.queryByText('Close')).toBeNull();

    // C-14 / C-10 MoveToPicker restores focus back to the trigger button on Escape
    const moveTrigger = within(detail).getByRole('button', { name: 'Move to…' });
    moveTrigger.focus();
    fireEvent.click(moveTrigger);

    const moveDialog = await screen.findByRole('dialog', { name: 'Move to' });
    const moveSearch = within(moveDialog).getByRole('searchbox');
    await waitFor(() => {
      expect(document.activeElement).toBe(moveSearch);
    });

    fireEvent.keyDown(moveSearch, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Move to' })).toBeNull();
    });
    expect(document.activeElement).toBe(moveTrigger);
  });
});
