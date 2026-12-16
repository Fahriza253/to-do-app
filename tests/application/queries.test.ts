import { describe, expect, it, vi } from 'vitest';
import {
  createGroup,
  createList,
  createStep,
  createTask,
  defaultTextNormalizer,
  deleteList,
  deleteTask,
  fetchBootstrapState,
  fetchListView,
  fetchMissedReminders,
  fetchSchedulePresets,
  fetchSearchResults,
  fetchSidebarCounts,
  fetchSidebarTree,
  fetchTaskDetail,
  fetchTasksView,
  fetchTodayView,
  fetchTrashEntries,
  fetchUpcomingView,
  fetchWorkspaceFrame,
  getListViewData,
  getSchedulePresets,
  getSidebarCounts,
  getSidebarTree,
  getTaskDetail,
  getTasksViewData,
  getTodayViewData,
  getUpcomingViewData,
  openTask,
  searchTasks,
  toggleTaskCompletion,
  updateSettings,
  updateTask,
} from '../../src/application/index.ts';
import {
  FakeClock,
  FakeIdGenerator,
  FakeNotificationScheduler,
  InMemoryRepository,
} from '../fakes/in-memory-ports.ts';

function makeEnv(nowIso = '2026-11-14T14:00:00.000Z', timeZone = 'UTC') {
  return {
    repository: new InMemoryRepository(),
    clock: new FakeClock(nowIso, timeZone),
    idGenerator: new FakeIdGenerator(),
    notificationScheduler: new FakeNotificationScheduler(),
  };
}

describe('application/queries (FR-VEW, FR-SRC, AC-10)', () => {
  it('AC-10 / FR-VEW-02 / FR-VEW-03 / BR-17: splits Today into Overdue and Today and groups Upcoming by date', async () => {
    const env = makeEnv('2026-11-14T14:00:00.000Z', 'UTC');
    const l = await createList(env, { name: 'Errands' });
    if (!l.ok) throw new Error('list');

    const yesterday = await createTask(env, { title: 'Yesterday', listId: l.value.id });
    const todayEarly = await createTask(env, { title: 'Today 08:00', listId: l.value.id });
    const todayNoTime = await createTask(env, { title: 'Today no time' });
    const tomorrow = await createTask(env, { title: 'Tomorrow' });
    const later = await createTask(env, { title: 'Later' });

    if (!yesterday.ok || !todayEarly.ok || !todayNoTime.ok || !tomorrow.ok || !later.ok) {
      throw new Error('tasks');
    }

    await updateTask(env, { taskId: yesterday.value.id, dueDate: '2026-11-13' });
    await updateTask(env, {
      taskId: todayEarly.value.id,
      dueDate: '2026-11-14',
      dueTime: '08:00',
    });
    await updateTask(env, { taskId: todayNoTime.value.id, dueDate: '2026-11-14' });
    await updateTask(env, { taskId: tomorrow.value.id, dueDate: '2026-11-15' });
    await updateTask(env, { taskId: later.value.id, dueDate: '2026-11-20' });

    const snap = await env.repository.getSnapshot();
    const todayView = getTodayViewData(snap, env.clock);

    expect(todayView.overdue.map((x) => x.task.title)).toEqual(['Yesterday', 'Today 08:00']);
    expect(todayView.overdue[0]?.isOverdue).toBe(true);
    expect(todayView.overdue[0]?.isDueToday).toBe(false);
    expect(todayView.today.map((x) => x.task.title)).toEqual(['Today no time']);
    expect(todayView.today[0]?.isOverdue).toBe(false);
    expect(todayView.today[0]?.isDueToday).toBe(true);
    expect(todayView.overdue[0]?.listName).toBe('Errands');

    const upcomingView = getUpcomingViewData(snap, env.clock);
    expect(upcomingView.groups.map((g) => g.date)).toEqual(['2026-11-15', '2026-11-20']);
    expect(upcomingView.groups[0]?.items[0]?.task.title).toBe('Tomorrow');

    const counts = getSidebarCounts(snap, env.clock);
    expect(counts.today).toBe(3);
    expect(counts.upcoming).toBe(2);
    expect(counts.byListId[l.value.id]).toBe(2);
  });

  it('FR-VEW-01 / FR-LST-09: builds sidebar tree and list view including list metadata and separated completion buckets', async () => {
    const env = makeEnv();
    const g = await createGroup(env, { name: 'Work' });
    if (!g.ok) throw new Error('g');
    const l1 = await createList(env, { name: 'Roadmap', groupId: g.value.id });
    const l2 = await createList(env, { name: 'Personal' });
    if (!l1.ok || !l2.ok) throw new Error('l');

    const t1 = await createTask(env, { title: 'Done', listId: l1.value.id });
    const t2 = await createTask(env, { title: 'Open', listId: l1.value.id });
    if (!t1.ok || !t2.ok) throw new Error('t');
    await toggleTaskCompletion(env, { taskId: t1.value.id, isCompleted: true });

    const snap = await env.repository.getSnapshot();
    const tree = getSidebarTree(snap);
    expect(tree).toHaveLength(2);
    expect(tree[0]?.kind).toBe('group');
    expect(tree[1]?.kind).toBe('list');

    const listView = getListViewData(snap, l1.value.id, env.clock);
    expect(listView.list?.id).toBe(l1.value.id);
    expect(listView.list?.name).toBe('Roadmap');
    expect(listView.incomplete.map((i) => i.task.title)).toEqual(['Open']);
    expect(listView.completed.map((i) => i.task.title)).toEqual(['Done']);

    const tasksView = getTasksViewData(snap, env.clock);
    expect(tasksView.list).toBeNull();
  });

  it('FR-SRC-01 / FR-TRS-06: TextNormalizer & search match title, step, note diacritics-insensitively, include completed, exclude Trash', async () => {
    expect(defaultTextNormalizer.normalize('Crème Brûlée CAFÉ 123')).toBe('creme brulee cafe 123');

    const env = makeEnv();
    const tTitle = await createTask(env, { title: 'Crème brûlée recipe' });
    const tNote = await createTask(env, { title: 'Groceries' });
    const tStep = await createTask(env, { title: 'Morning routine' });
    const tDeleted = await createTask(env, { title: 'Cafe deleted' });
    if (!tTitle.ok || !tNote.ok || !tStep.ok || !tDeleted.ok) throw new Error('tasks');

    await updateTask(env, { taskId: tNote.value.id, note: 'Buy café beans' });
    await toggleTaskCompletion(env, { taskId: tNote.value.id, isCompleted: true });
    await createStep(env, { taskId: tStep.value.id, title: 'Walk to café' });
    await deleteTask(env, { taskId: tDeleted.value.id });

    const snap = await env.repository.getSnapshot();
    const cafeHits = searchTasks(snap, 'CAFE', env.clock);
    expect(cafeHits.map((r) => r.task.id).sort()).toEqual(
      [tNote.value.id, tStep.value.id].sort(),
    );
    expect(cafeHits.find((r) => r.task.id === tNote.value.id)?.matchedIn).toEqual(['note']);
    expect(cafeHits.find((r) => r.task.id === tStep.value.id)?.matchedIn).toEqual(['step']);

    const cremeHits = searchTasks(snap, 'creme', env.clock);
    expect(cremeHits.map((r) => r.task.id)).toEqual([tTitle.value.id]);
  });

  it('FR-TSK-04 / FR-STP-01: getTaskDetail computes sorted steps, active list name, reminderLocalParts, isOverdue, and null if deleted', async () => {
    const env = makeEnv('2026-11-14T14:00:00.000Z', 'Asia/Jakarta');
    const list = await createList(env, { name: 'Errands' });
    if (!list.ok) throw new Error('list');
    const task = await createTask(env, { title: 'Shop', listId: list.value.id });
    if (!task.ok) throw new Error('task');

    await updateTask(env, {
      taskId: task.value.id,
      dueDate: '2026-11-14',
      dueTime: '10:00',
      // 2026-11-15T01:30 UTC == 2026-11-15T08:30 Asia/Jakarta
      reminderAt: '2026-11-15T01:30:00.000Z',
    });
    await createStep(env, { taskId: task.value.id, title: 'Step 1' });
    await createStep(env, { taskId: task.value.id, title: 'Step 2' });

    const snap = await env.repository.getSnapshot();
    const detail = getTaskDetail(snap, task.value.id, env.clock);
    expect(detail).not.toBeNull();
    expect(detail?.listName).toBe('Errands');
    expect(detail?.steps.map((s) => s.title)).toEqual(['Step 1', 'Step 2']);
    expect(detail?.isOverdue).toBe(true);
    expect(detail?.reminderLocalParts).toMatchObject({ date: '2026-11-15', time: '08:30' });

    await deleteTask(env, { taskId: task.value.id });
    expect(getTaskDetail(await env.repository.getSnapshot(), task.value.id, env.clock)).toBeNull();
  });

  it('FR-SRC-01: puts incomplete matches before completed matches and records multiple matchedIn fields', async () => {
    const env = makeEnv();
    const list = await createList(env, { name: 'Errands' });
    if (!list.ok) throw new Error('list');
    const doneTask = await createTask(env, { title: 'Passport done', listId: list.value.id });
    const openTask = await createTask(env, { title: 'Passport copy', listId: list.value.id });
    if (!doneTask.ok || !openTask.ok) throw new Error('tasks');
    await updateTask(env, { taskId: openTask.value.id, note: 'Scan passport page' });
    await createStep(env, { taskId: openTask.value.id, title: 'Print passport form' });
    await toggleTaskCompletion(env, { taskId: doneTask.value.id, isCompleted: true });

    const snap = await env.repository.getSnapshot();
    const hits = searchTasks(snap, 'passport', env.clock);
    expect(hits.map((h) => h.task.id)).toEqual([openTask.value.id, doneTask.value.id]);
    expect(hits[0]?.matchedIn).toEqual(['title', 'step', 'note']);
    expect(hits[0]?.listName).toBe('Errands');
  });

  it('exposes async fetch* orchestrators, BootstrapState, SchedulePresets, precomputed local DTO fields, and targeted fetchTaskDetail / openTask', async () => {
    // 2026-11-14T22:00:00Z == 2026-11-15T05:00+07:00 in Asia/Jakarta
    const env = makeEnv('2026-11-14T22:00:00.000Z', 'Asia/Jakarta');
    await updateSettings(env, { locale: 'id', theme: 'dark' });

    const g = await createGroup(env, { name: 'Work' });
    if (!g.ok) throw new Error('g');
    const list = await createList(env, { name: 'Focus', groupId: g.value.id });
    if (!list.ok) throw new Error('list');

    const tStandalone = await createTask(env, { title: 'Inbox item' });
    const tList = await createTask(env, { title: 'List item', listId: list.value.id });
    const tDeleted = await createTask(env, { title: 'Trash item' });
    if (!tStandalone.ok || !tList.ok || !tDeleted.ok) throw new Error('tasks');

    // Give tList a reminder in Asia/Jakarta (2026-11-15T20:00Z -> 2026-11-16 03:00 local)
    await updateTask(env, {
      taskId: tList.value.id,
      dueDate: '2026-11-15',
      reminderAt: '2026-11-15T20:00:00.000Z',
    });
    // Give tStandalone a reminder that becomes missed when clock advances
    await updateTask(env, {
      taskId: tStandalone.value.id,
      reminderAt: '2026-11-14T22:30:00.000Z',
    });
    await createStep(env, { taskId: tList.value.id, title: 'Substep A' });
    await deleteTask(env, { taskId: tDeleted.value.id });

    // Advance clock to 2026-11-14T23:00Z -> 2026-11-15 06:00+07:00
    env.clock.setNow('2026-11-14T23:00:00.000Z');

    const bootstrap = await fetchBootstrapState(
      env.repository,
      env.clock,
      env.notificationScheduler,
    );
    expect(bootstrap).toEqual({
      settings: { locale: 'id', theme: 'dark', schemaVersion: 1 },
      timeZone: 'Asia/Jakarta',
      todayDate: '2026-11-15',
      nowIso: '2026-11-14T23:00:00.000Z',
      notificationPermission: 'granted',
    });

    const presetsSync = getSchedulePresets(env.clock);
    const presetsAsync = await fetchSchedulePresets(env.clock);
    expect(presetsAsync).toEqual(presetsSync);
    expect(presetsAsync.todayDate).toBe('2026-11-15');
    expect(presetsAsync.due.today).toBe('2026-11-15');
    expect(presetsAsync.due.tomorrow).toBe('2026-11-16');

    const snapshotSpy = vi.spyOn(env.repository, 'getSnapshot');
    const allTasksSpy = vi.spyOn(env.repository, 'listAllTasks');
    const allStepsSpy = vi.spyOn(env.repository, 'listAllSteps');

    const detail = await fetchTaskDetail(env.repository, env.clock, tList.value.id);
    expect(detail?.listName).toBe('Focus');
    expect(detail?.reminderLocalParts).toMatchObject({ date: '2026-11-16', time: '03:00' });
    expect(detail?.isOverdue).toBe(false);
    expect(detail?.steps).toHaveLength(1);
    // Targeted reads: fetchTaskDetail must NOT scan full task or step tables
    expect(snapshotSpy).not.toHaveBeenCalled();
    expect(allTasksSpy).not.toHaveBeenCalled();
    expect(allStepsSpy).not.toHaveBeenCalled();

    const [
      sidebarTree,
      counts,
      tasksView,
      listView,
      todayView,
      upcomingView,
      trashEntries,
      missedReminders,
      searchHits,
    ] = await Promise.all([
      fetchSidebarTree(env.repository),
      fetchSidebarCounts(env.repository, env.clock),
      fetchTasksView(env.repository, env.clock),
      fetchListView(env.repository, env.clock, list.value.id),
      fetchTodayView(env.repository, env.clock),
      fetchUpcomingView(env.repository, env.clock),
      fetchTrashEntries(env.repository),
      fetchMissedReminders(env.repository, env.clock),
      fetchSearchResults(env.repository, env.clock, 'List item'),
    ]);

    expect(sidebarTree).toHaveLength(1);
    expect(counts).toEqual({
      tasks: 1,
      today: 1,
      upcoming: 0,
      trash: 1,
      byListId: { [list.value.id]: 1 },
    });
    expect(tasksView.list).toBeNull();
    expect(tasksView.incomplete).toHaveLength(1);
    expect(tasksView.incomplete[0]?.reminderLocalDate).toBe('2026-11-15');
    expect(listView.list?.name).toBe('Focus');
    expect(listView.incomplete[0]?.reminderLocalDate).toBe('2026-11-16');
    expect(todayView.today).toHaveLength(1);
    expect(upcomingView.groups).toHaveLength(0);
    expect(trashEntries).toHaveLength(1);
    expect(missedReminders).toEqual([
      {
        task: expect.objectContaining({ id: tStandalone.value.id }),
        reminderLocalDate: '2026-11-15',
      },
    ]);
    expect(searchHits[0]?.reminderLocalDate).toBe('2026-11-16');

    // Deleting list yields list: null in fetchListView
    await deleteList(env, { listId: list.value.id });
    const deletedListView = await fetchListView(env.repository, env.clock, list.value.id);
    expect(deletedListView.list).toBeNull();

    // openTask marks missed reminder fired and returns { taskId, listId }
    const opened = await openTask({ repository: env.repository, clock: env.clock }, tStandalone.value.id);
    expect(opened).toEqual({ taskId: tStandalone.value.id, listId: null });
    expect(await fetchMissedReminders(env.repository, env.clock)).toEqual([]);
    expect(await openTask({ repository: env.repository, clock: env.clock }, 'missing')).toBeNull();
  });

  it('NFR-PERF-01: computes pure and async views, counts, search, and 500-step detail over 5,000 tasks in under 100 ms', async () => {
    const now = '2026-11-14T14:00:00.000Z';
    const clock = new FakeClock(now, 'UTC');
    const tasks = Array.from({ length: 5000 }, (_, i) => ({
      id: `task-${String(i).padStart(4, '0')}`,
      listId: i % 5 === 0 ? null : `list-${i % 5}`,
      title: i === 4999 ? 'Unique needle task' : `Routine task number ${i}`,
      isCompleted: i % 10 === 0,
      completedAt: i % 10 === 0 ? now : null,
      note: i === 2500 ? 'Hidden needle note' : '',
      dueDate: i % 20 === 2 ? '2026-11-14' : i % 20 === 1 ? '2026-11-16' : null,
      dueTime: null,
      reminderAt: null,
      reminderFiredAt: null,
      position: (i + 1) * 1024,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      deletionBatchId: null,
    }));

    const steps = Array.from({ length: 500 }, (_, s) => ({
      id: `step-${String(s).padStart(3, '0')}`,
      taskId: 'task-0001',
      title: `Checklist step ${s}`,
      isCompleted: s < 200,
      position: (s + 1) * 1024,
      createdAt: now,
      updatedAt: now,
    }));

    const lists = [1, 2, 3, 4].map((n) => ({
      id: `list-${n}`,
      groupId: null,
      name: `List ${n}`,
      position: n * 1024,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      deletionBatchId: null,
    }));

    const snapshot = {
      groups: [],
      lists,
      tasks,
      steps,
      settings: { locale: 'en' as const, theme: 'system' as const, schemaVersion: 1 },
    };

    const start = performance.now();
    const tasksView = getTasksViewData(snapshot, clock);
    const todayView = getTodayViewData(snapshot, clock);
    const upcomingView = getUpcomingViewData(snapshot, clock);
    const counts = getSidebarCounts(snapshot, clock);
    const searchHits = searchTasks(snapshot, 'needle', clock);
    const detail = getTaskDetail(snapshot, 'task-0001', clock);
    const elapsedMs = performance.now() - start;

    expect(tasksView.incomplete.length + tasksView.completed.length).toBe(1000);
    expect(todayView.today.length).toBeGreaterThan(0);
    expect(upcomingView.groups.length).toBeGreaterThan(0);
    expect(counts.tasks).toBeGreaterThan(0);
    expect(searchHits).toHaveLength(2);
    expect(detail?.steps).toHaveLength(500);
    expect(elapsedMs).toBeLessThan(100);

    const repo = new InMemoryRepository(snapshot);
    const asyncStart = performance.now();
    const [aTasks, aToday, aUpcoming, aCounts, aSearch, aDetail] = await Promise.all([
      fetchTasksView(repo, clock),
      fetchTodayView(repo, clock),
      fetchUpcomingView(repo, clock),
      fetchSidebarCounts(repo, clock),
      fetchSearchResults(repo, clock, 'needle'),
      fetchTaskDetail(repo, clock, 'task-0001'),
    ]);
    const asyncElapsedMs = performance.now() - asyncStart;

    expect(aTasks.incomplete.length + aTasks.completed.length).toBe(1000);
    expect(aToday.today.length).toBeGreaterThan(0);
    expect(aUpcoming.groups.length).toBeGreaterThan(0);
    expect(aCounts.tasks).toBeGreaterThan(0);
    expect(aSearch).toHaveLength(2);
    expect(aDetail?.steps).toHaveLength(500);
    expect(asyncElapsedMs).toBeLessThan(100);
  });

  it('fetchWorkspaceFrame projects all requested slices from a single getSnapshot call across all route variants', async () => {
    const env = makeEnv('2026-11-14T10:00:00.000Z', 'UTC');
    const grp = await createGroup(env, { name: 'Work' });
    if (!grp.ok) throw new Error('group');
    const list = await createList(env, { name: 'Sprint', groupId: grp.value.id });
    if (!list.ok) throw new Error('list');

    const tStandalone = await createTask(env, { title: 'Inbox item' });
    const tToday = await createTask(env, { title: 'Today needle', context: { kind: 'today' } });
    const tUpcoming = await createTask(env, { title: 'Tomorrow item', context: { kind: 'upcoming' } });
    const tList = await createTask(env, { title: 'List item', listId: list.value.id });
    const tDeleted = await createTask(env, { title: 'Deleted missed' });
    if (!tStandalone.ok || !tToday.ok || !tUpcoming.ok || !tList.ok || !tDeleted.ok) {
      throw new Error('tasks');
    }

    await updateTask(env, { taskId: tStandalone.value.id, reminderAt: '2026-11-14T11:00:00.000Z' });
    await updateTask(env, { taskId: tDeleted.value.id, reminderAt: '2026-11-14T11:00:00.000Z' });
    await deleteTask(env, { taskId: tDeleted.value.id });
    await createStep(env, { taskId: tList.value.id, title: 'Step one' });
    env.clock.setNow('2026-11-14T12:00:00.000Z');

    const snapshotSpy = vi.spyOn(env.repository, 'getSnapshot');
    const listAllTasksSpy = vi.spyOn(env.repository, 'listAllTasks');
    const listActiveTasksSpy = vi.spyOn(env.repository, 'listActiveTasks');

    const tasksFrame = await fetchWorkspaceFrame(
      env.repository,
      env.clock,
      env.notificationScheduler,
      {
        route: { kind: 'tasks' },
        searchQuery: '',
        selectedTaskId: tList.value.id,
        includeSidebarTree: true,
        includeRouteView: true,
      },
    );

    expect(snapshotSpy).toHaveBeenCalledTimes(1);
    expect(listAllTasksSpy).not.toHaveBeenCalled();
    expect(listActiveTasksSpy).not.toHaveBeenCalled();
    expect(tasksFrame.sidebarTree).toHaveLength(1);
    expect(tasksFrame.counts.byListId[list.value.id]).toBe(1);
    expect(tasksFrame.missedReminders.map((m) => m.task.id)).toEqual([tStandalone.value.id]);
    expect(tasksFrame.selectedTaskDetail?.task.id).toBe(tList.value.id);
    expect(tasksFrame.selectedTaskDetail?.steps).toHaveLength(1);
    expect(tasksFrame.routeView?.kind).toBe('tasks');
    if (tasksFrame.routeView?.kind === 'tasks') {
      expect(tasksFrame.routeView.data.incomplete).toHaveLength(3);
    }

    // Time-sensitive frame omits sidebarTree & non-time-sensitive route projection
    const timeSensitiveFrame = await fetchWorkspaceFrame(
      env.repository,
      env.clock,
      env.notificationScheduler,
      {
        route: { kind: 'trash' },
        searchQuery: '',
        selectedTaskId: null,
        includeSidebarTree: false,
        includeRouteView: false,
      },
    );
    expect(timeSensitiveFrame.sidebarTree).toBeNull();
    expect(timeSensitiveFrame.routeView).toBeNull();
    expect(timeSensitiveFrame.selectedTaskDetail).toBeNull();

    // Remaining route variants: list, today, upcoming, trash, search (empty + hit), settings
    const listFrame = await fetchWorkspaceFrame(env.repository, env.clock, env.notificationScheduler, {
      route: { kind: 'list', listId: list.value.id },
      searchQuery: '',
      selectedTaskId: null,
      includeSidebarTree: false,
      includeRouteView: true,
    });
    expect(listFrame.routeView).toMatchObject({
      kind: 'list',
      listId: list.value.id,
      data: { list: expect.objectContaining({ name: 'Sprint' }) },
    });

    const todayFrame = await fetchWorkspaceFrame(env.repository, env.clock, env.notificationScheduler, {
      route: { kind: 'today' },
      searchQuery: '',
      selectedTaskId: null,
      includeSidebarTree: false,
      includeRouteView: true,
    });
    expect(todayFrame.routeView?.kind === 'today' && todayFrame.routeView.data.today).toHaveLength(1);

    const upcomingFrame = await fetchWorkspaceFrame(env.repository, env.clock, env.notificationScheduler, {
      route: { kind: 'upcoming' },
      searchQuery: '',
      selectedTaskId: null,
      includeSidebarTree: false,
      includeRouteView: true,
    });
    expect(upcomingFrame.routeView?.kind === 'upcoming' && upcomingFrame.routeView.data.groups).toHaveLength(1);

    const trashFrame = await fetchWorkspaceFrame(env.repository, env.clock, env.notificationScheduler, {
      route: { kind: 'trash' },
      searchQuery: '',
      selectedTaskId: null,
      includeSidebarTree: false,
      includeRouteView: true,
    });
    expect(trashFrame.routeView?.kind === 'trash' && trashFrame.routeView.data).toHaveLength(1);

    const emptySearchFrame = await fetchWorkspaceFrame(env.repository, env.clock, env.notificationScheduler, {
      route: { kind: 'search' },
      searchQuery: '   ',
      selectedTaskId: null,
      includeSidebarTree: false,
      includeRouteView: true,
    });
    expect(emptySearchFrame.routeView).toEqual({ kind: 'search', data: [] });

    const hitSearchFrame = await fetchWorkspaceFrame(env.repository, env.clock, env.notificationScheduler, {
      route: { kind: 'search' },
      searchQuery: 'needle',
      selectedTaskId: null,
      includeSidebarTree: false,
      includeRouteView: true,
    });
    expect(
      hitSearchFrame.routeView?.kind === 'search' &&
        hitSearchFrame.routeView.data.map((r) => r.task.id),
    ).toEqual([tToday.value.id]);

    const settingsFrame = await fetchWorkspaceFrame(env.repository, env.clock, env.notificationScheduler, {
      route: { kind: 'settings' },
      searchQuery: '',
      selectedTaskId: null,
      includeSidebarTree: false,
      includeRouteView: true,
    });
    expect(settingsFrame.routeView).toEqual({ kind: 'settings' });
  });
});
