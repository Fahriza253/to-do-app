import { describe, expect, it, vi } from 'vitest';
import {
  createGroup,
  createList,
  createStep,
  createTask,
  deleteGroup,
  deleteTask,
  moveList,
  moveTask,
  openTask,
  reorderRootItem,
  reorderStep,
  reorderTask,
  restoreFromTrash,
  toggleTaskCompletion,
  updateTask,
  executeWriteCommandInSnapshot,
  type WriteCommand,
} from '../../src/application/index.ts';
import { createExportPayload, MIN_POSITION_GAP } from '../../src/domain/index.ts';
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

describe('application atomic mutations & unified reordering', () => {
  it('observes concurrent peer writes inside execute() instead of writing stale reads', async () => {
    const env = makeEnv();
    const list = await createList(env, { name: 'Work' });
    if (!list.ok) throw new Error('list');
    const task = await createTask(env, { title: 'Original' });
    if (!task.ok) throw new Error('task');

    // Intercept the next execute() right before reading tx state to simulate
    // a peer tab deleting the target list after an outer UI read would have seen it active.
    const originalExecute = env.repository.execute.bind(env.repository);
    let injectedPeerDelete = false;
    vi.spyOn(env.repository, 'execute').mockImplementation(async (command) => {
      if (!injectedPeerDelete) {
        injectedPeerDelete = true;
        await originalExecute({
          type: 'list.delete',
          listId: list.value.id,
          batchId: 'peer',
          nowIso: '2026-11-14T14:00:00.000Z',
        });
      }
      return originalExecute(command);
    });

    const moved = await moveTask(env, { taskId: task.value.id, targetListId: list.value.id });
    expect(moved).toEqual({ ok: false, error: { code: 'CONTAINER_DELETED' } });

    const persisted = await env.repository.getTaskById(task.value.id);
    expect(persisted?.listId).toBeNull();
  });

  it('commits small incremental deltas rather than full-snapshot rewrites on routine mutations', async () => {
    const env = makeEnv();
    const t1 = await createTask(env, { title: 'Task 1' });
    const t2 = await createTask(env, { title: 'Task 2' });
    if (!t1.ok || !t2.ok) throw new Error('tasks');

    const originalExecute = env.repository.execute.bind(env.repository);
    const recordedCommands: WriteCommand[] = [];
    const recordedPlans: Array<ReturnType<typeof executeWriteCommandInSnapshot>> = [];
    vi.spyOn(env.repository, 'execute').mockImplementation(async (command) => {
      const snap = await env.repository.getSnapshot();
      recordedCommands.push(command);
      recordedPlans.push(executeWriteCommandInSnapshot(snap, command));
      return originalExecute(command);
    });

    await toggleTaskCompletion(env, { taskId: t1.value.id });

    expect(recordedCommands).toHaveLength(1);
    expect(recordedCommands[0]!.type).toBe('task.toggleCompletion');
    const plan = recordedPlans[0]!;
    expect(plan.commit).toBe(true);
    if (!plan.commit) {
      throw new Error('Expected delta commit');
    }
    expect(plan.delta.tasks?.map((t) => t.id)).toEqual([t1.value.id]);
    expect(plan.delta.groups).toBeUndefined();
    expect(plan.delta.lists).toBeUndefined();
  });

  it('runs NotificationScheduler effects strictly after transaction commit and skips on failure/abort', async () => {
    const env = makeEnv('2026-11-14T10:00:00.000Z');
    env.notificationScheduler.permission = 'default';
    env.notificationScheduler.nextPermissionAfterRequest = 'granted';

    const t1 = await createTask(env, { title: 'Pay bill' });
    if (!t1.ok) throw new Error('task');

    const timeline: string[] = [];
    const originalExecute = env.repository.execute.bind(env.repository);
    vi.spyOn(env.repository, 'execute').mockImplementation(async (command) => {
      timeline.push('tx:start');
      const res = await originalExecute(command);
      timeline.push('tx:committed');
      return res;
    });

    const origReq = env.notificationScheduler.requestPermission.bind(env.notificationScheduler);
    env.notificationScheduler.requestPermission = async () => {
      timeline.push('scheduler:requestPermission');
      return origReq();
    };
    const origSched = env.notificationScheduler.schedule.bind(env.notificationScheduler);
    env.notificationScheduler.schedule = async (id, atIso, title) => {
      timeline.push('scheduler:schedule');
      return origSched(id, atIso, title);
    };
    const origCancel = env.notificationScheduler.cancel.bind(env.notificationScheduler);
    env.notificationScheduler.cancel = async (id) => {
      timeline.push('scheduler:cancel');
      return origCancel(id);
    };

    const res = await updateTask(env, {
      taskId: t1.value.id,
      reminderAt: '2026-11-14T12:00:00.000Z',
    });
    expect(res.ok).toBe(true);
    expect(timeline).toEqual([
      'tx:start',
      'tx:committed',
      'scheduler:requestPermission',
      'scheduler:schedule',
    ]);

    // Failure path (commit: false) must NOT trigger any scheduler calls.
    timeline.length = 0;
    const missing = await updateTask(env, {
      taskId: 'missing-id',
      reminderAt: '2026-11-14T12:00:00.000Z',
    });
    expect(missing).toEqual({ ok: false, error: { code: 'NOT_FOUND' } });
    expect(timeline).toEqual(['tx:start', 'tx:committed']);

    // Rejection path (tx abort) must propagate rejection and suppress post-commit effects.
    vi.spyOn(env.repository, 'execute').mockRejectedValueOnce(new Error('IDB abort'));
    await expect(deleteTask(env, { taskId: t1.value.id })).rejects.toThrow('IDB abort');
    expect(timeline).toEqual(['tx:start', 'tx:committed']);

    // Failed deleteGroup / restoreFromTrash also suppress scheduler calls.
    expect(await deleteGroup(env, { groupId: 'no-group' })).toEqual({
      ok: false,
      error: { code: 'NOT_FOUND' },
    });
    expect(
      await restoreFromTrash(env, { targetType: 'task', targetId: 'no-task' }),
    ).toEqual({ ok: false, error: { code: 'NOT_FOUND' } });
    expect(env.notificationScheduler.cancelledIds).toEqual([]);
  });

  it('acknowledges missed reminders atomically in openTask without writing when none is missed', async () => {
    const env = makeEnv('2026-11-14T10:00:00.000Z');
    const created = await createTask(env, { title: 'Follow up' });
    if (!created.ok) throw new Error('task');

    await updateTask(env, {
      taskId: created.value.id,
      reminderAt: '2026-11-14T11:00:00.000Z',
    });

    const listener = vi.fn();
    env.repository.subscribe(listener);

    // Before reminder time: openTask returns outcome with zero writes/notifications.
    const earlyOpen = await openTask(env, created.value.id);
    expect(earlyOpen).toEqual({ taskId: created.value.id, listId: null });
    expect(listener).not.toHaveBeenCalled();

    // Advance past reminder time: openTask atomically marks reminderFiredAt once.
    env.clock.setNow('2026-11-14T11:05:00.000Z');
    const missedOpen = await openTask(env, created.value.id);
    expect(missedOpen).toEqual({ taskId: created.value.id, listId: null });
    expect(listener).toHaveBeenCalledTimes(1);
    expect((await env.repository.getTaskById(created.value.id))?.reminderFiredAt).toBe(
      '2026-11-14T11:05:00.000Z',
    );

    // Re-opening afterwards is a no-op write.
    await openTask(env, created.value.id);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('reorders consistently with renormalization across root items, group lists, tasks, and steps', async () => {
    const env = makeEnv();

    // 1. Root items (Group + ungrouped Lists)
    const g1 = await createGroup(env, { name: 'Group A' });
    const l1 = await createList(env, { name: 'Root List B' });
    const l2 = await createList(env, { name: 'Root List C' });
    if (!g1.ok || !l1.ok || !l2.ok) throw new Error('root setup');

    await reorderRootItem(env, { itemType: 'list', itemId: l2.value.id, targetIndex: 0 });
    const rootSnap = await env.repository.getSnapshot();
    const sortedRootIds = [
      ...rootSnap.groups.map((g) => ({ id: g.id, position: g.position })),
      ...rootSnap.lists.filter((l) => l.groupId === null).map((l) => ({ id: l.id, position: l.position })),
    ]
      .sort((a, b) => a.position - b.position)
      .map((item) => item.id);
    expect(sortedRootIds).toEqual([l2.value.id, g1.value.id, l1.value.id]);

    // 2. Group child lists (including tight gap triggering renormalization)
    const gl1 = await createList(env, { name: 'Child 1', groupId: g1.value.id });
    const gl2 = await createList(env, { name: 'Child 2', groupId: g1.value.id });
    const gl3 = await createList(env, { name: 'Child 3', groupId: g1.value.id });
    if (!gl1.ok || !gl2.ok || !gl3.ok) throw new Error('group lists');

    const currentSnap = await env.repository.getSnapshot();
    const tightPayload = createExportPayload(
      {
        ...currentSnap,
        lists: currentSnap.lists.map((l) => {
          if (l.id === gl1.value.id) return { ...l, position: 1 };
          if (l.id === gl2.value.id) return { ...l, position: 1 + MIN_POSITION_GAP / 2 };
          if (l.id === gl3.value.id) return { ...l, position: 10 };
          return l;
        }),
      },
      env.clock.now(),
    );
    const seeded = await env.repository.importBackup({
      parsedPayload: tightPayload,
      mode: 'replace',
    });
    expect(seeded.ok).toBe(true);
    const movedGroupList = await moveList(env, {
      listId: gl3.value.id,
      targetGroupId: g1.value.id,
      targetIndex: 1,
    });
    expect(movedGroupList.ok).toBe(true);
    const afterGroupLists = [...(await env.repository.listActiveLists({ groupId: g1.value.id }))].sort(
      (a, b) => a.position - b.position,
    );
    expect(afterGroupLists.map((l) => l.id)).toEqual([gl1.value.id, gl3.value.id, gl2.value.id]);
    expect(afterGroupLists.map((l) => l.position)).toEqual([1024, 2048, 3072]);

    // 3. Tasks in list (clamped out-of-bounds targetIndex & single-tx reorderTask)
    const t1 = await createTask(env, { title: 'T1', listId: gl1.value.id });
    const t2 = await createTask(env, { title: 'T2', listId: gl1.value.id });
    const t3 = await createTask(env, { title: 'T3', listId: gl1.value.id });
    if (!t1.ok || !t2.ok || !t3.ok) throw new Error('tasks');

    await reorderTask(env, { taskId: t3.value.id, targetIndex: -5 });
    await reorderTask(env, { taskId: t1.value.id, targetIndex: 99 });
    const orderedTasks = [...(await env.repository.listActiveTasks({ listId: gl1.value.id }))].sort(
      (a, b) => a.position - b.position,
    );
    expect(orderedTasks.map((t) => t.id)).toEqual([t3.value.id, t2.value.id, t1.value.id]);

    // 4. Steps in task
    const s1 = await createStep(env, { taskId: t1.value.id, title: 'S1' });
    const s2 = await createStep(env, { taskId: t1.value.id, title: 'S2' });
    const s3 = await createStep(env, { taskId: t1.value.id, title: 'S3' });
    if (!s1.ok || !s2.ok || !s3.ok) throw new Error('steps');

    await reorderStep(env, { stepId: s3.value.id, targetIndex: 1 });
    const orderedSteps = [...(await env.repository.listStepsByTaskId(t1.value.id))].sort(
      (a, b) => a.position - b.position,
    );
    expect(orderedSteps.map((s) => s.id)).toEqual([s1.value.id, s3.value.id, s2.value.id]);
  });
});
