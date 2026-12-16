import { describe, expect, it, vi } from 'vitest';
import {
  createGroup,
  createList,
  createStep,
  createTask,
  deleteGroup,
  deleteList,
  deleteStep,
  deleteTask,
  emptyTrash,
  exportBackup,
  getMissedReminders,
  getSidebarCounts,
  getTasksViewData,
  getTrashEntries,
  groupUngroupedLists,
  importBackupFromJson,
  markReminderFired,
  moveList,
  moveTask,
  promoteStepToTask,
  purgeTrashItem,
  renameGroup,
  renameList,
  reorderRootItem,
  reorderStep,
  reorderTask,
  reschedulePendingReminders,
  restoreDeletedStep,
  restoreFromTrash,
  runAutoPurge,
  toggleStepCompletion,
  toggleTaskCompletion,
  updateSettings,
  updateStepTitle,
  updateTask,
} from '../../src/application/index.ts';
import {
  FakeClock,
  FakeFileGateway,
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
    fileGateway: new FakeFileGateway(),
  };
}

describe('application/use-cases (M1 core)', () => {
  it('AC-01 / FR-TSK-01 / FR-TSK-02: creates standalone task without any group or list', async () => {
    const env = makeEnv();
    const res = await createTask(env, { title: '  Buy milk  ', context: { kind: 'tasks' } });
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(res.value.listId).toBeNull();
    expect(res.value.title).toBe('Buy milk');

    const snap = await env.repository.getSnapshot();
    expect(snap.groups).toHaveLength(0);
    expect(snap.lists).toHaveLength(0);
    expect(getTasksViewData(snap, env.clock).incomplete).toHaveLength(1);
  });

  it('BR-13: quick-add from Today sets dueDate=today and Upcoming sets dueDate=tomorrow', async () => {
    const env = makeEnv('2026-11-14T10:00:00.000Z', 'UTC');
    const todayRes = await createTask(env, { title: 'Due today', context: { kind: 'today' } });
    const upcomingRes = await createTask(env, {
      title: 'Due tomorrow',
      context: { kind: 'upcoming' },
    });

    expect(todayRes.ok && todayRes.value.dueDate).toBe('2026-11-14');
    expect(upcomingRes.ok && upcomingRes.value.dueDate).toBe('2026-11-15');
  });

  it('AC-02 / FR-TSK-08 / BR-12: moves task to list and back to standalone, rejects deleted list', async () => {
    const env = makeEnv();
    const listRes = await createList(env, { name: 'Home' });
    const taskRes = await createTask(env, { title: 'Buy milk' });
    expect(listRes.ok && taskRes.ok).toBe(true);
    if (!listRes.ok || !taskRes.ok) return;

    const moved = await moveTask(env, { taskId: taskRes.value.id, targetListId: listRes.value.id });
    expect(moved).toEqual({
      ok: true,
      value: {
        task: expect.objectContaining({ id: taskRes.value.id, listId: listRes.value.id }),
        targetListName: 'Home',
      },
    });

    const movedBack = await moveTask(env, { taskId: taskRes.value.id, targetListId: null });
    expect(movedBack).toEqual({
      ok: true,
      value: {
        task: expect.objectContaining({ id: taskRes.value.id, listId: null }),
        targetListName: null,
      },
    });

    await deleteList(env, { listId: listRes.value.id });
    const movedToDeleted = await moveTask(env, {
      taskId: taskRes.value.id,
      targetListId: listRes.value.id,
    });
    expect(movedToDeleted).toEqual({ ok: false, error: { code: 'CONTAINER_DELETED' } });
  });

  it('AC-03 / AC-04 / FR-GRP-03: soft-deletes group with lists and tasks, then restores whole batch', async () => {
    const env = makeEnv();
    const g = await createGroup(env, { name: 'Work' });
    if (!g.ok) throw new Error('group');
    const lA = await createList(env, { name: 'A', groupId: g.value.id });
    const lB = await createList(env, { name: 'B', groupId: g.value.id });
    if (!lA.ok || !lB.ok) throw new Error('lists');
    const t1 = await createTask(env, { title: 'T1', listId: lA.value.id });
    const t2 = await createTask(env, { title: 'T2', listId: lA.value.id });
    const t3 = await createTask(env, { title: 'T3', listId: lB.value.id });
    expect(t1.ok && t2.ok && t3.ok).toBe(true);

    const del = await deleteGroup(env, { groupId: g.value.id });
    expect(del.ok).toBe(true);
    if (del.ok) {
      expect(del.value.affectedListCount).toBe(2);
      expect(del.value.affectedTaskCount).toBe(3);
    }

    const snapAfterDelete = await env.repository.getSnapshot();
    const trash = getTrashEntries(snapAfterDelete);
    expect(trash).toHaveLength(1);
    expect(trash[0]?.childListCount).toBe(2);
    expect(trash[0]?.childTaskCount).toBe(3);

    const restore = await restoreFromTrash(env, { targetType: 'group', targetId: g.value.id });
    expect(restore).toEqual({
      ok: true,
      value: {
        detachedToRoot: false,
        detachedKind: null,
        restoredTaskIds: ['id-0004', 'id-0005', 'id-0006'],
      },
    });
    const snapAfterRestore = await env.repository.getSnapshot();
    expect(getTrashEntries(snapAfterRestore)).toHaveLength(0);
    expect(getSidebarCounts(snapAfterRestore, env.clock).byListId[lA.value.id]).toBe(2);
  });

  it('AC-05 / BR-04: restoring individually deleted list after group deletion detaches list to root', async () => {
    const env = makeEnv();
    const g = await createGroup(env, { name: 'Work' });
    if (!g.ok) throw new Error('group');
    const lA = await createList(env, { name: 'A', groupId: g.value.id });
    if (!lA.ok) throw new Error('list');

    await deleteList(env, { listId: lA.value.id });
    env.clock.advanceMinutes(1);
    await deleteGroup(env, { groupId: g.value.id });

    const restore = await restoreFromTrash(env, { targetType: 'list', targetId: lA.value.id });
    expect(restore.ok && restore.value.detachedToRoot).toBe(true);

    const snap = await env.repository.getSnapshot();
    const restoredList = snap.lists.find((l) => l.id === lA.value.id);
    expect(restoredList?.groupId).toBeNull();
    expect(restoredList?.deletedAt).toBeNull();
  });

  it('FR-LST-06 / FR-LST-08 / FR-GRP-05: reorders root items, moves list, groups two ungrouped lists', async () => {
    const env = makeEnv();
    const g1 = await createGroup(env, { name: 'G1' });
    const l1 = await createList(env, { name: 'L1' });
    const l2 = await createList(env, { name: 'L2' });
    if (!g1.ok || !l1.ok || !l2.ok) throw new Error('setup');

    await renameGroup(env, { groupId: g1.value.id, name: 'G1 Renamed' });
    await renameList(env, { listId: l1.value.id, name: 'L1 Renamed' });

    const reorder = await reorderRootItem(env, {
      itemType: 'list',
      itemId: l2.value.id,
      targetIndex: 0,
    });
    expect(reorder.ok).toBe(true);

    const grouped = await groupUngroupedLists(env, {
      sourceListId: l1.value.id,
      targetListId: l2.value.id,
      groupName: 'Combined',
    });
    expect(grouped.ok).toBe(true);
    if (grouped.ok) {
      expect(grouped.value.lists.every((l) => l.groupId === grouped.value.group.id)).toBe(true);
    }

    const movedOut = await moveList(env, { listId: l1.value.id, targetGroupId: null, targetIndex: 0 });
    expect(movedOut).toEqual({
      ok: true,
      value: {
        list: expect.objectContaining({ id: l1.value.id, groupId: null }),
        targetGroupName: null,
      },
    });

    const movedInto = await moveList(env, {
      listId: l1.value.id,
      targetGroupId: g1.value.id,
      targetIndex: 0,
    });
    expect(movedInto).toEqual({
      ok: true,
      value: {
        list: expect.objectContaining({ id: l1.value.id, groupId: g1.value.id }),
        targetGroupName: 'G1 Renamed',
      },
    });
  });

  it('AC-06 / FR-STP-01 to FR-STP-08: steps CRUD, undo, reorder, promote, and task independence', async () => {
    const env = makeEnv();
    const taskRes = await createTask(env, { title: 'Big task' });
    if (!taskRes.ok) throw new Error('task');

    const stepIds: string[] = [];
    for (let i = 1; i <= 50; i++) {
      const s = await createStep(env, { taskId: taskRes.value.id, title: `Step ${i}` });
      expect(s.ok).toBe(true);
      if (s.ok) stepIds.push(s.value.id);
    }
    for (let i = 0; i < 20; i++) {
      await toggleStepCompletion(env, { stepId: stepIds[i]! });
    }

    const snap = await env.repository.getSnapshot();
    const view = getTasksViewData(snap, env.clock);
    expect(view.incomplete).toHaveLength(1);
    expect(view.incomplete[0]?.steps).toEqual({ completed: 20, total: 50 });

    await updateStepTitle(env, { stepId: stepIds[0]!, title: 'Step 1 updated' });
    await reorderStep(env, { stepId: stepIds[0]!, targetIndex: 2 });

    const deletedStep = await deleteStep(env, { stepId: stepIds[49]! });
    expect(deletedStep.ok).toBe(true);
    if (deletedStep.ok) {
      const restored = await restoreDeletedStep(env, { step: deletedStep.value });
      expect(restored.ok).toBe(true);
    }

    const promoted = await promoteStepToTask(env, { stepId: stepIds[48]! });
    expect(promoted.ok && promoted.value.listId).toBeNull();
  });

  it('AC-08 / AC-09 / FR-REM-07 / FR-DUE-03: reminders, contextual permission, cancellation, missed banner', async () => {
    const env = makeEnv('2026-11-14T10:00:00.000Z', 'UTC');
    env.notificationScheduler.permission = 'default';
    env.notificationScheduler.nextPermissionAfterRequest = 'granted';

    const t = await createTask(env, { title: 'Call Alice' });
    if (!t.ok) throw new Error('task');

    // Setting reminder requests permission contextually (FR-REM-07)
    const upd = await updateTask(env, {
      taskId: t.value.id,
      dueDate: '2026-11-14',
      dueTime: '15:00',
      reminderAt: '2026-11-14T12:00:00.000Z',
    });
    expect(upd.ok).toBe(true);
    expect(env.notificationScheduler.requestCalls).toBe(1);
    expect(env.notificationScheduler.scheduled.has(t.value.id)).toBe(true);

    // Removing due date also removes due time (FR-DUE-03)
    const clearDue = await updateTask(env, { taskId: t.value.id, dueDate: null });
    expect(clearDue.ok && clearDue.value.task.dueTime).toBeNull();

    // Completing task cancels pending notification (AC-09)
    await toggleTaskCompletion(env, { taskId: t.value.id, isCompleted: true });
    expect(env.notificationScheduler.scheduled.has(t.value.id)).toBe(false);
    expect(env.notificationScheduler.cancelledIds).toContain(t.value.id);

    // Another task whose reminder passes while closed shows in Missed Reminders (AC-08)
    const t2 = await createTask(env, { title: 'Missed one' });
    if (!t2.ok) throw new Error('t2');
    await updateTask(env, { taskId: t2.value.id, reminderAt: '2026-11-14T11:00:00.000Z' });
    env.clock.setNow('2026-11-14T13:00:00.000Z');

    let snap = await env.repository.getSnapshot();
    expect(getMissedReminders(snap, env.clock.now()).map((x) => x.id)).toEqual([t2.value.id]);

    await markReminderFired(env, { taskIds: [t2.value.id] });
    snap = await env.repository.getSnapshot();
    expect(getMissedReminders(snap, env.clock.now())).toHaveLength(0);
  });

  it('FR-REM-05 / FR-REM-07 / BR-06 / BR-08 / BR-09 / NFR-REM: startup reschedule, denied permission save, past validation, uncomplete past reminder', async () => {
    const env = makeEnv('2026-11-14T10:00:00.000Z', 'UTC');
    env.notificationScheduler.permission = 'denied';

    const tFuture = await createTask(env, { title: 'Future reminder' });
    const tCompleted = await createTask(env, { title: 'Completed reminder' });
    if (!tFuture.ok || !tCompleted.ok) throw new Error('tasks');

    // Past reminder rejected (BR-08)
    const pastErr = await updateTask(env, {
      taskId: tFuture.value.id,
      reminderAt: '2026-11-14T09:59:00.000Z',
    });
    expect(pastErr).toEqual({ ok: false, error: { code: 'REMINDER_IN_PAST' } });

    // Denied permission still saves reminder and does not touch dueDate (FR-REM-07, BR-09)
    const savedDenied = await updateTask(env, {
      taskId: tFuture.value.id,
      reminderAt: '2026-11-14T12:00:00.000Z',
    });
    expect(savedDenied.ok).toBe(true);
    if (savedDenied.ok) {
      expect(savedDenied.value.notificationPermission).toBe('denied');
      expect(savedDenied.value.task.dueDate).toBeNull();
    }
    expect(env.notificationScheduler.scheduled.size).toBe(0);

    // Completed task with future reminder must not be rescheduled (BR-06)
    await updateTask(env, {
      taskId: tCompleted.value.id,
      reminderAt: '2026-11-14T13:00:00.000Z',
    });
    await toggleTaskCompletion(env, { taskId: tCompleted.value.id, isCompleted: true });

    // On startup when permission is granted, only active incomplete future tasks are scheduled
    env.notificationScheduler.permission = 'granted';
    const scheduledCount = await reschedulePendingReminders(env);
    expect(scheduledCount).toBe(1);
    expect(env.notificationScheduler.scheduled.has(tFuture.value.id)).toBe(true);
    expect(env.notificationScheduler.scheduled.has(tCompleted.value.id)).toBe(false);

    // BR-06: uncompleting a task whose reminderAt already passed treats it as fired (not re-delivered)
    env.clock.setNow('2026-11-14T14:00:00.000Z');
    await toggleTaskCompletion(env, { taskId: tCompleted.value.id, isCompleted: false });
    const afterUncomplete = (await env.repository.getSnapshot()).tasks.find(
      (x) => x.id === tCompleted.value.id,
    );
    expect(afterUncomplete?.reminderAt).toBe('2026-11-14T13:00:00.000Z');
    expect(afterUncomplete?.reminderFiredAt).toBe('2026-11-14T14:00:00.000Z');
  });

  it('FR-TRS-04 / FR-TRS-05: purgeTrashItem, emptyTrash, and 30-day auto-purge', async () => {
    const env = makeEnv('2026-10-01T10:00:00.000Z', 'UTC');
    const oldTask = await createTask(env, { title: 'Old' });
    const recentTask = await createTask(env, { title: 'Recent' });
    if (!oldTask.ok || !recentTask.ok) throw new Error('tasks');

    await deleteTask(env, { taskId: oldTask.value.id });
    env.clock.setNow('2026-11-10T10:00:00.000Z');
    await deleteTask(env, { taskId: recentTask.value.id });

    env.clock.setNow('2026-11-14T10:00:00.000Z');
    const purged = await runAutoPurge(env);
    expect(purged).toBe(1);

    const remainingTrash = getTrashEntries(await env.repository.getSnapshot());
    expect(remainingTrash.map((e) => e.id)).toEqual([recentTask.value.id]);

    await emptyTrash(env);
    expect(getTrashEntries(await env.repository.getSnapshot())).toHaveLength(0);

    // Single item purge
    const another = await createTask(env, { title: 'Single' });
    if (!another.ok) throw new Error('another');
    await deleteTask(env, { taskId: another.value.id });
    const singlePurge = await purgeTrashItem(env, {
      targetType: 'task',
      targetId: another.value.id,
    });
    expect(singlePurge.ok).toBe(true);
    expect(getTrashEntries(await env.repository.getSnapshot())).toHaveLength(0);
  });

  it('AC-12 / FR-DAT-01..05 / FR-LOC-03..05: export, atomic import replace/merge, and settings', async () => {
    const env = makeEnv('2026-11-14T08:00:00.000Z', 'UTC');
    await updateSettings(env, { locale: 'id', theme: 'dark' });
    await createTask(env, { title: 'Exported task' });

    const exp = await exportBackup(env);
    expect(exp).toEqual({ ok: true, value: 'todo-backup-2026-11-14.json' });
    const savedJson = env.fileGateway.savedFiles[0]?.content ?? '';

    const cleanEnv = makeEnv('2026-11-14T09:00:00.000Z', 'UTC');
    await createTask(cleanEnv, { title: 'Pre-existing' });

    // Invalid JSON leaves data untouched
    const bad = await importBackupFromJson(cleanEnv, { rawJson: '{bad', mode: 'replace' });
    expect(bad).toEqual({ ok: false, error: { code: 'INVALID_JSON' } });
    expect((await cleanEnv.repository.getSnapshot()).tasks).toHaveLength(1);

    // Replace restores exact backup
    const replaced = await importBackupFromJson(cleanEnv, { rawJson: savedJson, mode: 'replace' });
    expect(replaced).toEqual({ ok: true, value: { importedTaskCount: 1 } });
    const snap = await cleanEnv.repository.getSnapshot();
    expect(snap.tasks[0]?.title).toBe('Exported task');
    expect(snap.settings.locale).toBe('id');
    expect(snap.settings.theme).toBe('dark');

    // FR-DAT-04 Merge mode preserves local-only items, imports incoming-only items, and resolves conflicts by updatedAt
    const mergeEnv = makeEnv('2026-11-14T10:00:00.000Z', 'UTC');
    const localOnly = await createTask(mergeEnv, { title: 'Local only' });
    const shared = await createTask(mergeEnv, { title: 'Local older title' });
    if (!localOnly.ok || !shared.ok) throw new Error('setup');

    const incomingPayload = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2026-11-14T12:00:00.000Z',
      settings: { locale: 'en', theme: 'system' },
      groups: [],
      lists: [],
      tasks: [
        {
          ...shared.value,
          title: 'Imported newer title',
          updatedAt: '2026-11-14T11:30:00.000Z',
        },
        {
          id: 'imported-only',
          listId: null,
          title: 'Imported only',
          isCompleted: false,
          completedAt: null,
          note: '',
          dueDate: null,
          dueTime: null,
          reminderAt: null,
          reminderFiredAt: null,
          position: 3072,
          createdAt: '2026-11-14T11:00:00.000Z',
          updatedAt: '2026-11-14T11:00:00.000Z',
          deletedAt: null,
          deletionBatchId: null,
        },
      ],
      steps: [],
    });

    const mergeRes = await importBackupFromJson(mergeEnv, {
      rawJson: incomingPayload,
      mode: 'merge',
    });
    expect(mergeRes.ok).toBe(true);
    const mergedSnap = await mergeEnv.repository.getSnapshot();
    const mergedTitles = new Map(mergedSnap.tasks.map((t) => [t.id, t.title]));
    expect(mergedTitles.get(localOnly.value.id)).toBe('Local only');
    expect(mergedTitles.get(shared.value.id)).toBe('Imported newer title');
    expect(mergedTitles.get('imported-only')).toBe('Imported only');

    // FR-DAT-06 Newer schema version rejected without mutating existing data
    const newerRes = await importBackupFromJson(mergeEnv, {
      rawJson: JSON.stringify({
        schemaVersion: 99,
        exportedAt: '2026-11-14T12:00:00.000Z',
        settings: { locale: 'en', theme: 'system' },
        groups: [],
        lists: [],
        tasks: [],
        steps: [],
      }),
      mode: 'replace',
    });
    expect(newerRes).toEqual({ ok: false, error: { code: 'NEWER_SCHEMA_VERSION' } });
    expect((await mergeEnv.repository.getSnapshot()).tasks).toHaveLength(3);
  });

  it('FR-TSK-09: reorders tasks within a list', async () => {
    const env = makeEnv();
    const t1 = await createTask(env, { title: 'First' });
    const t2 = await createTask(env, { title: 'Second' });
    if (!t1.ok || !t2.ok) throw new Error('tasks');

    await reorderTask(env, { taskId: t2.value.id, targetIndex: 0 });
    const view = getTasksViewData(await env.repository.getSnapshot(), env.clock);
    expect(view.incomplete.map((i) => i.task.title)).toEqual(['Second', 'First']);
  });

  it('uses granular Repository reads (zero getSnapshot calls) for routine CRUD, reorder, settings, and reminders', async () => {
    const env = makeEnv('2026-11-14T10:00:00.000Z', 'UTC');
    const snapshotSpy = vi.spyOn(env.repository, 'getSnapshot');

    const g = await createGroup(env, { name: 'Work' });
    const l1 = await createList(env, { name: 'Inbox' });
    const l2 = await createList(env, { name: 'Projects' });
    if (!g.ok || !l1.ok || !l2.ok) throw new Error('setup');

    await renameGroup(env, { groupId: g.value.id, name: 'Work+' });
    await reorderRootItem(env, { itemType: 'list', itemId: l2.value.id, targetIndex: 0 });
    await renameList(env, { listId: l1.value.id, name: 'Inbox+' });
    await moveList(env, { listId: l1.value.id, targetGroupId: g.value.id });
    await moveList(env, { listId: l1.value.id, targetGroupId: null });
    await groupUngroupedLists(env, {
      sourceListId: l1.value.id,
      targetListId: l2.value.id,
      groupName: 'Bundle',
    });

    const t1 = await createTask(env, { title: 'Task A', listId: l1.value.id });
    const t2 = await createTask(env, { title: 'Task B', context: { kind: 'today' } });
    if (!t1.ok || !t2.ok) throw new Error('tasks');

    await updateTask(env, {
      taskId: t1.value.id,
      title: 'Task A+',
      reminderAt: '2026-11-14T12:00:00.000Z',
    });
    await toggleTaskCompletion(env, { taskId: t1.value.id });
    await moveTask(env, { taskId: t2.value.id, targetListId: l1.value.id });
    await reorderTask(env, { taskId: t2.value.id, targetIndex: 0 });

    const s1 = await createStep(env, { taskId: t2.value.id, title: 'Step 1' });
    const s2 = await createStep(env, { taskId: t2.value.id, title: 'Step 2' });
    if (!s1.ok || !s2.ok) throw new Error('steps');

    await updateStepTitle(env, { stepId: s1.value.id, title: 'Step 1+' });
    await toggleStepCompletion(env, { stepId: s1.value.id });
    await reorderStep(env, { stepId: s2.value.id, targetIndex: 0 });
    const deletedStep = await deleteStep(env, { stepId: s1.value.id });
    if (!deletedStep.ok) throw new Error('deleteStep');
    await restoreDeletedStep(env, { step: deletedStep.value });
    await promoteStepToTask(env, { stepId: s2.value.id });

    await updateSettings(env, { locale: 'id', theme: 'dark' });
    const fired = await markReminderFired(env, { taskIds: [t2.value.id, t2.value.id] });
    expect(fired.ok).toBe(true);
    await reschedulePendingReminders(env);
    await deleteTask(env, { taskId: t1.value.id });

    expect(snapshotSpy).not.toHaveBeenCalled();
  });

  it('exportBackup resolves backup filename date via clock.todayDate() in local timezone', async () => {
    // 2026-11-14T22:00:00Z is 2026-11-15T05:00+07:00 in Asia/Jakarta
    const env = makeEnv('2026-11-14T22:00:00.000Z', 'Asia/Jakarta');
    const res = await exportBackup(env);
    expect(res).toEqual({ ok: true, value: 'todo-backup-2026-11-15.json' });
  });

  it('FR-DAT-01: exportBackup returns ok(null) on user cancel and err(EXPORT_FAILED) when FileGateway fails', async () => {
    const cancelledEnv = makeEnv();
    cancelledEnv.fileGateway.saveTextFile = async () => ({ status: 'cancelled' });
    expect(await exportBackup(cancelledEnv)).toEqual({ ok: true, value: null });

    const writeErrEnv = makeEnv();
    writeErrEnv.fileGateway.saveTextFile = async () => ({ status: 'write_error' });
    expect(await exportBackup(writeErrEnv)).toEqual({
      ok: false,
      error: { code: 'EXPORT_FAILED' },
    });

    const thrownEnv = makeEnv();
    thrownEnv.fileGateway.saveTextFile = async () => {
      throw new Error('Disk full');
    };
    expect(await exportBackup(thrownEnv)).toEqual({
      ok: false,
      error: { code: 'EXPORT_FAILED' },
    });
  });

  it('FR-DAT-02..05: importBackupFromJson commits data atomically and isolates NotificationScheduler failures', async () => {
    const env = makeEnv('2026-11-14T10:00:00.000Z', 'UTC');
    await createTask(env, { title: 'Old task' });

    const incoming = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2026-11-14T10:00:00.000Z',
      settings: { locale: 'en', theme: 'system' },
      groups: [],
      lists: [],
      tasks: [
        {
          id: 't-fail-rem',
          listId: null,
          title: 'Fails schedule',
          isCompleted: false,
          completedAt: null,
          note: '',
          dueDate: null,
          dueTime: null,
          reminderAt: '2026-11-14T12:00:00.000Z',
          reminderFiredAt: null,
          position: 1024,
          createdAt: '2026-11-14T09:00:00.000Z',
          updatedAt: '2026-11-14T09:00:00.000Z',
          deletedAt: null,
          deletionBatchId: null,
        },
        {
          id: 't-ok-rem',
          listId: null,
          title: 'Succeeds schedule',
          isCompleted: false,
          completedAt: null,
          note: '',
          dueDate: null,
          dueTime: null,
          reminderAt: '2026-11-14T13:00:00.000Z',
          reminderFiredAt: null,
          position: 2048,
          createdAt: '2026-11-14T09:00:00.000Z',
          updatedAt: '2026-11-14T09:00:00.000Z',
          deletedAt: null,
          deletionBatchId: null,
        },
      ],
      steps: [],
    });

    const origSchedule = env.notificationScheduler.schedule.bind(env.notificationScheduler);
    env.notificationScheduler.schedule = async (taskId, atIso, title) => {
      if (taskId === 't-fail-rem') {
        throw new Error('Scheduler unavailable');
      }
      await origSchedule(taskId, atIso, title);
    };

    const res = await importBackupFromJson(env, { rawJson: incoming, mode: 'replace' });
    expect(res).toEqual({ ok: true, value: { importedTaskCount: 2 } });

    const snap = await env.repository.getSnapshot();
    expect(snap.tasks.map((t) => t.id).sort()).toEqual(['t-fail-rem', 't-ok-rem']);
    expect(env.notificationScheduler.scheduled.has('t-ok-rem')).toBe(true);
  });
});

