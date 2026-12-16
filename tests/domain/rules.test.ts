import { describe, expect, it } from 'vitest';
import {
  applyTaskCompletion,
  computeReorder,
  createDefaultSettings,
  isReminderMissed,
  isTaskOverdue,
  mergeBackupData,
  planExpiredTrashPurge,
  planGroupSoftDelete,
  planRestore,
  validateAndMigrateBackup,
  validateDueDateTime,
  validateGroupName,
  validateReminderInstant,
  validateTaskNote,
  validateTaskTitle,
  UTC_PROJECTOR,
  type Group,
  type List,
  type Task,
} from '../../src/domain/index.ts';
import { intlTimeZoneProjector } from '../../src/infrastructure/index.ts';

function makeGroup(overrides: Partial<Group> = {}): Group {
  return {
    id: 'g1',
    name: 'Work',
    position: 1024,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    deletedAt: null,
    deletionBatchId: null,
    ...overrides,
  };
}

function makeList(overrides: Partial<List> = {}): List {
  return {
    id: 'l1',
    groupId: 'g1',
    name: 'List A',
    position: 1024,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    deletedAt: null,
    deletionBatchId: null,
    ...overrides,
  };
}

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: 't1',
    listId: 'l1',
    title: 'Task 1',
    isCompleted: false,
    completedAt: null,
    note: '',
    dueDate: null,
    dueTime: null,
    reminderAt: null,
    reminderFiredAt: null,
    position: 1024,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    deletedAt: null,
    deletionBatchId: null,
    ...overrides,
  };
}

describe('domain/entities & invariants (BR-02, INV-3, INV-4)', () => {
  it('BR-02 / INV-4: trims names and enforces length limits', () => {
    expect(validateGroupName('  Work  ')).toEqual({ ok: true, value: 'Work' });
    expect(validateGroupName('   ')).toEqual({ ok: false, error: 'NAME_EMPTY' });
    expect(validateGroupName('a'.repeat(101))).toEqual({ ok: false, error: 'NAME_TOO_LONG' });

    expect(validateTaskTitle('  Buy milk ')).toEqual({ ok: true, value: 'Buy milk' });
    expect(validateTaskTitle('')).toEqual({ ok: false, error: 'TITLE_EMPTY' });
    expect(validateTaskTitle('x'.repeat(501))).toEqual({ ok: false, error: 'TITLE_TOO_LONG' });

    expect(validateTaskNote('n'.repeat(10_001))).toEqual({ ok: false, error: 'NOTE_TOO_LONG' });
  });

  it('INV-3: rejects dueTime when dueDate is null', () => {
    expect(validateDueDateTime(null, '09:00')).toEqual({
      ok: false,
      error: 'DUE_TIME_WITHOUT_DATE',
    });
    expect(validateDueDateTime('2026-11-14', '09:00')).toEqual({
      ok: true,
      value: { dueDate: '2026-11-14', dueTime: '09:00' },
    });
  });
});

describe('domain/rules/ordering (BR-11)', () => {
  it('BR-11: inserts midpoint between neighbors and renormalizes when gap < 1e-6', () => {
    const res = computeReorder(
      [
        { id: 'a', position: 1024 },
        { id: 'b', position: 2048 },
      ],
      'c',
      1,
    );
    expect(res.renormalized).toBe(false);
    expect(res.updates).toEqual([{ id: 'c', position: 1536 }]);

    const tight = computeReorder(
      [
        { id: 'a', position: 1024 },
        { id: 'b', position: 1024 + 1e-6 },
      ],
      'c',
      1,
    );
    expect(tight.renormalized).toBe(true);
    expect(tight.updates).toEqual([
      { id: 'a', position: 1024 },
      { id: 'c', position: 2048 },
      { id: 'b', position: 3072 },
    ]);
  });
});

describe('domain/rules/delete-cascade (BR-03, BR-04, BR-05)', () => {
  it('BR-03: deleting a group preserves earlier Trash timestamps and batch IDs', () => {
    const g = makeGroup();
    const lActive = makeList({ id: 'l1', groupId: 'g1' });
    const lAlreadyDeleted = makeList({
      id: 'l2',
      groupId: 'g1',
      deletedAt: '2026-11-02T00:00:00.000Z',
      deletionBatchId: 'old-batch',
    });
    const tActive = makeTask({ id: 't1', listId: 'l1' });
    const tInOldList = makeTask({
      id: 't2',
      listId: 'l2',
      deletedAt: '2026-11-02T00:00:00.000Z',
      deletionBatchId: 'old-batch',
    });

    const plan = planGroupSoftDelete(
      'g1',
      { groups: [g], lists: [lActive, lAlreadyDeleted], tasks: [tActive, tInOldList], steps: [] },
      '2026-11-14T10:00:00.000Z',
      'new-batch',
    );

    expect(plan).not.toBeNull();
    expect(plan!.updatedLists.map((l) => l.id)).toEqual(['l1']);
    expect(plan!.updatedTasks.map((t) => t.id)).toEqual(['t1']);
    expect(plan!.affectedListCount).toBe(1);
    expect(plan!.affectedTaskCount).toBe(1);
  });

  it('BR-04 / AC-05: restoring a list whose parent group is still in Trash detaches it to root', () => {
    const g = makeGroup({
      deletedAt: '2026-11-10T00:00:00.000Z',
      deletionBatchId: 'batch-group',
    });
    const l = makeList({
      groupId: 'g1',
      deletedAt: '2026-11-09T00:00:00.000Z',
      deletionBatchId: 'batch-list',
    });
    const t = makeTask({
      listId: 'l1',
      deletedAt: '2026-11-09T00:00:00.000Z',
      deletionBatchId: 'batch-list',
    });

    const restore = planRestore(
      'list',
      'l1',
      { groups: [g], lists: [l], tasks: [t], steps: [] },
      '2026-11-14T10:00:00.000Z',
    );

    expect(restore).not.toBeNull();
    expect(restore!.detachedToRoot).toBe(true);
    expect(restore!.detachedKind).toBe('list');
    expect(restore!.updatedLists[0]?.groupId).toBeNull();
    expect(restore!.updatedLists[0]?.deletedAt).toBeNull();
    expect(restore!.updatedTasks[0]?.listId).toBe('l1');
    expect(restore!.updatedTasks[0]?.deletedAt).toBeNull();
  });

  it('BR-04: restoring a task whose parent list is still in Trash detaches it to standalone Tasks', () => {
    const l = makeList({
      id: 'l1',
      groupId: null,
      deletedAt: '2026-11-10T00:00:00.000Z',
      deletionBatchId: 'batch-list',
    });
    const t = makeTask({
      id: 't1',
      listId: 'l1',
      deletedAt: '2026-11-09T00:00:00.000Z',
      deletionBatchId: 'batch-task',
    });

    const restore = planRestore(
      'task',
      't1',
      { groups: [], lists: [l], tasks: [t], steps: [] },
      '2026-11-14T10:00:00.000Z',
    );

    expect(restore).not.toBeNull();
    expect(restore!.detachedToRoot).toBe(true);
    expect(restore!.detachedKind).toBe('task');
    expect(restore!.updatedTasks[0]?.listId).toBeNull();
    expect(restore!.updatedTasks[0]?.deletedAt).toBeNull();
  });

  it('BR-05: auto-purge collects entities deleted >= 30 days ago and their descendants', () => {
    const expiredGroup = makeGroup({
      id: 'g-old',
      deletedAt: '2026-10-15T09:00:00.000Z',
      deletionBatchId: 'b1',
    });
    const recentTask = makeTask({
      id: 't-new',
      listId: null,
      deletedAt: '2026-11-01T09:00:00.000Z',
      deletionBatchId: 'b2',
    });
    const childList = makeList({
      id: 'l-old',
      groupId: 'g-old',
      deletedAt: '2026-10-15T09:00:00.000Z',
      deletionBatchId: 'b1',
    });

    const purge = planExpiredTrashPurge(
      { groups: [expiredGroup], lists: [childList], tasks: [recentTask], steps: [] },
      '2026-11-14T09:00:00.000Z',
    );
    expect(purge.groupIds).toEqual(['g-old']);
    expect(purge.listIds).toEqual(['l-old']);
    expect(purge.taskIds).toEqual([]);
  });
});

describe('domain/rules/overdue & reminders & completion (BR-06, BR-08, BR-10, BR-15)', () => {
  it('BR-10 / AC-10: evaluates overdue accurately for past dates, today with time, and today without time', () => {
    const now = '2026-11-14T14:00:00.000Z';
    expect(isTaskOverdue(makeTask({ dueDate: '2026-11-13', dueTime: null }), now, 'UTC', UTC_PROJECTOR)).toBe(true);
    expect(isTaskOverdue(makeTask({ dueDate: '2026-11-14', dueTime: '08:00' }), now, 'UTC', UTC_PROJECTOR)).toBe(true);
    expect(isTaskOverdue(makeTask({ dueDate: '2026-11-14', dueTime: null }), now, 'UTC', UTC_PROJECTOR)).toBe(false);
    expect(isTaskOverdue(makeTask({ dueDate: '2026-11-14', dueTime: '18:00' }), now, 'UTC', UTC_PROJECTOR)).toBe(false);
    expect(
      isTaskOverdue(makeTask({ dueDate: '2026-11-13', isCompleted: true }), now, 'UTC', UTC_PROJECTOR),
    ).toBe(false);

    // 2026-11-14T18:00:00.000Z is 2026-11-15 01:00 in Asia/Jakarta (+07:00)
    expect(
      isTaskOverdue(
        makeTask({ dueDate: '2026-11-14', dueTime: null }),
        '2026-11-14T18:00:00.000Z',
        'Asia/Jakarta',
        intlTimeZoneProjector,
      ),
    ).toBe(true);
  });

  it('BR-08: rejects non-future reminder instants', () => {
    const now = '2026-11-14T14:00:00.000Z';
    expect(validateReminderInstant('2026-11-14T14:00:00.000Z', now)).toEqual({
      ok: false,
      error: 'REMINDER_IN_PAST',
    });
    expect(validateReminderInstant('2026-11-14T14:01:00.000Z', now)).toEqual({
      ok: true,
      value: '2026-11-14T14:01:00.000Z',
    });
  });

  it('BR-06 / BR-15: un-completing a task whose reminder already passed marks reminderFiredAt', () => {
    const task = makeTask({
      isCompleted: true,
      completedAt: '2026-11-14T10:00:00.000Z',
      reminderAt: '2026-11-14T12:00:00.000Z',
      reminderFiredAt: null,
    });
    const reopened = applyTaskCompletion(task, false, '2026-11-14T14:00:00.000Z');
    expect(reopened.isCompleted).toBe(false);
    expect(reopened.reminderFiredAt).toBe('2026-11-14T14:00:00.000Z');
    expect(isReminderMissed(reopened, '2026-11-14T14:00:00.000Z')).toBe(false);
  });
});

describe('domain/rules/backup (FR-DAT-04 to FR-DAT-06, INV-1)', () => {
  it('FR-DAT-06: rejects newer schemaVersion', () => {
    const res = validateAndMigrateBackup(
      {
        schemaVersion: 99,
        exportedAt: '2026-11-14T00:00:00.000Z',
        settings: { locale: 'en', theme: 'system' },
        groups: [],
        lists: [],
        tasks: [],
        steps: [],
      },
      { groups: [], lists: [], tasks: [], steps: [] },
      'replace',
    );
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error[0]?.code).toBe('NEWER_SCHEMA_VERSION');
    }
  });

  it('FR-DAT-05 / INV-1: rejects broken references and active children of deleted parents', () => {
    const res = validateAndMigrateBackup(
      {
        schemaVersion: 1,
        exportedAt: '2026-11-14T00:00:00.000Z',
        settings: { locale: 'en', theme: 'system' },
        groups: [],
        lists: [
          makeList({ id: 'l1', groupId: null, deletedAt: '2026-11-10T00:00:00.000Z' }),
        ],
        tasks: [makeTask({ id: 't1', listId: 'l1', deletedAt: null })],
        steps: [],
      },
      { groups: [], lists: [], tasks: [], steps: [] },
      'replace',
    );
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.some((p) => p.code === 'ACTIVE_CHILD_DELETED_PARENT')).toBe(true);
    }
  });

  it('FR-DAT-04: merges entities by id with later updatedAt winning', () => {
    const existing = {
      settings: createDefaultSettings('en'),
      groups: [],
      lists: [],
      tasks: [
        makeTask({
          id: 't1',
          listId: null,
          title: 'Older local',
          updatedAt: '2026-11-10T00:00:00.000Z',
        }),
        makeTask({
          id: 't2',
          listId: null,
          title: 'Newer local',
          updatedAt: '2026-11-12T00:00:00.000Z',
        }),
      ],
      steps: [],
    };
    const incoming = {
      settings: createDefaultSettings('id'),
      groups: [],
      lists: [],
      tasks: [
        makeTask({
          id: 't1',
          listId: null,
          title: 'Newer import',
          updatedAt: '2026-11-11T00:00:00.000Z',
        }),
        makeTask({
          id: 't2',
          listId: null,
          title: 'Older import',
          updatedAt: '2026-11-11T00:00:00.000Z',
        }),
        makeTask({
          id: 't3',
          listId: null,
          title: 'Only in import',
          updatedAt: '2026-11-11T00:00:00.000Z',
        }),
      ],
      steps: [],
    };

    const merged = mergeBackupData(existing, incoming);
    const byId = new Map(merged.tasks.map((t) => [t.id, t.title]));
    expect(byId.get('t1')).toBe('Newer import');
    expect(byId.get('t2')).toBe('Newer local');
    expect(byId.get('t3')).toBe('Only in import');
  });

  it('FR-DAT-06: migrates schemaVersion 0 backup to current schemaVersion 1 with defaults', () => {
    const res = validateAndMigrateBackup(
      {
        schemaVersion: 0,
        exportedAt: '2026-11-14T00:00:00.000Z',
        settings: { locale: 'id' },
        groups: [],
        lists: [],
        tasks: [
          {
            id: 't-legacy',
            title: 'Legacy task',
            isCompleted: false,
            position: 1024,
            createdAt: '2026-11-01T00:00:00.000Z',
            updatedAt: '2026-11-01T00:00:00.000Z',
          },
        ],
        steps: [],
      },
      { groups: [], lists: [], tasks: [], steps: [] },
      'replace',
    );
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.settings.schemaVersion).toBe(1);
      expect(res.value.settings.locale).toBe('id');
      expect(res.value.settings.theme).toBe('system');
      expect(res.value.tasks[0]?.note).toBe('');
      expect(res.value.tasks[0]?.listId).toBeNull();
      expect(res.value.tasks[0]?.deletedAt).toBeNull();
    }
  });

  it('FR-DAT-05 / INV-1: rejects merge that would leave active list under newer deleted local group', () => {
    const existingGroupDeleted = makeGroup({
      id: 'g1',
      deletedAt: '2026-11-12T00:00:00.000Z',
      updatedAt: '2026-11-12T00:00:00.000Z',
      deletionBatchId: 'b1',
    });
    const res = validateAndMigrateBackup(
      {
        schemaVersion: 1,
        exportedAt: '2026-11-14T00:00:00.000Z',
        settings: { locale: 'en', theme: 'system' },
        groups: [
          makeGroup({
            id: 'g1',
            deletedAt: null,
            updatedAt: '2026-11-10T00:00:00.000Z',
          }),
        ],
        lists: [
          makeList({
            id: 'l-new',
            groupId: 'g1',
            deletedAt: null,
            updatedAt: '2026-11-13T00:00:00.000Z',
          }),
        ],
        tasks: [],
        steps: [],
      },
      { groups: [existingGroupDeleted], lists: [], tasks: [], steps: [] },
      'merge',
    );
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.some((p) => p.code === 'ACTIVE_CHILD_DELETED_PARENT')).toBe(true);
    }
  });

  it('FR-DAT-05 / BR-06: rejects inconsistent task isCompleted and completedAt on import', () => {
    const completedWithoutTimestamp = validateAndMigrateBackup(
      {
        schemaVersion: 1,
        exportedAt: '2026-11-14T00:00:00.000Z',
        settings: { locale: 'en', theme: 'system' },
        groups: [],
        lists: [],
        tasks: [
          makeTask({
            id: 't-bad-1',
            listId: null,
            isCompleted: true,
            completedAt: null,
          }),
        ],
        steps: [],
      },
      { groups: [], lists: [], tasks: [], steps: [] },
      'replace',
    );
    expect(completedWithoutTimestamp.ok).toBe(false);
    if (!completedWithoutTimestamp.ok) {
      expect(completedWithoutTimestamp.error[0]?.code).toBe('INVARIANT_VIOLATION');
      expect(completedWithoutTimestamp.error[0]?.reason).toBe('INCONSISTENT_COMPLETION');
    }

    const incompleteWithTimestamp = validateAndMigrateBackup(
      {
        schemaVersion: 1,
        exportedAt: '2026-11-14T00:00:00.000Z',
        settings: { locale: 'en', theme: 'system' },
        groups: [],
        lists: [],
        tasks: [
          makeTask({
            id: 't-bad-2',
            listId: null,
            isCompleted: false,
            completedAt: '2026-11-14T00:00:00.000Z',
          }),
        ],
        steps: [],
      },
      { groups: [], lists: [], tasks: [], steps: [] },
      'replace',
    );
    expect(incompleteWithTimestamp.ok).toBe(false);
    if (!incompleteWithTimestamp.ok) {
      expect(incompleteWithTimestamp.error[0]?.code).toBe('INVARIANT_VIOLATION');
      expect(incompleteWithTimestamp.error[0]?.reason).toBe('INCONSISTENT_COMPLETION');
    }
  });

  it('FR-DAT-06: rejects v0 backup when settings is present and non-object, while defaulting omitted v0 settings', () => {
    const corruptSettings = validateAndMigrateBackup(
      {
        schemaVersion: 0,
        exportedAt: '2026-11-14T00:00:00.000Z',
        settings: 'corrupted',
        groups: [],
        lists: [],
        tasks: [],
        steps: [],
      },
      { groups: [], lists: [], tasks: [], steps: [] },
      'replace',
    );
    expect(corruptSettings.ok).toBe(false);
    if (!corruptSettings.ok) {
      expect(corruptSettings.error[0]?.code).toBe('INVALID_FIELD');
      expect(corruptSettings.error[0]?.reason).toBe('INVALID_SETTINGS');
    }

    const omittedSettings = validateAndMigrateBackup(
      {
        schemaVersion: 0,
        exportedAt: '2026-11-14T00:00:00.000Z',
        groups: [],
        lists: [],
        tasks: [],
        steps: [],
      },
      { groups: [], lists: [], tasks: [], steps: [] },
      'replace',
    );
    expect(omittedSettings.ok).toBe(true);
    if (omittedSettings.ok) {
      expect(omittedSettings.value.settings).toEqual({
        locale: 'en',
        theme: 'system',
        schemaVersion: 1,
      });
    }
  });

  it('FR-DAT-05: normalizes non-Z ISO timestamps to canonical UTC Z and tolerates device clock skew', () => {
    const res = validateAndMigrateBackup(
      {
        schemaVersion: 1,
        exportedAt: '2026-11-14T08:00:00+07:00',
        settings: { locale: 'en', theme: 'system' },
        groups: [
          makeGroup({
            id: 'g1',
            createdAt: '2026-11-14T09:00:00+02:00',
            updatedAt: '2026-11-14T06:00:00+02:00', // earlier than createdAt (clock skew)
          }),
        ],
        lists: [
          makeList({
            id: 'l1',
            groupId: 'g1',
            createdAt: '2026-11-14T10:00:00+07:00',
            updatedAt: '2026-11-14T11:00:00+07:00',
            deletedAt: null,
          }),
        ],
        tasks: [
          makeTask({
            id: 't1',
            listId: 'l1',
            isCompleted: true,
            completedAt: '2026-11-14T12:00:00+07:00',
            reminderAt: '2026-11-14T15:00:00+07:00',
            reminderFiredAt: '2026-11-14T13:00:00+07:00',
            createdAt: '2026-11-14T08:00:00+07:00',
            updatedAt: '2026-11-14T12:00:00+07:00',
          }),
        ],
        steps: [
          {
            id: 's1',
            taskId: 't1',
            title: 'Step 1',
            isCompleted: false,
            position: 1024,
            createdAt: '2026-11-14T08:00:00+07:00',
            updatedAt: '2026-11-14T09:00:00+07:00',
          },
        ],
      },
      { groups: [], lists: [], tasks: [], steps: [] },
      'replace',
    );

    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.groups[0]?.createdAt).toBe('2026-11-14T07:00:00.000Z');
      expect(res.value.groups[0]?.updatedAt).toBe('2026-11-14T04:00:00.000Z');
      expect(res.value.lists[0]?.createdAt).toBe('2026-11-14T03:00:00.000Z');
      expect(res.value.tasks[0]?.completedAt).toBe('2026-11-14T05:00:00.000Z');
      expect(res.value.tasks[0]?.reminderAt).toBe('2026-11-14T08:00:00.000Z');
      expect(res.value.tasks[0]?.reminderFiredAt).toBe('2026-11-14T06:00:00.000Z');
      expect(res.value.steps[0]?.updatedAt).toBe('2026-11-14T02:00:00.000Z');
    }
  });
});

