import { describe, expect, it, vi } from 'vitest';
import type { List, Task } from '../../src/domain/index.ts';
import { formatFeedback } from '../../src/ui/workspace/format-feedback.ts';
import { createInMemoryRouter } from '../../src/ui/workspace/router.ts';
import { createWorkspaceSession } from '../../src/ui/workspace/workspace-session.ts';
import { createTestServices } from '../fakes/test-app-services.ts';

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

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await new Promise((r) => setTimeout(r, 0));
}

describe('ui/workspace/WorkspaceSession', () => {
  it('hydrates bootstrap state, guards against stale route/detail responses, and redirects away from a missing list', async () => {
    const listA = makeList({ id: 'l-a', name: 'Alpha', position: 1000 });
    const listB = makeList({ id: 'l-b', name: 'Beta', position: 2000 });
    const tA = makeTask({ id: 't-a', listId: 'l-a', title: 'Alpha task', position: 1000 });
    const tB1 = makeTask({ id: 't-b1', listId: 'l-b', title: 'Beta one', position: 1000 });
    const tB2 = makeTask({ id: 't-b2', listId: 'l-b', title: 'Beta two', position: 2000 });

    const { services } = createTestServices({
      lists: [listA, listB],
      tasks: [tA, tB1, tB2],
    });
    const rescheduleSpy = vi.spyOn(services, 'reschedulePendingReminders');

    const origGetListView = services.getListView.bind(services);
    const listAGate = deferred<Awaited<ReturnType<typeof services.getListView>>>();
    let holdListA = false;
    vi.spyOn(services, 'getListView').mockImplementation(async (listId) => {
      const res = await origGetListView(listId);
      if (listId === 'l-a' && holdListA) {
        await listAGate.promise;
      }
      return res;
    });

    const origGetDetail = services.getTaskDetail.bind(services);
    const detail1Gate = deferred<Awaited<ReturnType<typeof services.getTaskDetail>>>();
    let holdDetail1 = false;
    vi.spyOn(services, 'getTaskDetail').mockImplementation(async (taskId) => {
      const res = await origGetDetail(taskId);
      if (taskId === 't-b1' && holdDetail1) {
        await detail1Gate.promise;
      }
      return res;
    });

    const router = createInMemoryRouter({ kind: 'tasks' });
    const session = createWorkspaceSession({ services, router });
    const stop = session.start();

    await flushMicrotasks();
    expect(session.getState().bootstrap?.todayDate).toBe('2026-11-14');
    expect(rescheduleSpy).toHaveBeenCalledTimes(1);

    // Hold Alpha response, navigate Alpha -> Beta quickly
    holdListA = true;
    session.navigation.navigate({ kind: 'list', listId: 'l-a' });
    session.navigation.navigate({ kind: 'list', listId: 'l-b' });
    await flushMicrotasks();

    expect(session.getState().route).toEqual({ kind: 'list', listId: 'l-b' });
    expect(session.getState().listViewData.list?.name).toBe('Beta');

    // Late Alpha resolves: Beta must stay active and not redirect
    listAGate.resolve(await origGetListView('l-a'));
    await flushMicrotasks();
    expect(session.getState().route).toEqual({ kind: 'list', listId: 'l-b' });
    expect(session.getState().listViewData.incomplete.map((i) => i.task.id)).toEqual([
      't-b1',
      't-b2',
    ]);

    // Hold t-b1 detail, select t-b1 -> t-b2 -> t-b2 must win
    holdDetail1 = true;
    session.tasks.select('t-b1');
    session.tasks.select('t-b2');
    await flushMicrotasks();
    expect(session.getState().selectedTaskDetail?.task.id).toBe('t-b2');

    detail1Gate.resolve(await origGetDetail('t-b1'));
    await flushMicrotasks();
    expect(session.getState().selectedTaskDetail?.task.id).toBe('t-b2');

    // Deleting active list redirects cleanly to Tasks
    await session.containers.deleteList('l-b');
    await flushMicrotasks();
    expect(session.getState().route).toEqual({ kind: 'tasks' });
    expect(session.getState().selectedTaskDetail).toBeNull();

    stop();
    session.dispose();
  });

  it('handles route-aware creation, validation error keys, undo snackbars, move announcements, and search', async () => {
    const { services } = createTestServices();
    const router = createInMemoryRouter({ kind: 'tasks' });
    const session = createWorkspaceSession({ services, router });
    const stop = session.start();
    await flushMicrotasks();

    // Group + List creation & inline error mapping
    const groupId = await session.containers.createGroup('Work');
    expect(groupId).toBeTruthy();
    const listId = await session.containers.createList(groupId, 'Sprint');
    expect(listId).toBeTruthy();

    const emptyRenameErr = await session.containers.renameList(listId!, '   ');
    expect(emptyRenameErr).toBe('errors.NAME_EMPTY');

    // Create task inside Today route -> defaults dueDate to todayDate
    session.navigation.navigate({ kind: 'today' });
    await flushMicrotasks();
    expect(await session.tasks.create('Ship refactor')).toBe(true);
    expect(session.getState().todayViewData.today.map((i) => i.task.title)).toEqual([
      'Ship refactor',
    ]);

    const taskId = session.getState().todayViewData.today[0]!.task.id;

    // Move task into list emits structured nav.movedTo announcement
    await session.tasks.move(taskId, listId!);
    expect(session.getState().announcement?.feedback).toEqual({
      key: 'nav.movedTo',
      targetName: 'Sprint',
      fallbackKey: 'movePicker.noList',
    });

    // Search query refreshes searchResults when on search route
    session.navigation.navigate({ kind: 'search' });
    session.search.setQuery('Ship');
    await flushMicrotasks();
    expect(session.getState().searchResults.map((r) => r.task.title)).toEqual(['Ship refactor']);

    // Delete task emits undo snackbar and restores on undo()
    session.tasks.select(taskId);
    await flushMicrotasks();
    await session.tasks.delete(taskId);
    expect(session.getState().selectedTaskId).toBeNull();
    expect(session.getState().snackbar?.feedback).toEqual({ key: 'snackbar.taskDeleted' });

    await session.getState().snackbar?.onUndo?.();
    await flushMicrotasks();
    expect(session.getState().counts.byListId[listId!]).toBe(1);

    // Delete group emits child count feedback and restores on undo
    await session.containers.deleteGroup(groupId!);
    expect(session.getState().snackbar?.feedback).toEqual({
      key: 'snackbar.groupDeletedWithChildren',
      affectedListCount: 1,
      affectedTaskCount: 1,
    });
    await session.getState().snackbar?.onUndo?.();
    await flushMicrotasks();
    expect(session.getState().sidebarTree.length).toBe(1);

    stop();
    session.dispose();
  });

  it('routes notification openTask clicks out of trash/settings, updates reminder permission, and refreshes time-sensitive state', async () => {
    const list = makeList({ id: 'l-1', name: 'Personal' });
    const tFuture = makeTask({
      id: 't-rem',
      listId: 'l-1',
      title: 'Call dentist',
      reminderAt: '2026-11-14T15:00:00.000Z',
    });

    const { services, clock, notificationScheduler, triggerOpenTask } = createTestServices(
      { lists: [list], tasks: [tFuture] },
      { initialIso: '2026-11-14T14:00:00.000Z' },
    );
    notificationScheduler.permission = 'default';
    notificationScheduler.nextPermissionAfterRequest = 'granted';

    const router = createInMemoryRouter({ kind: 'trash' });
    const session = createWorkspaceSession({ services, router });
    const stop = session.start();
    await flushMicrotasks();

    // Updating reminder requests permission and updates bootstrap state
    const remErr = await session.tasks.updateReminder('t-rem', '2026-11-14T15:30:00.000Z');
    expect(remErr).toBeNull();
    expect(session.getState().bootstrap?.notificationPermission).toBe('granted');

    // Advance clock past reminderAt and run refreshTimeSensitive
    clock.setNow('2026-11-14T16:00:00.000Z');
    await session.refreshTimeSensitive();
    expect(session.getState().missedReminders.map((m) => m.task.id)).toEqual(['t-rem']);

    // Notification click navigates out of trash to task's list and selects task
    triggerOpenTask('t-rem');
    await flushMicrotasks();
    expect(session.getState().route).toEqual({ kind: 'list', listId: 'l-1' });
    expect(session.getState().selectedTaskDetail?.task.id).toBe('t-rem');
    expect(session.getState().missedReminders).toEqual([]);

    stop();
    session.dispose();
  });

  it('formats pluralized deletion feedback and move announcements across locales', () => {
    expect(
      formatFeedback('en', {
        key: 'snackbar.groupDeletedListsOnly',
        affectedListCount: 2,
      }),
    ).toBe('Group and 2 lists deleted');

    expect(
      formatFeedback('id', {
        key: 'snackbar.groupDeletedWithChildren',
        affectedListCount: 1,
        affectedTaskCount: 3,
      }),
    ).toBe('Grup, 1 daftar, dan 3 tugas dihapus');

    expect(
      formatFeedback('en', {
        key: 'snackbar.listDeletedWithTasks',
        affectedTaskCount: 1,
      }),
    ).toBe('List and 1 task deleted');

    expect(
      formatFeedback('en', {
        key: 'nav.movedTo',
        targetName: null,
        fallbackKey: 'movePicker.noGroup',
      }),
    ).toBe('Moved to No group');

    expect(
      formatFeedback('id', {
        key: 'nav.groupedLists',
        name: 'Proyek',
      }),
    ).toBe('Digabungkan ke grup Proyek');
  });

  it('handles exportBackup save, cancel, and write_error states cleanly in WorkspaceSession', async () => {
    const { services, fileGateway } = createTestServices();
    const router = createInMemoryRouter({ kind: 'settings' });
    const session = createWorkspaceSession({ services, router });
    const stop = session.start();
    await flushMicrotasks();

    // Cancel -> silent, no snackbar
    fileGateway.nextSaveResult = { status: 'cancelled' };
    await session.backup.exportData();
    expect(session.getState().snackbar).toBeNull();

    // Write error -> error snackbar
    fileGateway.nextSaveResult = { status: 'write_error' };
    await session.backup.exportData();
    expect(session.getState().snackbar?.feedback).toEqual({ key: 'snackbar.exportFailed' });

    // Saved -> exported snackbar
    fileGateway.nextSaveResult = { status: 'saved' };
    await session.backup.exportData();
    expect(session.getState().snackbar?.feedback).toEqual({ key: 'snackbar.exported' });

    stop();
    session.dispose();
  });

  it('commits executeRefresh in a single notification, gates stale route/detail slices independently, and avoids double bootstrap emits on updateReminder', async () => {
    const listA = makeList({ id: 'l-a', name: 'Alpha', position: 1000 });
    const listB = makeList({ id: 'l-b', name: 'Beta', position: 2000 });
    const tA = makeTask({ id: 't-a', listId: 'l-a', title: 'Alpha task', position: 1000 });
    const tB = makeTask({ id: 't-b', listId: 'l-b', title: 'Beta task', position: 1000 });

    const { services, notificationScheduler } = createTestServices({
      lists: [listA, listB],
      tasks: [tA, tB],
    });
    notificationScheduler.permission = 'default';
    notificationScheduler.nextPermissionAfterRequest = 'granted';

    const router = createInMemoryRouter({ kind: 'list', listId: 'l-a' });
    const session = createWorkspaceSession({ services, router });
    const stop = session.start();
    await flushMicrotasks();

    // Verify refreshAll triggers getWorkspaceFrame once and emits exactly 1 subscribe notification.
    const listener = vi.fn();
    const unsub = session.subscribe(listener);
    const frameSpy = vi.spyOn(services, 'getWorkspaceFrame');

    await session.refreshAll();
    expect(frameSpy).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledTimes(1);

    // Verify updateReminder emits exactly 1 commit (from refreshAll, no duplicate pre-refresh bootstrap write).
    listener.mockClear();
    const remErr = await session.tasks.updateReminder('t-a', '2026-11-14T15:30:00.000Z');
    expect(remErr).toBeNull();
    expect(session.getState().bootstrap?.notificationPermission).toBe('granted');
    expect(listener).toHaveBeenCalledTimes(1);

    // Hold an in-flight getWorkspaceFrame while user navigates to Beta and selects t-b.
    const origGetFrame = services.getWorkspaceFrame.bind(services);
    const frameGate = deferred<Awaited<ReturnType<typeof services.getWorkspaceFrame>>>();
    vi.spyOn(services, 'getWorkspaceFrame').mockImplementationOnce(async (input) => {
      const res = await origGetFrame(input);
      await frameGate.promise;
      return res;
    });

    session.tasks.select('t-a');
    await flushMicrotasks();

    const pendingRefresh = session.refreshAll();
    session.navigation.navigate({ kind: 'list', listId: 'l-b' });
    session.tasks.select('t-b');
    await flushMicrotasks();

    expect(session.getState().route).toEqual({ kind: 'list', listId: 'l-b' });
    expect(session.getState().listViewData.list?.name).toBe('Beta');
    expect(session.getState().selectedTaskDetail?.task.id).toBe('t-b');

    // Resolve stale frame started when Alpha and t-a were active -> must not overwrite Beta or t-b.
    frameGate.resolve(
      await origGetFrame({
        route: { kind: 'list', listId: 'l-a' },
        searchQuery: '',
        selectedTaskId: 't-a',
        includeSidebarTree: true,
        includeRouteView: true,
      }),
    );
    await pendingRefresh;
    await flushMicrotasks();

    expect(session.getState().route).toEqual({ kind: 'list', listId: 'l-b' });
    expect(session.getState().listViewData.list?.name).toBe('Beta');
    expect(session.getState().selectedTaskDetail?.task.id).toBe('t-b');

    unsub();
    stop();
    session.dispose();
  });
});
