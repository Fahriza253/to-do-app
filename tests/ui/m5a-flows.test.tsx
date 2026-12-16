// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App.tsx';
import type { Group, List, Task } from '../../src/domain/index.ts';
import { createTestServices } from '../fakes/test-app-services.ts';

vi.mock('virtual:pwa-register', () => ({
  registerSW: () => async () => {},
}));

function makeGroup(overrides: Partial<Group> & { id: string; name: string }): Group {
  const now = '2026-11-14T08:00:00.000Z';
  return {
    position: 1000,
    deletedAt: null,
    deletionBatchId: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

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

describe('ui/M5a Safety flows (FR-TRS, FR-DAT, BR-03..05, C-14..16, AC-03..05, AC-12)', () => {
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
    vi.restoreAllMocks();
  });

  it('AC-03 / AC-04 / FR-TRS-01..03,06 / BR-03..04 / C-15: cascade delete group appears as single Trash entry and restores structure intact', async () => {
    const work = makeGroup({ id: 'g-work', name: 'Work', position: 1024 });
    const listA = makeList({ id: 'l-a', groupId: 'g-work', name: 'A', position: 1024 });
    const listB = makeList({ id: 'l-b', groupId: 'g-work', name: 'B', position: 2048 });
    const t1 = makeTask({
      id: 't-1',
      listId: 'l-a',
      title: 'Draft brief',
      position: 1024,
      dueDate: '2026-11-14',
    });
    const t2 = makeTask({
      id: 't-2',
      listId: 'l-a',
      title: 'Review budget',
      position: 2048,
      reminderAt: '2026-11-14T09:00:00.000Z',
    });
    const t3 = makeTask({
      id: 't-3',
      listId: 'l-b',
      title: 'Send deck',
      position: 1024,
    });

    const { services, repository } = createTestServices(
      {
        groups: [work],
        lists: [listA, listB],
        tasks: [t1, t2, t3],
      },
      { initialIso: '2026-11-14T14:10:00.000Z', timeZone: 'UTC' },
    );

    render(<App services={services} />);

    // Verify Group Work is visible in sidebar
    const sidebar = await screen.findByRole('navigation');
    expect(within(sidebar).getByText('Work')).toBeTruthy();

    // Delete Group Work via its More menu
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Group options' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));

    // Undo snackbar states affected counts (FR-GRP-03) and group leaves sidebar & Today/missed reminders (FR-TRS-06)
    await waitFor(() => {
      expect(screen.getByText('Group, 2 lists, and 3 tasks deleted')).toBeTruthy();
      expect(within(sidebar).queryByText('Work')).toBeNull();
      expect(screen.queryByRole('region', { name: 'Missed reminders' })).toBeNull();
    });

    // Navigate to Trash (BR-13: quick add disabled)
    fireEvent.click(within(sidebar).getByRole('button', { name: /^Trash/ }));
    await screen.findByRole('heading', { name: 'Trash', level: 1 });
    expect(screen.queryByLabelText('Add a task')).toBeNull();

    // One cascade entry with 2 lists, 3 tasks (AC-03, C-15)
    const list = await screen.findByRole('list', { name: 'Trash' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(1);
    expect(within(rows[0]!).getByText('Work')).toBeTruthy();
    expect(within(rows[0]!).getByText(/Deleted/)).toBeTruthy();
    expect(within(rows[0]!).getByText('2 lists, 3 tasks')).toBeTruthy();

    // Restore Work (AC-04)
    fireEvent.click(within(rows[0]!).getByRole('button', { name: 'Restore' }));

    await waitFor(async () => {
      expect(screen.getByText('Trash is empty')).toBeTruthy();
      expect(within(sidebar).getByText('Work')).toBeTruthy();
      expect(within(sidebar).getByText('A')).toBeTruthy();
      expect(within(sidebar).getByText('B')).toBeTruthy();
      const snap = await repository.getSnapshot();
      expect(snap.groups.every((g) => g.deletedAt === null)).toBe(true);
      expect(snap.lists.every((l) => l.deletedAt === null && l.groupId === 'g-work')).toBe(true);
      expect(snap.tasks.every((t) => t.deletedAt === null)).toBe(true);
    });
  });

  it('AC-05 / BR-04: restoring individually deleted list after group deletion detaches list to root and informs user', async () => {
    const work = makeGroup({ id: 'g-work', name: 'Work', position: 1024 });
    const listA = makeList({ id: 'l-a', groupId: 'g-work', name: 'Project A', position: 1024 });

    const { services, clock, repository } = createTestServices(
      {
        groups: [work],
        lists: [listA],
      },
      { initialIso: '2026-11-14T10:00:00.000Z', timeZone: 'UTC' },
    );

    await services.deleteList({ listId: 'l-a' });
    clock.advanceMinutes(5);
    await services.deleteGroup({ groupId: 'g-work' });

    render(<App services={services} />);
    const sidebar = await screen.findByRole('navigation');
    fireEvent.click(within(sidebar).getByRole('button', { name: /^Trash/ }));

    const list = await screen.findByRole('list', { name: 'Trash' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(2);

    const projectRow = rows.find((r) => within(r).queryByText('Project A') !== null)!;
    fireEvent.click(within(projectRow).getByRole('button', { name: 'Restore' }));

    await waitFor(async () => {
      expect(
        screen.getByText('Restored to the top level because its group is still in Trash.'),
      ).toBeTruthy();
      const snap = await repository.getSnapshot();
      const restored = snap.lists.find((l) => l.id === 'l-a');
      expect(restored?.deletedAt).toBeNull();
      expect(restored?.groupId).toBeNull();
      expect(within(sidebar).getByText('Project A')).toBeTruthy();
    });
  });

  it('FR-TRS-04 / BR-05 / C-14: Delete forever and Empty trash confirm dialogs focus Cancel initially and permanently purge items', async () => {
    const t1 = makeTask({
      id: 't-1',
      title: 'Purge me',
      deletedAt: '2026-11-14T08:00:00.000Z',
      deletionBatchId: 'b1',
    });
    const t2 = makeTask({
      id: 't-2',
      title: 'Keep then empty',
      deletedAt: '2026-11-13T08:00:00.000Z',
      deletionBatchId: 'b2',
    });

    const { services, repository } = createTestServices(
      { tasks: [t1, t2] },
      { initialIso: '2026-11-14T14:00:00.000Z', timeZone: 'UTC' },
    );

    window.location.hash = '#/trash';
    render(<App services={services} />);

    const list = await screen.findByRole('list', { name: 'Trash' });
    const rows = within(list).getAllByRole('listitem');
    const row1 = rows.find((r) => within(r).queryByText('Purge me') !== null)!;

    // Clicking Delete forever opens C-14 with Cancel initially focused
    const restoreBtn = within(row1).getByRole('button', { name: 'Restore' });
    const deleteForeverBtn = within(row1).getByRole('button', { name: 'Delete forever' });
    expect(restoreBtn.textContent).toBe('');
    expect(deleteForeverBtn.textContent).toBe('');
    fireEvent.click(deleteForeverBtn);
    const dialog = await screen.findByRole('dialog', { name: 'Delete forever?' });
    const cancelBtn = within(dialog).getByRole('button', { name: 'Cancel' });
    await waitFor(() => {
      expect(document.activeElement).toBe(cancelBtn);
    });

    // Cancelling keeps item in Trash
    fireEvent.click(cancelBtn);
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(within(screen.getByRole('list', { name: 'Trash' })).getAllByRole('listitem')).toHaveLength(2);

    // Re-open and confirm Delete forever
    fireEvent.click(within(row1).getByRole('button', { name: 'Delete forever' }));
    const confirmDialog = await screen.findByRole('dialog', { name: 'Delete forever?' });
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Delete forever' }));

    await waitFor(async () => {
      const snap = await repository.getSnapshot();
      expect(snap.tasks.map((t) => t.id)).toEqual(['t-2']);
    });

    // Empty trash confirmation
    const deleteAllButton = screen.getByRole('button', { name: 'Deleta All' });
    expect(deleteAllButton.querySelector('svg')).toBeNull();
    fireEvent.click(deleteAllButton);
    const emptyDialog = await screen.findByRole('dialog', { name: 'Empty trash?' });
    const emptyCancelBtn = within(emptyDialog).getByRole('button', { name: 'Cancel' });
    await waitFor(() => {
      expect(document.activeElement).toBe(emptyCancelBtn);
    });
    fireEvent.click(within(emptyDialog).getByRole('button', { name: 'Empty trash' }));

    await waitFor(async () => {
      expect(screen.getByText('Trash is empty')).toBeTruthy();
      const snap = await repository.getSnapshot();
      expect(snap.tasks).toHaveLength(0);
    });
  });

  it('AC-12 / FR-DAT-01..06 / C-14 / C-16: exports backup JSON, imports cleanly on Replace everything, merges in Merge mode, and shows error list on invalid JSON', async () => {
    const group = makeGroup({ id: 'g1', name: 'Personal', position: 1024 });
    const activeList = makeList({ id: 'l1', groupId: 'g1', name: 'Errands', position: 1024 });
    const activeTask = makeTask({
      id: 't1',
      listId: 'l1',
      title: 'Buy coffee beans',
      note: 'Single origin',
      position: 1024,
    });
    const trashedTask = makeTask({
      id: 't2',
      listId: null,
      title: 'Deleted note task',
      position: 2048,
      deletedAt: '2026-11-12T08:00:00.000Z',
      deletionBatchId: 'batch-del',
    });

    const sourceCtx = createTestServices(
      {
        groups: [group],
        lists: [activeList],
        tasks: [activeTask, trashedTask],
      },
      { initialIso: '2026-11-14T14:10:00.000Z', timeZone: 'UTC' },
    );

    window.location.hash = '#/settings';
    render(<App services={sourceCtx.services} />);

    // 1. Export from Settings (FR-DAT-01)
    fireEvent.click(await screen.findByRole('button', { name: 'Export data' }));
    await waitFor(() => {
      expect(sourceCtx.fileGateway.savedFiles).toHaveLength(1);
    });
    const exportedFile = sourceCtx.fileGateway.savedFiles[0]!;
    expect(exportedFile.filename).toBe('todo-backup-2026-11-14.json');

    // 2. On a clean install with pre-existing data, test invalid JSON first (FR-DAT-05, C-14)
    cleanup();
    const targetCtx = createTestServices(
      {
        tasks: [
          makeTask({
            id: 'local-1',
            title: 'Local existing task',
            updatedAt: '2026-11-10T00:00:00.000Z',
          }),
        ],
      },
      { initialIso: '2026-11-14T15:00:00.000Z', timeZone: 'UTC' },
    );

    window.location.hash = '#/settings';
    render(<App services={targetCtx.services} />);

    targetCtx.fileGateway.nextPickedContent = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2026-11-14T00:00:00.000Z',
      settings: { locale: 'en', theme: 'system' },
      groups: [],
      lists: [],
      tasks: [
        makeTask({
          id: 'bad-task',
          listId: 'missing-list',
          title: 'Broken ref',
        }),
      ],
      steps: [],
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Import data' }));
    const modeDialog = await screen.findByRole('dialog', { name: 'Import data' });
    // Default selection is Merge (OQ-05)
    expect(
      within(modeDialog).getByRole('radio', { name: /Merge/ }).getAttribute('aria-checked'),
    ).toBe('true');
    fireEvent.click(within(modeDialog).getByRole('button', { name: 'Import' }));

    const errDialog = await screen.findByRole('dialog', { name: 'Can’t import this file' });
    expect(within(errDialog).getByText(/missing-list/)).toBeTruthy();
    expect(within(errDialog).getByText('Nothing was changed.')).toBeTruthy();
    fireEvent.click(within(errDialog).getByRole('button', { name: 'Close' }));

    // Existing data unchanged
    expect((await targetCtx.repository.getSnapshot()).tasks.map((t) => t.id)).toEqual([
      'local-1',
    ]);

    // 3. Test Replace everything mode (AC-12, FR-DAT-03)
    targetCtx.fileGateway.nextPickedContent = exportedFile.content;
    fireEvent.click(screen.getByRole('button', { name: 'Import data' }));
    const replaceModeDialog = await screen.findByRole('dialog', { name: 'Import data' });
    fireEvent.click(within(replaceModeDialog).getByRole('radio', { name: /Replace everything/ }));
    fireEvent.click(within(replaceModeDialog).getByRole('button', { name: 'Import' }));

    // Must show explicit Replace all data? confirmation suggesting export first (C-14, FR-DAT-03)
    const confirmReplace = await screen.findByRole('dialog', { name: 'Replace all data?' });
    expect(
      within(confirmReplace).getByText(/Export your data first if you want a backup/),
    ).toBeTruthy();
    const replaceCancelBtn = within(confirmReplace).getByRole('button', { name: 'Cancel' });
    await waitFor(() => {
      expect(document.activeElement).toBe(replaceCancelBtn);
    });
    fireEvent.click(within(confirmReplace).getByRole('button', { name: 'Replace everything' }));

    await waitFor(async () => {
      const snap = await targetCtx.repository.getSnapshot();
      expect(snap.groups.map((g) => g.name)).toEqual(['Personal']);
      expect(snap.lists.map((l) => l.name)).toEqual(['Errands']);
      expect(snap.tasks.map((t) => t.id).sort()).toEqual(['t1', 't2']);
      expect(snap.tasks.find((t) => t.id === 't2')?.deletedAt).toBe('2026-11-12T08:00:00.000Z');
    });

    // Verify Trash entry is reproduced in Trash view (AC-12)
    const sidebar = screen.getByRole('navigation');
    fireEvent.click(within(sidebar).getByRole('button', { name: /^Trash/ }));
    expect(await screen.findByText('Deleted note task')).toBeTruthy();

    // 4. Test Merge mode (FR-DAT-04) adds new item and updates newer updatedAt while preserving untouched
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Settings' }));
    targetCtx.fileGateway.nextPickedContent = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2026-11-14T16:00:00.000Z',
      settings: { locale: 'en', theme: 'system' },
      groups: [],
      lists: [],
      tasks: [
        {
          ...activeTask,
          title: 'Buy Ethiopian beans',
          updatedAt: '2026-11-14T15:30:00.000Z',
        },
        makeTask({
          id: 't3',
          listId: null,
          title: 'Merged new task',
          updatedAt: '2026-11-14T15:30:00.000Z',
        }),
      ],
      steps: [],
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Import data' }));
    const mergeDialog = await screen.findByRole('dialog', { name: 'Import data' });
    fireEvent.click(within(mergeDialog).getByRole('button', { name: 'Import' }));

    await waitFor(async () => {
      const snap = await targetCtx.repository.getSnapshot();
      const byId = new Map(snap.tasks.map((t) => [t.id, t.title]));
      expect(byId.get('t1')).toBe('Buy Ethiopian beans');
      expect(byId.get('t2')).toBe('Deleted note task');
      expect(byId.get('t3')).toBe('Merged new task');
    });
  });

  it('FR-DAT / FR-LOC-02: handles export cancel/error, file_too_large/read_error, localized backup problems capped at 20, and concurrent guard', async () => {
    const { services, fileGateway } = createTestServices(
      {
        settings: { locale: 'id', theme: 'system', schemaVersion: 1 },
      },
      { initialIso: '2026-11-14T14:10:00.000Z', timeZone: 'UTC' },
    );

    window.location.hash = '#/settings';
    render(<App services={services} />);

    // 1. Export cancel stays silent; export error shows localized snackbar
    fileGateway.nextSaveResult = { status: 'cancelled' };
    const initialExportBtn = (await screen.findByRole('button', {
      name: 'Ekspor data',
    })) as HTMLButtonElement;
    fireEvent.click(initialExportBtn);
    await waitFor(() => {
      expect(initialExportBtn.disabled).toBe(false);
    });
    expect(screen.queryByText('Cadangan diekspor')).toBeNull();
    expect(screen.getAllByRole('status')).toHaveLength(1);

    fileGateway.nextSaveResult = { status: 'write_error' };
    fireEvent.click(screen.getByRole('button', { name: 'Ekspor data' }));
    expect(await screen.findByText('Tidak dapat mengekspor cadangan')).toBeTruthy();

    // 2. Pick file_too_large & read_error open import error dialog; cancel stays silent
    fileGateway.nextPickResult = { status: 'cancelled' };
    fireEvent.click(screen.getByRole('button', { name: 'Impor data' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    fileGateway.nextPickResult = {
      status: 'file_too_large',
      maxBytes: 10 * 1024 * 1024,
    };
    fireEvent.click(screen.getByRole('button', { name: 'Impor data' }));
    const tooLargeDialog = await screen.findByRole('dialog', {
      name: 'Tidak dapat mengimpor berkas ini',
    });
    expect(within(tooLargeDialog).getByText(/10 MB/)).toBeTruthy();
    expect(within(tooLargeDialog).getByText('Tidak ada yang diubah.')).toBeTruthy();
    fireEvent.click(within(tooLargeDialog).getByRole('button', { name: 'Tutup' }));

    fileGateway.nextPickResult = { status: 'read_error' };
    fireEvent.click(screen.getByRole('button', { name: 'Impor data' }));
    const readErrDialog = await screen.findByRole('dialog', {
      name: 'Tidak dapat mengimpor berkas ini',
    });
    expect(within(readErrDialog).getByText(/Tidak dapat membaca berkas ini/)).toBeTruthy();
    fireEvent.click(within(readErrDialog).getByRole('button', { name: 'Tutup' }));

    // 3. Localized Indonesian problem list capped at 20 + overflow summary
    const badTasks = Array.from({ length: 23 }, (_, idx) =>
      makeTask({
        id: `bad-${idx}`,
        listId: `missing-list-${idx}`,
        title: `Broken ${idx}`,
      }),
    );
    fileGateway.nextPickedContent = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2026-11-14T00:00:00.000Z',
      settings: { locale: 'id', theme: 'system' },
      groups: [],
      lists: [],
      tasks: badTasks,
      steps: [],
    });

    fireEvent.click(screen.getByRole('button', { name: 'Impor data' }));
    const modeDialog = await screen.findByRole('dialog', { name: 'Impor data' });
    fireEvent.click(within(modeDialog).getByRole('button', { name: 'Impor' }));

    const errDialog = await screen.findByRole('dialog', {
      name: 'Tidak dapat mengimpor berkas ini',
    });
    const listItems = within(errDialog).getAllByRole('listitem');
    expect(listItems).toHaveLength(21);
    expect(within(errDialog).getByText(/merujuk ke daftar “missing-list-0”/i)).toBeTruthy();
    expect(within(errDialog).getByText('+ 3 masalah lainnya')).toBeTruthy();
    fireEvent.click(within(errDialog).getByRole('button', { name: 'Tutup' }));

    // 4. Busy guard prevents concurrent export/import while in-flight
    let resolvePendingExport!: () => void;
    const pendingExport = new Promise<void>((res) => {
      resolvePendingExport = res;
    });
    const exportSpy = vi.spyOn(services, 'exportBackup').mockImplementation(async () => {
      await pendingExport;
      return { ok: true, value: 'todo-backup-2026-11-14.json' };
    });

    const exportBtn = screen.getByRole('button', { name: 'Ekspor data' }) as HTMLButtonElement;
    const importBtn = screen.getByRole('button', { name: 'Impor data' }) as HTMLButtonElement;
    fireEvent.click(exportBtn);
    fireEvent.click(exportBtn);
    fireEvent.click(importBtn);
    expect(exportBtn.disabled).toBe(true);
    expect(importBtn.disabled).toBe(true);
    expect(exportSpy).toHaveBeenCalledTimes(1);

    resolvePendingExport();
    await waitFor(() => {
      expect(exportBtn.disabled).toBe(false);
      expect(importBtn.disabled).toBe(false);
    });
  });
});
