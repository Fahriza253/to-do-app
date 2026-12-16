import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppSnapshot, Repository } from '../../src/application/index.ts';
import {
  createDefaultSettings,
  type Group,
  type List,
  type Settings,
  type Step,
  type Task,
} from '../../src/domain/index.ts';
import { IndexedDBRepository } from '../../src/infrastructure/index.ts';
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

interface FakeIdbEnv {
  readonly counts: {
    readTx: number;
    writeTx: number;
    open: number;
    dbClose: number;
    channelClose: number;
    broadcasts: number;
  };
  seed(data: Partial<AppSnapshot>): void;
  failNextWrite(): void;
  peerBroadcast(payload: { readonly sender: string; readonly type: string }): void;
}

function createFakeIdbEnv(): FakeIdbEnv {
  const storeMaps: Record<string, Map<string, Record<string, unknown>>> = {
    groups: new Map(),
    lists: new Map(),
    tasks: new Map(),
    steps: new Map(),
    settings: new Map(),
  };

  const counts = {
    readTx: 0,
    writeTx: 0,
    open: 0,
    dbClose: 0,
    channelClose: 0,
    broadcasts: 0,
  };

  let shouldFailNextWrite = false;
  let initializedVersion = 0;

  const channels = new Set<FakeBroadcastChannel>();

  class FakeBroadcastChannel {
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

  interface PendingRequest {
    readonly req: {
      result: unknown;
      error: DOMException | null;
      onsuccess: ((ev: Event) => void) | null;
      onerror: ((ev: Event) => void) | null;
    };
    readonly resolveValue: () => unknown;
  }

  const fakeDb = {
    onversionchange: null as ((ev: Event) => void) | null,
    createObjectStore(name: string) {
      if (!storeMaps[name]) {
        storeMaps[name] = new Map();
      }
      return {
        createIndex() {
          return {};
        },
      };
    },
    close() {
      counts.dbClose += 1;
    },
    transaction(_storeNames: string | string[], mode: IDBTransactionMode = 'readonly') {
      if (mode === 'readwrite') {
        counts.writeTx += 1;
      } else {
        counts.readTx += 1;
      }

      const stagedOps: Array<() => void> = [];
      const pendingRequests: PendingRequest[] = [];
      let txFinished = false;
      const failThisTx = mode === 'readwrite' && shouldFailNextWrite;
      if (failThisTx) {
        shouldFailNextWrite = false;
      }

      const tx = {
        error: null as DOMException | null,
        oncomplete: null as ((ev: Event) => void) | null,
        onerror: null as ((ev: Event) => void) | null,
        onabort: null as ((ev: Event) => void) | null,
        abort() {
          if (txFinished) return;
          txFinished = true;
          tx.error = new DOMException('Transaction aborted', 'AbortError');
          tx.onabort?.(new Event('abort'));
        },
        objectStore(storeName: string) {
          const backing = storeMaps[storeName];
          if (!backing) {
            throw new Error(`Unknown fake store: ${storeName}`);
          }
          const keyField = storeName === 'settings' ? 'key' : 'id';
          return {
            getAll() {
              const req = {
                result: undefined as unknown,
                error: null as DOMException | null,
                onsuccess: null as ((ev: Event) => void) | null,
                onerror: null as ((ev: Event) => void) | null,
              };
              pendingRequests.push({
                req,
                resolveValue: () => Array.from(backing.values()),
              });
              return req;
            },
            get(key: string) {
              const req = {
                result: undefined as unknown,
                error: null as DOMException | null,
                onsuccess: null as ((ev: Event) => void) | null,
                onerror: null as ((ev: Event) => void) | null,
              };
              pendingRequests.push({
                req,
                resolveValue: () => backing.get(key),
              });
              return req;
            },
            put(record: Record<string, unknown>) {
              if (txFinished) {
                throw new DOMException('Transaction inactive', 'TransactionInactiveError');
              }
              const key = String(record[keyField]);
              stagedOps.push(() => {
                backing.set(key, record);
              });
            },
            delete(key: string) {
              if (txFinished) {
                throw new DOMException('Transaction inactive', 'TransactionInactiveError');
              }
              stagedOps.push(() => {
                backing.delete(key);
              });
            },
            clear() {
              if (txFinished) {
                throw new DOMException('Transaction inactive', 'TransactionInactiveError');
              }
              stagedOps.push(() => {
                backing.clear();
              });
            },
          };
        },
      };

      queueMicrotask(() => {
        for (const item of pendingRequests) {
          item.req.result = item.resolveValue();
          item.req.onsuccess?.(new Event('success'));
        }
        setTimeout(() => {
          if (txFinished) return;
          txFinished = true;
          if (failThisTx) {
            tx.error = new DOMException('Simulated abort', 'AbortError');
            tx.onabort?.(new Event('abort'));
            return;
          }
          for (const op of stagedOps) {
            op();
          }
          tx.oncomplete?.(new Event('complete'));
        }, 0);
      });

      return tx;
    },
  };

  const fakeIndexedDB = {
    open(_name: string, version = 1) {
      counts.open += 1;
      const req = {
        result: fakeDb,
        error: null as DOMException | null,
        onupgradeneeded: null as ((ev: { oldVersion: number }) => void) | null,
        onsuccess: null as ((ev: Event) => void) | null,
        onerror: null as ((ev: Event) => void) | null,
      };
      queueMicrotask(() => {
        if (initializedVersion < version) {
          const oldVersion = initializedVersion;
          initializedVersion = version;
          req.onupgradeneeded?.({ oldVersion });
        }
        req.onsuccess?.(new Event('success'));
      });
      return req;
    },
  };

  vi.stubGlobal('indexedDB', fakeIndexedDB);
  vi.stubGlobal('BroadcastChannel', FakeBroadcastChannel);

  function seed(data: Partial<AppSnapshot>): void {
    if (data.groups) {
      storeMaps.groups?.clear();
      for (const g of data.groups) storeMaps.groups?.set(g.id, { ...g });
    }
    if (data.lists) {
      storeMaps.lists?.clear();
      for (const l of data.lists) storeMaps.lists?.set(l.id, { ...l });
    }
    if (data.tasks) {
      storeMaps.tasks?.clear();
      for (const t of data.tasks) storeMaps.tasks?.set(t.id, { ...t });
    }
    if (data.steps) {
      storeMaps.steps?.clear();
      for (const s of data.steps) storeMaps.steps?.set(s.id, { ...s });
    }
    if (data.settings) {
      storeMaps.settings?.set('app-settings', { ...data.settings, key: 'app-settings' });
    }
  }

  return {
    counts,
    seed,
    failNextWrite() {
      shouldFailNextWrite = true;
    },
    peerBroadcast(payload) {
      for (const ch of channels) {
        if (!ch.closed && ch.onmessage) {
          ch.onmessage({ data: payload } as MessageEvent<unknown>);
        }
      }
    },
  };
}

describe('Repository contract (InMemoryRepository & IndexedDBRepository)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const adapters: Array<{
    readonly name: string;
    create(initial?: Partial<AppSnapshot>): {
      readonly repo: Repository;
      readonly env?: FakeIdbEnv;
    };
  }> = [
    {
      name: 'InMemoryRepository',
      create: (initial) => ({
        repo: new InMemoryRepository(initial),
      }),
    },
    {
      name: 'IndexedDBRepository',
      create: (initial) => {
        const env = createFakeIdbEnv();
        if (initial) env.seed(initial);
        return {
          repo: new IndexedDBRepository(),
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

      const { repo } = create({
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

      const { repo } = create({
        groups: [gActive, gDeleted],
        lists: [lRoot, lInGroup, lDeletedRoot],
        tasks: [tStandalone, tInList, tDeletedStandalone, tDeletedInList],
        steps: [s1, s2],
      });

      expect((await repo.listActiveGroups()).map((g) => g.id)).toEqual(['g1']);

      expect((await repo.listActiveLists()).map((l) => l.id)).toEqual(['l-root', 'l-g1']);
      expect((await repo.listActiveLists({ groupId: null })).map((l) => l.id)).toEqual(['l-root']);
      expect((await repo.listActiveLists({ groupId: 'g1' })).map((l) => l.id)).toEqual(['l-g1']);

      expect((await repo.listActiveTasks()).map((t) => t.id)).toEqual(['t-root', 't-l1']);
      expect((await repo.listActiveTasks({ listId: null })).map((t) => t.id)).toEqual(['t-root']);
      expect((await repo.listActiveTasks({ listId: 'l-g1' })).map((t) => t.id)).toEqual(['t-l1']);

      expect((await repo.listStepsByTaskId('t-root')).map((s) => s.id)).toEqual(['s1']);
      expect((await repo.listStepsByTaskId('unknown')).map((s) => s.id)).toEqual([]);

      expect((await repo.listAllGroups()).map((g) => g.id)).toEqual(['g1', 'g-del']);
      expect((await repo.listAllLists()).map((l) => l.id)).toEqual(['l-root', 'l-g1', 'l-del']);
      expect((await repo.listAllTasks()).map((t) => t.id)).toEqual([
        't-root',
        't-l1',
        't-del-root',
        't-del-l1',
      ]);
      expect((await repo.listAllSteps()).map((s) => s.id)).toEqual(['s1', 's2']);

      repo.dispose?.();
    });

    it('persists atomicTransform delta and snapshot commits, respects commit: false, and supports dispose()', async () => {
      const g1 = makeGroup({ id: 'g1' });
      const l1 = makeList({ id: 'l1', groupId: 'g1' });
      const t1 = makeTask({ id: 't1', listId: 'l1' });
      const s1 = makeStep({ id: 's1', taskId: 't1' });
      const s2 = makeStep({ id: 's2', taskId: 't1' });

      const { repo } = create({
        groups: [g1],
        lists: [l1],
        tasks: [t1],
        steps: [s1],
      });

      const listener = vi.fn();
      repo.subscribe(listener);

      const t2 = makeTask({ id: 't2', listId: null });
      await repo.atomicTransform(() => ({
        commit: true,
        delta: {
          tasks: [{ ...t1, title: 'Updated t1' }, t2],
          steps: [s2],
          purge: { stepIds: ['s1'] },
        },
        result: undefined,
      }));

      expect((await repo.getTaskById('t1'))?.title).toBe('Updated t1');
      expect((await repo.listActiveTasks({ listId: null })).map((t) => t.id)).toEqual(['t2']);
      expect((await repo.listStepsByTaskId('t1')).map((s) => s.id)).toEqual(['s2']);

      await repo.atomicTransform(() => ({
        commit: true,
        delta: {
          settings: { locale: 'id', theme: 'light', schemaVersion: 1 },
        },
        result: undefined,
      }));
      expect(await repo.getSettings()).toEqual({
        locale: 'id',
        theme: 'light',
        schemaVersion: 1,
      });

      await repo.atomicTransform(() => ({
        commit: true,
        delta: {
          purge: {
            taskIds: ['t2'],
            stepIds: ['s2'],
          },
        },
        result: undefined,
      }));
      expect(await repo.getTaskById('t2')).toBeNull();
      expect(await repo.listAllSteps()).toEqual([]);

      const replacement: AppSnapshot = {
        groups: [],
        lists: [],
        tasks: [makeTask({ id: 't-new', listId: null })],
        steps: [],
        settings: createDefaultSettings('en'),
      };
      await repo.atomicTransform(() => ({
        commit: true,
        snapshot: replacement,
        result: undefined,
      }));
      expect(await repo.getSnapshot()).toEqual(replacement);

      // atomicTransform: aborted transform (commit: false) leaves data and listeners untouched
      listener.mockClear();
      const rejectedOutcome = await repo.atomicTransform((current) => {
        expect(current.tasks.map((t) => t.id)).toEqual(['t-new']);
        return { commit: false, result: 'aborted' as const };
      });
      expect(rejectedOutcome).toBe('aborted');
      expect((await repo.getSnapshot()).tasks.map((t) => t.id)).toEqual(['t-new']);
      expect(listener).not.toHaveBeenCalled();

      // atomicTransform: committed transform replaces snapshot atomically and returns result
      const committedOutcome = await repo.atomicTransform((current) => {
        const added = makeTask({ id: 't-merged', listId: null, title: 'Merged' });
        return {
          commit: true,
          snapshot: {
            ...current,
            tasks: [...current.tasks, added],
          },
          result: 2,
        };
      });
      expect(committedOutcome).toBe(2);
      expect((await repo.getSnapshot()).tasks.map((t) => t.id).sort()).toEqual([
        't-merged',
        't-new',
      ]);

      // atomicTransform: committed delta mutates only touched records/settings and purges listed IDs
      listener.mockClear();
      const deltaOutcome = await repo.atomicTransform((current) => {
        expect(current.tasks.map((t) => t.id).sort()).toEqual(['t-merged', 't-new']);
        const gDelta = makeGroup({ id: 'g-delta', name: 'Delta Group' });
        const lDelta = makeList({ id: 'l-delta', groupId: 'g-delta', name: 'Delta List' });
        return {
          commit: true,
          delta: {
            groups: [gDelta],
            lists: [lDelta],
            purge: { taskIds: ['t-new'] },
            settings: { ...current.settings, theme: 'dark' },
          },
          result: 'delta-ok' as const,
        };
      });
      expect(deltaOutcome).toBe('delta-ok');
      const afterDelta = await repo.getSnapshot();
      expect(afterDelta.groups.map((g) => g.id)).toEqual(['g-delta']);
      expect(afterDelta.lists.map((l) => l.id)).toEqual(['l-delta']);
      expect(afterDelta.tasks.map((t) => t.id)).toEqual(['t-merged']);
      expect(afterDelta.settings.theme).toBe('dark');

      repo.dispose?.();
    });
  });

  describe('IndexedDBRepository cache, durability, and BroadcastChannel semantics', () => {
    it('deduplicates concurrent initial loads and serves subsequent reads from cache', async () => {
      const env = createFakeIdbEnv();
      env.seed({
        groups: [makeGroup({ id: 'g1' })],
        lists: [makeList({ id: 'l1', groupId: 'g1' })],
        tasks: [makeTask({ id: 't1', listId: null }), makeTask({ id: 't2', listId: 'l1' })],
        steps: [makeStep({ id: 's1', taskId: 't1' })],
      });

      const repo = new IndexedDBRepository();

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

      // Follow-up granular and bulk reads hit warm cache with zero extra IDB transactions.
      expect((await repo.getTaskById('t2'))?.id).toBe('t2');
      expect(await repo.listAllTasks()).toHaveLength(2);
      expect(await repo.getSnapshot()).toMatchObject({
        groups: [expect.objectContaining({ id: 'g1' })],
      });
      expect(env.counts.readTx).toBe(1);

      repo.dispose();
    });

    it('updates cache synchronously only after transactionDone commits and leaves cache untouched on abort', async () => {
      const env = createFakeIdbEnv();
      const t1 = makeTask({ id: 't1', listId: null, title: 'Original' });
      env.seed({ tasks: [t1] });

      const repo = new IndexedDBRepository();
      expect((await repo.getTaskById('t1'))?.title).toBe('Original');
      expect(env.counts.readTx).toBe(1);

      // Simulate transaction abort before commit: write rejects, cache must stay 'Original', no broadcast.
      env.failNextWrite();
      await expect(
        repo.atomicTransform(() => ({
          commit: true,
          delta: {
            tasks: [{ ...t1, title: 'Aborted Update' }, makeTask({ id: 't2' })],
          },
          result: undefined,
        })),
      ).rejects.toThrow();

      expect((await repo.getTaskById('t1'))?.title).toBe('Original');
      expect(await repo.getTaskById('t2')).toBeNull();
      expect(env.counts.readTx).toBe(1);
      expect(env.counts.broadcasts).toBe(0);

      // Now commit succeeds: cache reflects updates without re-reading IDB and broadcasts DATA_CHANGED.
      await repo.atomicTransform(() => ({
        commit: true,
        delta: {
          tasks: [{ ...t1, title: 'Committed Update' }, makeTask({ id: 't2' })],
        },
        result: undefined,
      }));
      expect((await repo.getTaskById('t1'))?.title).toBe('Committed Update');
      expect((await repo.getTaskById('t2'))?.id).toBe('t2');
      expect(env.counts.readTx).toBe(1);
      expect(env.counts.broadcasts).toBe(1);

      // Purge delta updates cache only after commit
      env.failNextWrite();
      await expect(
        repo.atomicTransform(() => ({
          commit: true,
          delta: { purge: { taskIds: ['t2'] } },
          result: undefined,
        })),
      ).rejects.toThrow();
      expect((await repo.getTaskById('t2'))?.id).toBe('t2');

      await repo.atomicTransform(() => ({
        commit: true,
        delta: { purge: { taskIds: ['t2'] } },
        result: undefined,
      }));
      expect(await repo.getTaskById('t2')).toBeNull();
      expect(env.counts.readTx).toBe(1);

      // Settings delta updates cache synchronously after commit
      await repo.atomicTransform(() => ({
        commit: true,
        delta: { settings: { locale: 'id', theme: 'dark', schemaVersion: 1 } },
        result: undefined,
      }));
      expect(await repo.getSettings()).toEqual({ locale: 'id', theme: 'dark', schemaVersion: 1 });
      expect(env.counts.readTx).toBe(1);

      // Full snapshot commit rebuilds cache cleanly after commit
      const replaced: AppSnapshot = {
        groups: [],
        lists: [],
        tasks: [makeTask({ id: 't-replaced', title: 'Replaced' })],
        steps: [],
        settings: createDefaultSettings('en'),
      };
      await repo.atomicTransform(() => ({
        commit: true,
        snapshot: replaced,
        result: undefined,
      }));
      expect(await repo.getTaskById('t1')).toBeNull();
      expect((await repo.getTaskById('t-replaced'))?.title).toBe('Replaced');
      expect(env.counts.readTx).toBe(1);

      repo.dispose();
    });

    it('invalidates cache on cross-tab DATA_CHANGED before notifying listeners and cleans up on dispose()', async () => {
      const env = createFakeIdbEnv();
      const t1 = makeTask({ id: 't1', title: 'Initial' });
      env.seed({ tasks: [t1] });

      const repo = new IndexedDBRepository();
      expect((await repo.listActiveTasks()).map((t) => t.title)).toEqual(['Initial']);
      expect(env.counts.readTx).toBe(1);

      // Simulate another tab writing to IndexedDB and posting DATA_CHANGED.
      const t2 = makeTask({ id: 't2', title: 'From Peer Tab' });
      env.seed({ tasks: [t1, t2] });

      let titlesSeenInsideListener: string[] = [];
      let notifiedCount = 0;
      const unsubscribe = repo.subscribe(() => {
        notifiedCount += 1;
        void repo.listActiveTasks().then((tasks) => {
          titlesSeenInsideListener = tasks.map((t) => t.title);
        });
      });

      env.peerBroadcast({ sender: 'peer-tab', type: 'DATA_CHANGED' });
      expect(notifiedCount).toBe(1);

      // Wait for async read initiated inside subscriber to resolve from refreshed IDB cache.
      await vi.waitFor(() => {
        expect(titlesSeenInsideListener).toEqual(['Initial', 'From Peer Tab']);
      });
      expect(env.counts.readTx).toBe(2);

      unsubscribe();
      repo.dispose();
      expect(env.counts.channelClose).toBe(1);
      await vi.waitFor(() => {
        expect(env.counts.dbClose).toBe(1);
      });

      // Further peer broadcasts after dispose do not trigger callbacks or errors.
      env.peerBroadcast({ sender: 'peer-tab', type: 'DATA_CHANGED' });
      expect(notifiedCount).toBe(1);
    });

    it('atomicTransform reads fresh IDB state inside one readwrite tx, rolls back on abort, and updates cache only on commit', async () => {
      const env = createFakeIdbEnv();
      const t1 = makeTask({ id: 't1', title: 'Local' });
      env.seed({ tasks: [t1] });

      const repo = new IndexedDBRepository();
      expect((await repo.listActiveTasks()).map((t) => t.id)).toEqual(['t1']);

      // Simulate peer tab committing t2 to IndexedDB before BroadcastChannel invalidation arrives.
      const t2 = makeTask({ id: 't2', title: 'Peer' });
      env.seed({ tasks: [t1, t2] });

      // Aborting IDB transaction must keep cache intact and not broadcast.
      env.failNextWrite();
      await expect(
        repo.atomicTransform((current) => ({
          commit: true,
          snapshot: {
            ...current,
            tasks: [...current.tasks, makeTask({ id: 't3', title: 'Should Rollback' })],
          },
          result: 'ok',
        })),
      ).rejects.toThrow();
      expect((await repo.getTaskById('t3'))).toBeNull();
      expect(env.counts.broadcasts).toBe(0);

      // Successful atomicTransform observes fresh peer t2 inside the transaction and commits t3.
      const res = await repo.atomicTransform((current) => ({
        commit: true,
        snapshot: {
          ...current,
          tasks: [...current.tasks, makeTask({ id: 't3', title: 'Committed' })],
        },
        result: current.tasks.length,
      }));
      expect(res).toBe(2);
      expect((await repo.listAllTasks()).map((t) => t.id).sort()).toEqual(['t1', 't2', 't3']);
      expect(env.counts.broadcasts).toBe(1);

      repo.dispose();
    });

    it('atomicTransform delta commit reads peer IDB writes, rolls back on abort, and patches cache incrementally', async () => {
      const env = createFakeIdbEnv();
      const t1 = makeTask({ id: 't1', title: 'Local' });
      const t2 = makeTask({ id: 't2', title: 'To Purge' });
      env.seed({ tasks: [t1, t2] });

      const repo = new IndexedDBRepository();
      expect((await repo.listActiveTasks()).map((t) => t.id).sort()).toEqual(['t1', 't2']);

      // Simulate peer tab writing t3 before BroadcastChannel invalidation arrives.
      const t3 = makeTask({ id: 't3', title: 'Peer' });
      env.seed({ tasks: [t1, t2, t3] });

      env.failNextWrite();
      await expect(
        repo.atomicTransform(() => ({
          commit: true,
          delta: {
            tasks: [makeTask({ id: 't4', title: 'Rolled back' })],
            purge: { taskIds: ['t2'] },
          },
          result: 'fail',
        })),
      ).rejects.toThrow();
      expect(await repo.getTaskById('t4')).toBeNull();
      expect(await repo.getTaskById('t2')).not.toBeNull();
      expect(env.counts.broadcasts).toBe(0);

      const res = await repo.atomicTransform(() => ({
        commit: true,
        delta: {
          tasks: [makeTask({ id: 't4', title: 'Delta Committed' })],
          purge: { taskIds: ['t2'] },
        },
        result: 'committed',
      }));
      expect(res).toBe('committed');
      expect((await repo.listAllTasks()).map((t) => t.id).sort()).toEqual(['t1', 't3', 't4']);
      expect(env.counts.broadcasts).toBe(1);

      repo.dispose();
    });
  });
});
