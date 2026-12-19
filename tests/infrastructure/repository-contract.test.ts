import Dexie from 'dexie';
import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppSnapshot, Repository, WriteCommand } from '../../src/application/index.ts';
import {
  createDefaultSettings,
  createExportPayload,
  type Group,
  type List,
  type Settings,
  type Step,
  type Task,
} from '../../src/domain/index.ts';
import { DexieRepository } from '../../src/infrastructure/index.ts';
import {
  DB_NAME,
  DB_VERSION,
  SETTINGS_KEY,
  TodoDexieDb,
} from '../../src/infrastructure/web/todo-dexie-db.ts';
import { InMemoryRepository } from '../fakes/in-memory-ports.ts';

function makeGroup(overrides: Partial<Group> & { readonly id: string }): Group {
  return {
    name: `Group ${overrides.id}`,
    position: 1024,
    createdAt: '2026-11-14T10:00:00.000Z',
    updatedAt: '2026-11-14T10:00:00.000Z',
    deletedAt: null,
    deletionBatchId: null,
    ...overrides,
  };
}

function makeList(overrides: Partial<List> & { readonly id: string }): List {
  return {
    groupId: null,
    name: `List ${overrides.id}`,
    position: 1024,
    createdAt: '2026-11-14T10:00:00.000Z',
    updatedAt: '2026-11-14T10:00:00.000Z',
    deletedAt: null,
    deletionBatchId: null,
    ...overrides,
  };
}

function makeTask(overrides: Partial<Task> & { readonly id: string }): Task {
  return {
    listId: null,
    title: `Task ${overrides.id}`,
    isCompleted: false,
    completedAt: null,
    note: '',
    dueDate: null,
    dueTime: null,
    reminderAt: null,
    reminderFiredAt: null,
    position: 1024,
    createdAt: '2026-11-14T10:00:00.000Z',
    updatedAt: '2026-11-14T10:00:00.000Z',
    deletedAt: null,
    deletionBatchId: null,
    ...overrides,
  };
}

function makeStep(overrides: Partial<Step> & { readonly id: string; readonly taskId: string }): Step {
  return {
    title: `Step ${overrides.id}`,
    isCompleted: false,
    position: 1024,
    createdAt: '2026-11-14T10:00:00.000Z',
    updatedAt: '2026-11-14T10:00:00.000Z',
    ...overrides,
  };
}

function assertPlainSerializable(value: unknown, path = '$'): void {
  if (typeof value === 'function' || typeof value === 'symbol') {
    throw new Error(`Non-serializable value (${typeof value}) at ${path}`);
  }
  if (value === null || typeof value !== 'object') {
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => assertPlainSerializable(item, `${path}[${index}]`));
    return;
  }
  for (const [key, entry] of Object.entries(value)) {
    assertPlainSerializable(entry, `${path}.${key}`);
  }
  // Confirm JSON round-trip succeeds without throwing.
  JSON.parse(JSON.stringify(value));
}

async function execSerializable<C extends WriteCommand>(repo: Repository, command: C) {
  assertPlainSerializable(command, `command(${command.type})`);
  const res = await repo.execute(command);
  assertPlainSerializable(res, `result(${command.type})`);
  return res;
}

interface FakeChannelInstance {
  readonly name: string;
  onmessage: ((ev: MessageEvent<unknown>) => void) | null;
  closed: boolean;
  postMessage(data: unknown): void;
  close(): void;
}

interface FakeIdbEnv {
  readonly idb: IDBFactory;
  readonly counts: {
    readTx: number;
    writeTx: number;
    channelClose: number;
    broadcasts: number;
  };
  seed(data: Partial<AppSnapshot>): Promise<void>;
  seedRawLegacyDb(data: Partial<AppSnapshot>): Promise<void>;
  writePeer(data: Partial<AppSnapshot>): Promise<void>;
  peerBroadcast(payload: { readonly sender: string; readonly type: string }): void;
}

async function openRawLegacyDb(idb: IDBFactory): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = idb.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      const groupsStore = db.createObjectStore('groups', { keyPath: 'id' });
      groupsStore.createIndex('deletedAt', 'deletedAt', { unique: false });

      const listsStore = db.createObjectStore('lists', { keyPath: 'id' });
      listsStore.createIndex('groupId', 'groupId', { unique: false });
      listsStore.createIndex('deletedAt', 'deletedAt', { unique: false });

      const tasksStore = db.createObjectStore('tasks', { keyPath: 'id' });
      tasksStore.createIndex('listId', 'listId', { unique: false });
      tasksStore.createIndex('deletedAt', 'deletedAt', { unique: false });

      const stepsStore = db.createObjectStore('steps', { keyPath: 'id' });
      stepsStore.createIndex('taskId', 'taskId', { unique: false });

      db.createObjectStore('settings', { keyPath: 'key' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open legacy raw IDB'));
  });
}

async function writeToRawLegacyDb(db: IDBDatabase, data: Partial<AppSnapshot>): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['groups', 'lists', 'tasks', 'steps', 'settings'], 'readwrite');
    if (data.groups) {
      const store = tx.objectStore('groups');
      for (const g of data.groups) store.put({ ...g });
    }
    if (data.lists) {
      const store = tx.objectStore('lists');
      for (const l of data.lists) store.put({ ...l });
    }
    if (data.tasks) {
      const store = tx.objectStore('tasks');
      for (const t of data.tasks) store.put({ ...t });
    }
    if (data.steps) {
      const store = tx.objectStore('steps');
      for (const s of data.steps) store.put({ ...s });
    }
    if (data.settings) {
      tx.objectStore('settings').put({ ...data.settings, key: SETTINGS_KEY });
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Raw IDB seed failed'));
    tx.onabort = () => reject(tx.error ?? new Error('Raw IDB seed aborted'));
  });
}

function createFakeIdbEnv(): FakeIdbEnv {
  const idb = new IDBFactory();

  const counts = {
    readTx: 0,
    writeTx: 0,
    channelClose: 0,
    broadcasts: 0,
  };

  const channels = new Set<FakeChannelInstance>();

  class FakeBroadcastChannel implements FakeChannelInstance {
    readonly name: string;
    onmessage: ((ev: MessageEvent<unknown>) => void) | null = null;
    closed = false;

    constructor(name: string) {
      this.name = name;
      channels.add(this);
    }

    postMessage(data: unknown): void {
      if (this.closed) return;
      counts.broadcasts += 1;
      for (const ch of channels) {
        if (ch !== this && !ch.closed && ch.name === this.name && ch.onmessage) {
          ch.onmessage({ data } as MessageEvent<unknown>);
        }
      }
    }

    close(): void {
      if (this.closed) return;
      this.closed = true;
      counts.channelClose += 1;
      channels.delete(this);
    }
  }

  Dexie.dependencies.indexedDB = idb;
  Dexie.dependencies.IDBKeyRange = IDBKeyRange;
  vi.stubGlobal('indexedDB', idb);
  vi.stubGlobal('IDBKeyRange', IDBKeyRange);
  vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);

  const originalTransaction = TodoDexieDb.prototype.transaction;
  vi.spyOn(TodoDexieDb.prototype, 'transaction').mockImplementation(function (
    this: TodoDexieDb,
    ...args: Parameters<TodoDexieDb['transaction']>
  ) {
    const mode = args[0];
    if (mode === 'r' || mode === 'r!' || mode === 'r?') {
      counts.readTx += 1;
    } else {
      counts.writeTx += 1;
    }
    return originalTransaction.apply(this, args);
  });

  async function seed(data: Partial<AppSnapshot>): Promise<void> {
    const db = new TodoDexieDb(DB_NAME);
    try {
      await db.open();
      await db.transaction('rw', [db.groups, db.lists, db.tasks, db.steps, db.settings], async () => {
        if (data.groups) {
          await db.groups.clear();
          if (data.groups.length) await db.groups.bulkPut([...data.groups]);
        }
        if (data.lists) {
          await db.lists.clear();
          if (data.lists.length) await db.lists.bulkPut([...data.lists]);
        }
        if (data.tasks) {
          await db.tasks.clear();
          if (data.tasks.length) await db.tasks.bulkPut([...data.tasks]);
        }
        if (data.steps) {
          await db.steps.clear();
          if (data.steps.length) await db.steps.bulkPut([...data.steps]);
        }
        if (data.settings) {
          await db.settings.put({ ...data.settings, key: SETTINGS_KEY });
        }
      });
    } finally {
      db.close();
    }
    // Reset counts so assertions only track repository operations after seeding.
    counts.readTx = 0;
    counts.writeTx = 0;
  }

  async function writePeer(data: Partial<AppSnapshot>): Promise<void> {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      // Omit version so raw IDB opens the existing DB at whatever version Dexie set (e.g. 10).
      const req = idb.open(DB_NAME);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error ?? new Error('Failed to open peer raw IDB'));
    });
    try {
      await writeToRawLegacyDb(db, data);
    } finally {
      db.close();
    }
  }

  async function seedRawLegacyDb(data: Partial<AppSnapshot>): Promise<void> {
    const db = await openRawLegacyDb(idb);
    try {
      await writeToRawLegacyDb(db, data);
    } finally {
      db.close();
    }
  }

  return {
    idb,
    counts,
    seed,
    seedRawLegacyDb,
    writePeer,
    peerBroadcast(payload) {
      for (const ch of channels) {
        if (!ch.closed && ch.onmessage) {
          ch.onmessage({ data: payload } as MessageEvent<unknown>);
        }
      }
    },
  };
}

const originalDexieIndexedDB = Dexie.dependencies.indexedDB;
const originalDexieIDBKeyRange = Dexie.dependencies.IDBKeyRange;

describe('Repository contract (InMemoryRepository & DexieRepository)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    Dexie.dependencies.indexedDB = originalDexieIndexedDB;
    Dexie.dependencies.IDBKeyRange = originalDexieIDBKeyRange;
  });

  const adapters: Array<{
    readonly name: string;
    create(initial?: Partial<AppSnapshot>): Promise<{
      readonly repo: Repository;
      readonly env?: FakeIdbEnv;
    }>;
  }> = [
    {
      name: 'InMemoryRepository',
      create: async (initial) => ({
        repo: new InMemoryRepository(initial),
      }),
    },
    {
      name: 'DexieRepository',
      create: async (initial) => {
        const env = createFakeIdbEnv();
        if (initial) await env.seed(initial);
        return {
          repo: new DexieRepository(),
          env,
        };
      },
    },
  ];

  describe.each(adapters)('$name contract compliance', ({ create }) => {
    it('supports granular single-entity reads including soft-deleted items and missing null', async () => {
      const gActive = makeGroup({ id: 'g1' });
      const gDeleted = makeGroup({
        id: 'g2',
        deletedAt: '2026-11-14T11:00:00.000Z',
        deletionBatchId: 'b1',
      });
      const lActive = makeList({ id: 'l1', groupId: 'g1' });
      const lDeleted = makeList({
        id: 'l2',
        groupId: 'g2',
        deletedAt: '2026-11-14T11:00:00.000Z',
        deletionBatchId: 'b1',
      });
      const tActive = makeTask({ id: 't1', listId: 'l1' });
      const tDeleted = makeTask({
        id: 't2',
        listId: 'l2',
        deletedAt: '2026-11-14T11:00:00.000Z',
        deletionBatchId: 'b1',
      });
      const s1 = makeStep({ id: 's1', taskId: 't1' });
      const settings: Settings = { locale: 'id', theme: 'dark', schemaVersion: 1 };

      const { repo } = await create({
        groups: [gActive, gDeleted],
        lists: [lActive, lDeleted],
        tasks: [tActive, tDeleted],
        steps: [s1],
        settings,
      });

      expect(await repo.getGroupById('g1')).toEqual(gActive);
      expect(await repo.getGroupById('g2')).toEqual(gDeleted);
      expect(await repo.getGroupById('missing')).toBeNull();

      expect(await repo.getListById('l1')).toEqual(lActive);
      expect(await repo.getListById('l2')).toEqual(lDeleted);
      expect(await repo.getListById('missing')).toBeNull();

      expect(await repo.getTaskById('t1')).toEqual(tActive);
      expect(await repo.getTaskById('t2')).toEqual(tDeleted);
      expect(await repo.getTaskById('missing')).toBeNull();

      expect(await repo.getStepById('s1')).toEqual(s1);
      expect(await repo.getStepById('missing')).toBeNull();

      expect(await repo.getSettings()).toEqual(settings);
      repo.dispose?.();
    });

    it('filters active collections by scope (including null vs omitted) and excludes soft-deleted entities', async () => {
      const gActive = makeGroup({ id: 'g1' });
      const gDeleted = makeGroup({
        id: 'g-del',
        deletedAt: '2026-11-14T11:00:00.000Z',
        deletionBatchId: 'b1',
      });
      const lRoot = makeList({ id: 'l-root', groupId: null });
      const lInGroup = makeList({ id: 'l-g1', groupId: 'g1' });
      const lDeletedRoot = makeList({
        id: 'l-del',
        groupId: null,
        deletedAt: '2026-11-14T11:00:00.000Z',
        deletionBatchId: 'b2',
      });
      const tStandalone = makeTask({ id: 't-root', listId: null });
      const tInList = makeTask({ id: 't-l1', listId: 'l-g1' });
      const tDeletedStandalone = makeTask({
        id: 't-del-root',
        listId: null,
        deletedAt: '2026-11-14T11:00:00.000Z',
        deletionBatchId: 'b3',
      });
      const tDeletedInList = makeTask({
        id: 't-del-l1',
        listId: 'l-g1',
        deletedAt: '2026-11-14T11:00:00.000Z',
        deletionBatchId: 'b4',
      });
      const s1 = makeStep({ id: 's1', taskId: 't-root' });
      const s2 = makeStep({ id: 's2', taskId: 't-l1' });

      const { repo } = await create({
        groups: [gActive, gDeleted],
        lists: [lRoot, lInGroup, lDeletedRoot],
        tasks: [tStandalone, tInList, tDeletedStandalone, tDeletedInList],
        steps: [s1, s2],
      });

      expect((await repo.listActiveGroups()).map((g) => g.id)).toEqual(['g1']);

      expect((await repo.listActiveLists()).map((l) => l.id).sort()).toEqual(['l-g1', 'l-root']);
      expect((await repo.listActiveLists({ groupId: null })).map((l) => l.id)).toEqual(['l-root']);
      expect((await repo.listActiveLists({ groupId: 'g1' })).map((l) => l.id)).toEqual(['l-g1']);

      expect((await repo.listActiveTasks()).map((t) => t.id).sort()).toEqual(['t-l1', 't-root']);
      expect((await repo.listActiveTasks({ listId: null })).map((t) => t.id)).toEqual(['t-root']);
      expect((await repo.listActiveTasks({ listId: 'l-g1' })).map((t) => t.id)).toEqual(['t-l1']);

      expect((await repo.listStepsByTaskId('t-root')).map((s) => s.id)).toEqual(['s1']);
      expect((await repo.listStepsByTaskId('unknown')).map((s) => s.id)).toEqual([]);

      expect((await repo.listAllGroups()).map((g) => g.id).sort()).toEqual(['g-del', 'g1']);
      expect((await repo.listAllLists()).map((l) => l.id).sort()).toEqual([
        'l-del',
        'l-g1',
        'l-root',
      ]);
      expect((await repo.listAllTasks()).map((t) => t.id).sort()).toEqual([
        't-del-l1',
        't-del-root',
        't-l1',
        't-root',
      ]);
      expect((await repo.listAllSteps()).map((s) => s.id).sort()).toEqual(['s1', 's2']);

      repo.dispose?.();
    });

    it('executes group, root.reorder, and list commands with stateful checks and reminder effects', async () => {
      const now = '2026-11-14T12:00:00.000Z';
      const deletedGroup = makeGroup({
        id: 'g-deleted',
        deletedAt: '2026-11-14T11:00:00.000Z',
        deletionBatchId: 'b-old',
      });
      const { repo } = await create({ groups: [deletedGroup] });
      const listener = vi.fn();
      repo.subscribe(listener);

      const g1Res = await execSerializable(repo, {
        type: 'group.create',
        id: 'g1',
        name: 'Work',
        nowIso: now,
      });
      expect(g1Res.ok).toBe(true);
      if (!g1Res.ok) throw new Error('expected ok');
      expect(g1Res.value.value.name).toBe('Work');

      const renameRes = await execSerializable(repo, {
        type: 'group.rename',
        groupId: 'g1',
        name: 'Projects',
        nowIso: now,
      });
      expect(renameRes.ok).toBe(true);
      if (renameRes.ok) expect(renameRes.value.value.name).toBe('Projects');

      // Stateful rejections leave state and listeners untouched.
      listener.mockClear();
      expect(
        await execSerializable(repo, {
          type: 'group.rename',
          groupId: 'missing',
          name: 'Nope',
          nowIso: now,
        }),
      ).toEqual({ ok: false, error: { code: 'NOT_FOUND' } });
      expect(
        await execSerializable(repo, {
          type: 'list.create',
          id: 'l-bad',
          name: 'In Deleted',
          groupId: 'g-deleted',
          nowIso: now,
        }),
      ).toEqual({ ok: false, error: { code: 'CONTAINER_DELETED' } });
      expect(listener).not.toHaveBeenCalled();

      const l1Res = await execSerializable(repo, {
        type: 'list.create',
        id: 'l1',
        name: 'Alpha',
        groupId: null,
        nowIso: now,
      });
      const l2Res = await execSerializable(repo, {
        type: 'list.create',
        id: 'l2',
        name: 'Beta',
        groupId: null,
        nowIso: now,
      });
      expect(l1Res.ok && l2Res.ok).toBe(true);

      expect(
        await execSerializable(repo, {
          type: 'list.rename',
          listId: 'l1',
          name: 'Alpha Prime',
          nowIso: now,
        }),
      ).toMatchObject({ ok: true, value: { value: { name: 'Alpha Prime' } } });

      expect(
        await execSerializable(repo, {
          type: 'root.reorder',
          itemType: 'list',
          itemId: 'l2',
          targetIndex: 0,
          nowIso: now,
        }),
      ).toMatchObject({ ok: true });

      const activeGroups = await repo.listActiveGroups();
      const l2After = await repo.getListById('l2');
      expect(l2After!.position).toBeLessThan(activeGroups[0]!.position);

      expect(
        await execSerializable(repo, {
          type: 'list.groupUngrouped',
          groupId: 'g2',
          sourceListId: 'l1',
          targetListId: 'l1',
          groupName: 'Self',
          nowIso: now,
        }),
      ).toEqual({ ok: false, error: { code: 'INVALID_MOVE_TARGET' } });

      const groupedRes = await execSerializable(repo, {
        type: 'list.groupUngrouped',
        groupId: 'g2',
        sourceListId: 'l1',
        targetListId: 'l2',
        groupName: 'Paired',
        nowIso: now,
      });
      expect(groupedRes.ok).toBe(true);
      if (groupedRes.ok) {
        expect(groupedRes.value.value.group.id).toBe('g2');
        expect(groupedRes.value.value.lists.map((l) => l.groupId)).toEqual(['g2', 'g2']);
      }

      const moveToGroup = await execSerializable(repo, {
        type: 'list.move',
        listId: 'l1',
        targetGroupId: 'g1',
        targetIndex: 0,
        nowIso: now,
      });
      expect(moveToGroup.ok).toBe(true);
      if (moveToGroup.ok) {
        expect(moveToGroup.value.value.list.groupId).toBe('g1');
        expect(moveToGroup.value.value.targetGroupName).toBe('Projects');
      }

      // Create task with future reminder inside l1 and cascade soft-delete through group.delete.
      await execSerializable(repo, {
        type: 'task.create',
        id: 't-in-g1',
        title: 'Cascade me',
        listId: 'l1',
        dueDate: '2026-12-01',
        nowIso: now,
      });
      await execSerializable(repo, {
        type: 'task.update',
        taskId: 't-in-g1',
        reminderAt: '2026-12-01T09:00:00.000Z',
        nowIso: now,
      });

      const delGroupRes = await execSerializable(repo, {
        type: 'group.delete',
        groupId: 'g1',
        batchId: 'batch-g1',
        nowIso: now,
      });
      expect(delGroupRes.ok).toBe(true);
      if (delGroupRes.ok) {
        expect(delGroupRes.value.value).toEqual({
          batchId: 'batch-g1',
          affectedListCount: 1,
          affectedTaskCount: 1,
        });
        expect(delGroupRes.value.effects.cancelTaskIds).toEqual(['t-in-g1']);
      }

      // Cascade soft-delete list with task.
      await execSerializable(repo, {
        type: 'task.create',
        id: 't-in-l2',
        title: 'Cascade list task',
        listId: 'l2',
        dueDate: null,
        nowIso: now,
      });
      const delListRes = await execSerializable(repo, {
        type: 'list.delete',
        listId: 'l2',
        batchId: 'batch-l2',
        nowIso: now,
      });
      expect(delListRes.ok).toBe(true);
      if (delListRes.ok) {
        expect(delListRes.value.value).toEqual({
          batchId: 'batch-l2',
          affectedTaskCount: 1,
        });
        expect(delListRes.value.effects.cancelTaskIds).toEqual(['t-in-l2']);
      }

      repo.dispose?.();
    });

    it('executes task and step commands with reminder effects and stateful error handling', async () => {
      const now = '2026-11-14T12:00:00.000Z';
      const futureReminder = '2026-11-15T09:00:00.000Z';
      const l1 = makeList({ id: 'l1' });
      const lDeleted = makeList({
        id: 'l-deleted',
        deletedAt: '2026-11-14T10:00:00.000Z',
        deletionBatchId: 'b0',
      });
      const { repo } = await create({ lists: [l1, lDeleted] });

      expect(
        await execSerializable(repo, {
          type: 'task.create',
          id: 't-bad',
          title: 'Bad container',
          listId: 'l-deleted',
          dueDate: null,
          nowIso: now,
        }),
      ).toEqual({ ok: false, error: { code: 'CONTAINER_DELETED' } });

      const t1 = await execSerializable(repo, {
        type: 'task.create',
        id: 't1',
        title: 'First',
        listId: null,
        dueDate: '2026-11-15',
        nowIso: now,
      });
      const t2 = await execSerializable(repo, {
        type: 'task.create',
        id: 't2',
        title: 'Second',
        listId: null,
        dueDate: null,
        nowIso: now,
      });
      expect(t1.ok && t2.ok).toBe(true);

      // Past reminder is rejected without mutating task.
      expect(
        await execSerializable(repo, {
          type: 'task.update',
          taskId: 't1',
          reminderAt: '2026-11-14T11:00:00.000Z',
          nowIso: now,
        }),
      ).toEqual({ ok: false, error: { code: 'REMINDER_IN_PAST' } });

      // Setting new future reminder requests permission and schedules.
      const setRem = await execSerializable(repo, {
        type: 'task.update',
        taskId: 't1',
        reminderAt: futureReminder,
        nowIso: now,
      });
      expect(setRem.ok).toBe(true);
      if (setRem.ok) {
        expect(setRem.value.effects.requestPermissionOnSchedule).toBe(true);
        expect(setRem.value.effects.scheduleTasks.map((t) => t.id)).toEqual(['t1']);
        expect(setRem.value.effects.cancelTaskIds).toEqual([]);
      }

      // Updating title while reminder exists reschedules without re-requesting permission.
      const renameTask = await execSerializable(repo, {
        type: 'task.update',
        taskId: 't1',
        title: 'First Updated',
        nowIso: now,
      });
      expect(renameTask.ok).toBe(true);
      if (renameTask.ok) {
        expect(renameTask.value.effects.requestPermissionOnSchedule).toBe(false);
        expect(renameTask.value.effects.scheduleTasks.map((t) => t.title)).toEqual([
          'First Updated',
        ]);
      }

      // Completing cancels reminder; uncompleting reschedules eligible future reminder.
      const completeRes = await execSerializable(repo, {
        type: 'task.toggleCompletion',
        taskId: 't1',
        nowIso: now,
      });
      expect(completeRes.ok).toBe(true);
      if (completeRes.ok) {
        expect(completeRes.value.value.isCompleted).toBe(true);
        expect(completeRes.value.effects.cancelTaskIds).toEqual(['t1']);
      }

      const uncompleteRes = await execSerializable(repo, {
        type: 'task.toggleCompletion',
        taskId: 't1',
        isCompleted: false,
        nowIso: now,
      });
      expect(uncompleteRes.ok).toBe(true);
      if (uncompleteRes.ok) {
        expect(uncompleteRes.value.value.isCompleted).toBe(false);
        expect(uncompleteRes.value.effects.scheduleTasks.map((t) => t.id)).toEqual(['t1']);
      }

      // Clearing reminder explicitly emits cancelTaskIds.
      const clearRem = await execSerializable(repo, {
        type: 'task.update',
        taskId: 't1',
        reminderAt: null,
        nowIso: now,
      });
      expect(clearRem.ok).toBe(true);
      if (clearRem.ok) {
        expect(clearRem.value.value.reminderAt).toBeNull();
        expect(clearRem.value.effects.cancelTaskIds).toEqual(['t1']);
      }

      // Reorder and move task.
      const reorderTask = await execSerializable(repo, {
        type: 'task.reorder',
        taskId: 't2',
        targetIndex: 0,
        nowIso: now,
      });
      expect(reorderTask.ok).toBe(true);
      expect((await repo.getTaskById('t2'))!.position).toBeLessThan(
        (await repo.getTaskById('t1'))!.position,
      );

      const moveTask = await execSerializable(repo, {
        type: 'task.move',
        taskId: 't2',
        targetListId: 'l1',
        targetIndex: 0,
        nowIso: now,
      });
      expect(moveTask.ok).toBe(true);
      if (moveTask.ok) {
        expect(moveTask.value.value.task.listId).toBe('l1');
        expect(moveTask.value.value.targetListName).toBe('List l1');
      }

      // Steps lifecycle: create, updateTitle, toggleCompletion, reorder, delete, restore, promoteToTask.
      const s1Res = await execSerializable(repo, {
        type: 'step.create',
        id: 's1',
        taskId: 't1',
        title: 'Step 1',
        nowIso: now,
      });
      const s2Res = await execSerializable(repo, {
        type: 'step.create',
        id: 's2',
        taskId: 't1',
        title: 'Step 2',
        nowIso: now,
      });
      expect(s1Res.ok && s2Res.ok).toBe(true);

      expect(
        await execSerializable(repo, {
          type: 'step.updateTitle',
          stepId: 's1',
          title: 'Step 1 Edited',
          nowIso: now,
        }),
      ).toMatchObject({ ok: true, value: { value: { title: 'Step 1 Edited' } } });

      expect(
        await execSerializable(repo, {
          type: 'step.toggleCompletion',
          stepId: 's1',
          nowIso: now,
        }),
      ).toMatchObject({ ok: true, value: { value: { isCompleted: true } } });

      expect(
        await execSerializable(repo, {
          type: 'step.reorder',
          stepId: 's2',
          targetIndex: 0,
          nowIso: now,
        }),
      ).toMatchObject({ ok: true });
      expect((await repo.getStepById('s2'))!.position).toBeLessThan(
        (await repo.getStepById('s1'))!.position,
      );

      const delStep = await execSerializable(repo, {
        type: 'step.delete',
        stepId: 's1',
      });
      expect(delStep.ok).toBe(true);
      expect(await repo.getStepById('s1')).toBeNull();

      if (delStep.ok) {
        const restored = await execSerializable(repo, {
          type: 'step.restore',
          step: delStep.value.value,
          nowIso: now,
        });
        expect(restored.ok).toBe(true);
        expect((await repo.getStepById('s1'))?.title).toBe('Step 1 Edited');
      }

      const promoted = await execSerializable(repo, {
        type: 'step.promoteToTask',
        taskId: 't-promoted',
        stepId: 's1',
        nowIso: now,
      });
      expect(promoted.ok).toBe(true);
      if (promoted.ok) {
        expect(promoted.value.value.id).toBe('t-promoted');
        expect(promoted.value.value.title).toBe('Step 1 Edited');
        expect(promoted.value.value.isCompleted).toBe(true);
      }
      expect(await repo.getStepById('s1')).toBeNull();

      // Soft-deleting task emits cancelTaskIds.
      const delTask = await execSerializable(repo, {
        type: 'task.delete',
        taskId: 't1',
        batchId: 'batch-t1',
        nowIso: now,
      });
      expect(delTask.ok).toBe(true);
      if (delTask.ok) {
        expect(delTask.value.value).toEqual({ batchId: 'batch-t1' });
        expect(delTask.value.effects.cancelTaskIds).toEqual(['t1']);
      }

      repo.dispose?.();
    });

    it('executes trash, reminder, and settings commands including commit: false no-ops', async () => {
      const now = '2026-12-01T12:00:00.000Z';
      const deletedRecent = makeTask({
        id: 't-restore',
        deletedAt: '2026-11-30T12:00:00.000Z',
        deletionBatchId: 'b-recent',
        reminderAt: '2026-12-10T09:00:00.000Z',
      });
      const deletedExpired = makeTask({
        id: 't-expired',
        deletedAt: '2026-09-01T12:00:00.000Z',
        deletionBatchId: 'b-old',
      });
      const deletedPurgeOne = makeTask({
        id: 't-purge-one',
        deletedAt: '2026-11-29T12:00:00.000Z',
        deletionBatchId: 'b-one',
      });
      const missedTask = makeTask({
        id: 't-missed',
        reminderAt: '2026-12-01T10:00:00.000Z',
      });
      const futureTask = makeTask({
        id: 't-future',
        reminderAt: '2026-12-05T10:00:00.000Z',
      });

      const { repo } = await create({
        tasks: [deletedRecent, deletedExpired, deletedPurgeOne, missedTask, futureTask],
      });
      const listener = vi.fn();
      repo.subscribe(listener);

      // Restore schedules eligible future reminder.
      const restoreRes = await execSerializable(repo, {
        type: 'trash.restore',
        targetType: 'task',
        targetId: 't-restore',
        nowIso: now,
      });
      expect(restoreRes.ok).toBe(true);
      if (restoreRes.ok) {
        expect(restoreRes.value.value.restoredTaskIds).toEqual(['t-restore']);
        expect(restoreRes.value.effects.scheduleTasks.map((t) => t.id)).toEqual(['t-restore']);
      }

      // Single purge emits cancelTaskIds.
      const purgeOneRes = await execSerializable(repo, {
        type: 'trash.purgeItem',
        targetType: 'task',
        targetId: 't-purge-one',
      });
      expect(purgeOneRes.ok).toBe(true);
      if (purgeOneRes.ok) {
        expect(purgeOneRes.value.effects.cancelTaskIds).toEqual(['t-purge-one']);
      }
      expect(await repo.getTaskById('t-purge-one')).toBeNull();

      // Auto-purge removes expired item only.
      const autoPurgeRes = await execSerializable(repo, {
        type: 'trash.autoPurge',
        nowIso: now,
      });
      expect(autoPurgeRes.ok).toBe(true);
      if (autoPurgeRes.ok) {
        expect(autoPurgeRes.value.value).toBe(1);
        expect(autoPurgeRes.value.effects.cancelTaskIds).toEqual(['t-expired']);
      }

      // Second trash.empty is a no-op (commit: false, no listener notification).
      listener.mockClear();
      const emptyNoop = await execSerializable(repo, { type: 'trash.empty' });
      expect(emptyNoop).toMatchObject({ ok: true, value: { value: 0 } });
      expect(listener).not.toHaveBeenCalled();

      // Empty removes remaining trashed item.
      await execSerializable(repo, {
        type: 'task.delete',
        taskId: 't-restore',
        batchId: 'b-emp',
        nowIso: now,
      });
      const emptyRes = await execSerializable(repo, { type: 'trash.empty' });
      expect(emptyRes.ok).toBe(true);
      if (emptyRes.ok) {
        expect(emptyRes.value.value).toBe(1);
        expect(emptyRes.value.effects.cancelTaskIds).toEqual(['t-restore']);
      }

      // reminder.ackOnOpen acknowledges missed reminder; non-missed is a no-op.
      listener.mockClear();
      const ackFuture = await execSerializable(repo, {
        type: 'reminder.ackOnOpen',
        taskId: 't-future',
        nowIso: now,
      });
      expect(ackFuture).toMatchObject({
        ok: true,
        value: { value: { taskId: 't-future', listId: null } },
      });
      expect(listener).not.toHaveBeenCalled();

      const ackMissed = await execSerializable(repo, {
        type: 'reminder.ackOnOpen',
        taskId: 't-missed',
        nowIso: now,
      });
      expect(ackMissed.ok).toBe(true);
      expect((await repo.getTaskById('t-missed'))?.reminderFiredAt).toBe(now);

      // reminder.markFired updates only unfired active tasks; empty repeat is a no-op.
      const firedRes = await execSerializable(repo, {
        type: 'reminder.markFired',
        taskIds: ['t-future', 't-missed', 'missing'],
        nowIso: now,
      });
      expect(firedRes.ok).toBe(true);
      if (firedRes.ok) {
        expect(firedRes.value.value.map((t) => t.id)).toEqual(['t-future']);
      }

      listener.mockClear();
      const firedNoop = await execSerializable(repo, {
        type: 'reminder.markFired',
        taskIds: ['t-future'],
        nowIso: now,
      });
      expect(firedNoop).toMatchObject({ ok: true, value: { value: [] } });
      expect(listener).not.toHaveBeenCalled();

      // settings.update merges fields cleanly.
      const settingsRes = await execSerializable(repo, {
        type: 'settings.update',
        locale: 'id',
        theme: 'dark',
      });
      expect(settingsRes.ok).toBe(true);
      expect(await repo.getSettings()).toEqual({ locale: 'id', theme: 'dark', schemaVersion: 1 });

      repo.dispose?.();
    });

    it('imports backups via dedicated importBackup() in merge and replace modes and rejects invalid/newer schemas', async () => {
      const existingTask = makeTask({ id: 't-existing', title: 'Existing' });
      const { repo } = await create({
        tasks: [existingTask],
        settings: { locale: 'en', theme: 'system', schemaVersion: 1 },
      });
      const listener = vi.fn();
      repo.subscribe(listener);

      // Invalid payload rejects without mutating or notifying.
      const badRes = await repo.importBackup({
        parsedPayload: { schemaVersion: 1, groups: 'bad' },
        mode: 'merge',
      });
      assertPlainSerializable(badRes);
      expect(badRes.ok).toBe(false);
      if (!badRes.ok) expect(badRes.error.code).toBe('BACKUP_VALIDATION_FAILED');
      expect(listener).not.toHaveBeenCalled();

      // Newer schema version rejects with NEWER_SCHEMA_VERSION.
      const newerRes = await repo.importBackup({
        parsedPayload: {
          schemaVersion: 99,
          exportedAt: '2026-11-14T12:00:00.000Z',
          settings: { locale: 'en', theme: 'system' },
          groups: [],
          lists: [],
          tasks: [],
          steps: [],
        },
        mode: 'replace',
      });
      expect(newerRes).toEqual({ ok: false, error: { code: 'NEWER_SCHEMA_VERSION' } });
      expect(await repo.listAllTasks()).toHaveLength(1);
      expect(listener).not.toHaveBeenCalled();

      const incomingPayload = createExportPayload(
        {
          groups: [makeGroup({ id: 'g-imp', name: 'Imported Group' })],
          lists: [makeList({ id: 'l-imp', groupId: 'g-imp', name: 'Imported List' })],
          tasks: [makeTask({ id: 't-imp', listId: 'l-imp', title: 'Imported Task' })],
          steps: [makeStep({ id: 's-imp', taskId: 't-imp', title: 'Imported Step' })],
          settings: { locale: 'id', theme: 'dark', schemaVersion: 1 },
        },
        '2026-11-14T12:00:00.000Z',
      );

      // Merge retains existing data and returns reminder reconciliation lists.
      const mergeRes = await repo.importBackup({
        parsedPayload: incomingPayload,
        mode: 'merge',
      });
      assertPlainSerializable(mergeRes);
      expect(mergeRes.ok).toBe(true);
      if (mergeRes.ok) {
        expect(mergeRes.value.importedTaskCount).toBe(1);
        expect(mergeRes.value.previousTaskIds).toEqual(['t-existing']);
        expect(mergeRes.value.nextTasks.map((t) => t.id).sort()).toEqual(['t-existing', 't-imp']);
      }
      expect((await repo.listAllTasks()).map((t) => t.id).sort()).toEqual(['t-existing', 't-imp']);

      // Replace wipes prior data atomically and replaces with payload.
      const replaceRes = await repo.importBackup({
        parsedPayload: incomingPayload,
        mode: 'replace',
      });
      expect(replaceRes.ok).toBe(true);
      if (replaceRes.ok) {
        expect([...replaceRes.value.previousTaskIds].sort()).toEqual(['t-existing', 't-imp']);
        expect(replaceRes.value.nextTasks.map((t) => t.id)).toEqual(['t-imp']);
      }
      expect((await repo.listAllTasks()).map((t) => t.id)).toEqual(['t-imp']);
      expect(await repo.getSettings()).toEqual({ locale: 'id', theme: 'dark', schemaVersion: 1 });

      repo.dispose?.();
    });
  });

  describe('DexieRepository cache, durability, legacy compatibility, and BroadcastChannel semantics', () => {
    it('reads and mutates pre-existing raw IndexedDB todo-app-db v1 data with zero loss', async () => {
      const env = createFakeIdbEnv();
      const g1 = makeGroup({ id: 'legacy-g1', name: 'Work' });
      const l1 = makeList({ id: 'legacy-l1', groupId: 'legacy-g1', name: 'Roadmap' });
      const t1 = makeTask({
        id: 'legacy-t1',
        listId: 'legacy-l1',
        title: 'Migrate to Dexie',
        note: 'Preserve all v1 stores',
        dueDate: '2026-12-31',
        dueTime: '09:30',
        reminderAt: '2026-12-31T09:00:00.000Z',
      });
      const tDeleted = makeTask({
        id: 'legacy-t-del',
        listId: null,
        title: 'Trashed item',
        deletedAt: '2026-12-01T10:00:00.000Z',
        deletionBatchId: 'batch-1',
      });
      const s1 = makeStep({ id: 'legacy-s1', taskId: 'legacy-t1', title: 'Write spec' });
      const settings: Settings = { locale: 'id', theme: 'dark', schemaVersion: 1 };

      await env.seedRawLegacyDb({
        groups: [g1],
        lists: [l1],
        tasks: [t1, tDeleted],
        steps: [s1],
        settings,
      });

      const repo = new DexieRepository();
      expect(await repo.getSnapshot()).toEqual({
        groups: [g1],
        lists: [l1],
        tasks: [tDeleted, t1],
        steps: [s1],
        settings,
      });

      // Perform a write/read cycle and verify persistence with a fresh DexieRepository instance.
      const createCompatRes = await repo.execute({
        type: 'task.create',
        id: 'dexie-t2',
        listId: 'legacy-l1',
        title: 'Verify compat',
        dueDate: null,
        nowIso: '2026-12-01T12:00:00.000Z',
      });
      expect(createCompatRes.ok).toBe(true);
      const settingsCompatRes = await repo.execute({
        type: 'settings.update',
        theme: 'light',
      });
      expect(settingsCompatRes.ok).toBe(true);
      repo.dispose();

      const repo2 = new DexieRepository();
      expect((await repo2.getTaskById('legacy-t1'))?.title).toBe('Migrate to Dexie');
      expect((await repo2.getTaskById('legacy-t-del'))?.deletedAt).toBe('2026-12-01T10:00:00.000Z');
      expect((await repo2.getTaskById('dexie-t2'))?.title).toBe('Verify compat');
      expect(await repo2.getSettings()).toEqual({ locale: 'id', theme: 'light', schemaVersion: 1 });
      repo2.dispose();
    });

    it('deduplicates concurrent initial loads and serves subsequent reads from cache', async () => {
      const env = createFakeIdbEnv();
      await env.seed({
        groups: [makeGroup({ id: 'g1' })],
        lists: [makeList({ id: 'l1', groupId: 'g1' })],
        tasks: [makeTask({ id: 't1', listId: null }), makeTask({ id: 't2', listId: 'l1' })],
        steps: [makeStep({ id: 's1', taskId: 't1' })],
      });

      const repo = new DexieRepository();

      const [groups, lists, standaloneTasks, steps, settings] = await Promise.all([
        repo.listActiveGroups(),
        repo.listActiveLists(),
        repo.listActiveTasks({ listId: null }),
        repo.listStepsByTaskId('t1'),
        repo.getSettings(),
      ]);

      expect(groups).toHaveLength(1);
      expect(lists).toHaveLength(1);
      expect(standaloneTasks.map((t) => t.id)).toEqual(['t1']);
      expect(steps).toHaveLength(1);
      expect(settings.schemaVersion).toBe(1);
      expect(env.counts.readTx).toBe(1);

      // Follow-up granular and bulk reads hit warm cache with zero extra Dexie transactions.
      expect((await repo.getTaskById('t2'))?.id).toBe('t2');
      expect(await repo.listAllTasks()).toHaveLength(2);
      expect(await repo.getSnapshot()).toMatchObject({
        groups: [expect.objectContaining({ id: 'g1' })],
      });
      expect(env.counts.readTx).toBe(1);

      repo.dispose();
    });

    it('leaves cache and DB untouched and skips broadcast when execute() fails or transaction aborts', async () => {
      const env = createFakeIdbEnv();
      const t1 = makeTask({ id: 't1', listId: null, title: 'Original' });
      await env.seed({ tasks: [t1] });

      const repo = new DexieRepository();
      expect((await repo.getTaskById('t1'))?.title).toBe('Original');
      expect(env.counts.readTx).toBe(1);

      // 1) Stateful rejection (commit: false): no broadcast, cache and DB unchanged.
      const missingRes = await repo.execute({
        type: 'task.update',
        taskId: 'missing-task',
        title: 'Nope',
        nowIso: '2026-11-14T12:00:00.000Z',
      });
      expect(missingRes).toEqual({ ok: false, error: { code: 'NOT_FOUND' } });

      expect((await repo.getTaskById('t1'))?.title).toBe('Original');
      expect(env.counts.readTx).toBe(1);
      expect(env.counts.broadcasts).toBe(0);

      // 2) Valid commit succeeds, updates cache, and broadcasts once.
      const repoCheck = new DexieRepository();
      const updateRes = await repo.execute({
        type: 'task.update',
        taskId: 't1',
        title: 'Committed Update',
        nowIso: '2026-11-14T12:00:00.000Z',
      });
      expect(updateRes.ok).toBe(true);

      expect((await repo.getTaskById('t1'))?.title).toBe('Committed Update');
      expect(env.counts.readTx).toBe(1);
      expect(env.counts.broadcasts).toBe(1);

      // 3) Simulate abort after partial write by rejecting settings.put inside the active rw transaction.
      const repoWithPrivateDb = repo as unknown as { dbPromise: Promise<TodoDexieDb> | null };
      const activeDb = await repoWithPrivateDb.dbPromise;
      expect(activeDb).not.toBeNull();
      const putSpy = vi.spyOn(activeDb!.settings, 'put').mockRejectedValueOnce(new Error('Simulated abort'));

      await expect(
        repo.execute({
          type: 'settings.update',
          locale: 'id',
          theme: 'dark',
        }),
      ).rejects.toThrow('Simulated abort');

      putSpy.mockRestore();

      // Cache and persisted DB must both remain free of rolled-back writes.
      expect((await repo.getSettings()).locale).toBe('en');
      expect(env.counts.broadcasts).toBe(1);

      expect((await repoCheck.getSettings()).locale).toBe('en');

      repo.dispose();
      repoCheck.dispose();
    });

    it('invalidates cache on cross-tab DATA_CHANGED before notifying listeners, ignores self-echo, and cleans up on dispose()', async () => {
      const env = createFakeIdbEnv();
      const t1 = makeTask({ id: 't1', title: 'Initial' });
      await env.seed({ tasks: [t1] });

      const repo = new DexieRepository();
      expect((await repo.listActiveTasks()).map((t) => t.title)).toEqual(['Initial']);
      expect(env.counts.readTx).toBe(1);

      // Simulate another tab writing to IndexedDB and posting DATA_CHANGED.
      const t2 = makeTask({ id: 't2', title: 'From Peer Tab' });
      await env.writePeer({ tasks: [t1, t2] });

      let titlesSeenInsideListener: string[] = [];
      let notifiedCount = 0;
      const unsubscribe = repo.subscribe(() => {
        notifiedCount += 1;
        void repo.listActiveTasks().then((tasks) => {
          titlesSeenInsideListener = tasks.map((t) => t.title).sort();
        });
      });

      // Local write must NOT notify this tab's own listener (self-echo filtered).
      await repo.execute({
        type: 'task.update',
        taskId: 't1',
        title: 'Initial',
        nowIso: '2026-11-14T12:00:00.000Z',
      });
      expect(notifiedCount).toBe(0);

      env.peerBroadcast({ sender: 'peer-tab', type: 'DATA_CHANGED' });
      expect(notifiedCount).toBe(1);

      // Wait for async read initiated inside subscriber to resolve from refreshed DB cache.
      await vi.waitFor(() => {
        expect(titlesSeenInsideListener).toEqual(['From Peer Tab', 'Initial']);
      });
      expect(env.counts.readTx).toBe(2);

      unsubscribe();
      repo.dispose();
      expect(env.counts.channelClose).toBe(1);

      // Further peer broadcasts after dispose do not trigger callbacks or errors.
      env.peerBroadcast({ sender: 'peer-tab', type: 'DATA_CHANGED' });
      expect(notifiedCount).toBe(1);
    });

    it('execute() and importBackup() roll back on aborted writes and read fresh peer-tab IDB state', async () => {
      const env = createFakeIdbEnv();
      const t1 = makeTask({ id: 't1', title: 'Initial' });
      await env.seed({ tasks: [t1] });

      const repo = new DexieRepository();
      const repoCheck = new DexieRepository();
      expect((await repo.listAllTasks()).map((t) => t.id)).toEqual(['t1']);

      // Simulate peer tab writing t-peer before BroadcastChannel invalidation arrives.
      const tPeer = makeTask({ id: 't-peer', title: 'Peer Task' });
      await env.writePeer({ tasks: [t1, tPeer] });

      // execute() sees t-peer inside its single rw tx and broadcasts once on commit.
      const markRes = await repo.execute({
        type: 'task.update',
        taskId: 't-peer',
        title: 'Updated From Fresh Peer State',
        nowIso: '2026-11-14T12:00:00.000Z',
      });
      expect(markRes.ok).toBe(true);
      expect((await repo.getTaskById('t-peer'))?.title).toBe('Updated From Fresh Peer State');
      expect((await repoCheck.getTaskById('t-peer'))?.title).toBe('Updated From Fresh Peer State');
      expect(env.counts.broadcasts).toBe(1);

      // Abort execute() inside Dexie transaction -> DB, cache, and broadcast count remain unchanged.
      const repoWithPrivateDb = repo as unknown as { dbPromise: Promise<TodoDexieDb> | null };
      const activeDb = await repoWithPrivateDb.dbPromise;
      expect(activeDb).not.toBeNull();
      const settingsSpy = vi
        .spyOn(activeDb!.settings, 'put')
        .mockRejectedValueOnce(new Error('Simulated execute abort'));

      await expect(
        repo.execute({
          type: 'settings.update',
          locale: 'id',
          theme: 'dark',
        }),
      ).rejects.toThrow('Simulated execute abort');
      settingsSpy.mockRestore();

      expect((await repo.getSettings()).locale).toBe('en');
      expect((await repoCheck.getSettings()).locale).toBe('en');
      expect(env.counts.broadcasts).toBe(1);

      // Peer writes t-peer-2; importBackup merge sees fresh state and preserves it.
      const tPeer2 = makeTask({ id: 't-peer-2', title: 'Peer Task 2' });
      await env.writePeer({ tasks: [tPeer2] });

      const backupPayload = createExportPayload(
        {
          groups: [],
          lists: [],
          tasks: [makeTask({ id: 't-imp', title: 'Imported' })],
          steps: [],
          settings: createDefaultSettings('en'),
        },
        '2026-11-14T12:00:00.000Z',
      );

      // Abort importBackup -> DB, cache, and broadcast count remain unchanged.
      const importAbortSpy = vi
        .spyOn(activeDb!.settings, 'put')
        .mockRejectedValueOnce(new Error('Simulated import abort'));
      await expect(
        repo.importBackup({ parsedPayload: backupPayload, mode: 'replace' }),
      ).rejects.toThrow('Simulated import abort');
      importAbortSpy.mockRestore();

      expect((await repo.getTaskById('t-imp'))).toBeNull();
      expect((await repoCheck.getTaskById('t-peer'))?.id).toBe('t-peer');
      expect(env.counts.broadcasts).toBe(1);

      // Commit merge importBackup -> sees fresh t-peer-2 inside rw tx and merges cleanly.
      const mergeRes = await repo.importBackup({ parsedPayload: backupPayload, mode: 'merge' });
      expect(mergeRes.ok).toBe(true);
      if (mergeRes.ok) {
        expect(mergeRes.value.previousTaskIds).toContain('t-peer-2');
      }
      expect((await repo.listAllTasks()).map((t) => t.id).sort()).toEqual([
        't-imp',
        't-peer',
        't-peer-2',
        't1',
      ]);
      expect(env.counts.broadcasts).toBe(2);

      repo.dispose();
      repoCheck.dispose();
    });
  });
});
