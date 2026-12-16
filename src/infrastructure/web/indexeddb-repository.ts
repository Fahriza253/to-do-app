import type {
  AppSnapshot,
  Repository,
  RepositoryDelta,
  SnapshotTransformOutcome,
} from '../../application/index.ts';
import {
  createDefaultSettings,
  type Group,
  type List,
  type Locale,
  type Settings,
  type Step,
  type Task,
} from '../../domain/index.ts';

/**
 * IndexedDB Repository adapter with schema migrations, durable transactions,
 * storage persistence request, and BroadcastChannel multi-tab sync.
 * Ref: PRODUCT.md Section 10.3, NFR-DATA-01 to NFR-DATA-04, AC-15.
 */

const DB_NAME = 'todo-app-db';
const DB_VERSION = 1;
const SETTINGS_KEY = 'app-settings';
const SYNC_CHANNEL_NAME = 'todo-app-sync';

const STORES = {
  groups: 'groups',
  lists: 'lists',
  tasks: 'tasks',
  steps: 'steps',
  settings: 'settings',
} as const;

interface StoredSettingsRecord extends Settings {
  readonly key: string;
}

export function detectDeviceLocale(): Locale {
  if (typeof navigator !== 'undefined' && typeof navigator.language === 'string') {
    if (navigator.language.toLowerCase().startsWith('id')) {
      return 'id';
    }
  }
  return 'en';
}

function requestToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

function runSchemaMigrations(db: IDBDatabase, oldVersion: number): void {
  // NFR-DATA-04: Ordered schema migrations.
  if (oldVersion < 1) {
    const groupsStore = db.createObjectStore(STORES.groups, { keyPath: 'id' });
    groupsStore.createIndex('deletedAt', 'deletedAt', { unique: false });

    const listsStore = db.createObjectStore(STORES.lists, { keyPath: 'id' });
    listsStore.createIndex('groupId', 'groupId', { unique: false });
    listsStore.createIndex('deletedAt', 'deletedAt', { unique: false });

    const tasksStore = db.createObjectStore(STORES.tasks, { keyPath: 'id' });
    tasksStore.createIndex('listId', 'listId', { unique: false });
    tasksStore.createIndex('deletedAt', 'deletedAt', { unique: false });

    const stepsStore = db.createObjectStore(STORES.steps, { keyPath: 'id' });
    stepsStore.createIndex('taskId', 'taskId', { unique: false });

    db.createObjectStore(STORES.settings, { keyPath: 'key' });
  }
}

interface CachedStoreState {
  readonly groups: Map<string, Group>;
  readonly lists: Map<string, List>;
  readonly tasks: Map<string, Task>;
  readonly steps: Map<string, Step>;
  settings: Settings;
}

export class IndexedDBRepository implements Repository {
  private dbPromise: Promise<IDBDatabase> | null = null;
  private cache: CachedStoreState | null = null;
  private loadPromise: Promise<CachedStoreState> | null = null;
  private cacheGeneration = 0;
  private disposed = false;
  private readonly channel: BroadcastChannel | null;
  private readonly listeners = new Set<() => void>();
  private readonly tabId = crypto.randomUUID ? crypto.randomUUID() : String(Math.random());

  constructor() {
    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      this.channel.onmessage = (event: MessageEvent<unknown>) => {
        const data = event.data as { readonly sender?: string } | null;
        if (data && data.sender === this.tabId) return;
        this.invalidateCache();
        for (const listener of this.listeners) {
          listener();
        }
      };
    } else {
      this.channel = null;
    }
  }

  private invalidateCache(): void {
    this.cache = null;
    this.loadPromise = null;
    this.cacheGeneration += 1;
  }

  private getDb(): Promise<IDBDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onupgradeneeded = (event) => {
          const db = request.result;
          runSchemaMigrations(db, event.oldVersion);
        };

        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => {
            db.close();
            this.dbPromise = null;
            this.invalidateCache();
          };
          // NFR-DATA-01: Request persistent storage best-effort.
          if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
            void navigator.storage.persist().catch(() => undefined);
          }
          resolve(db);
        };

        request.onerror = () => {
          this.dbPromise = null;
          reject(request.error ?? new Error('Failed to open IndexedDB'));
        };
      });
    }
    return this.dbPromise;
  }

  private async readSnapshotFromTx(tx: IDBTransaction): Promise<AppSnapshot> {
    const [groups, lists, tasks, steps, storedSettings] = await Promise.all([
      requestToPromise(tx.objectStore(STORES.groups).getAll() as IDBRequest<Group[]>),
      requestToPromise(tx.objectStore(STORES.lists).getAll() as IDBRequest<List[]>),
      requestToPromise(tx.objectStore(STORES.tasks).getAll() as IDBRequest<Task[]>),
      requestToPromise(tx.objectStore(STORES.steps).getAll() as IDBRequest<Step[]>),
      requestToPromise(
        tx.objectStore(STORES.settings).get(SETTINGS_KEY) as IDBRequest<
          StoredSettingsRecord | undefined
        >,
      ),
    ]);

    const settings: Settings = storedSettings
      ? {
          locale: storedSettings.locale,
          theme: storedSettings.theme,
          schemaVersion: storedSettings.schemaVersion,
        }
      : createDefaultSettings(detectDeviceLocale());

    return { groups, lists, tasks, steps, settings };
  }

  private writeSnapshotToTx(tx: IDBTransaction, snapshot: AppSnapshot): void {
    const groupStore = tx.objectStore(STORES.groups);
    const listStore = tx.objectStore(STORES.lists);
    const taskStore = tx.objectStore(STORES.tasks);
    const stepStore = tx.objectStore(STORES.steps);
    const settingsStore = tx.objectStore(STORES.settings);

    groupStore.clear();
    listStore.clear();
    taskStore.clear();
    stepStore.clear();

    for (const g of snapshot.groups) groupStore.put(g);
    for (const l of snapshot.lists) listStore.put(l);
    for (const t of snapshot.tasks) taskStore.put(t);
    for (const s of snapshot.steps) stepStore.put(s);
    settingsStore.put({ ...snapshot.settings, key: SETTINGS_KEY });
  }

  private writeDeltaToTx(tx: IDBTransaction, delta: RepositoryDelta): void {
    if (delta.groups?.length) {
      const store = tx.objectStore(STORES.groups);
      for (const g of delta.groups) store.put(g);
    }
    if (delta.lists?.length) {
      const store = tx.objectStore(STORES.lists);
      for (const l of delta.lists) store.put(l);
    }
    if (delta.tasks?.length) {
      const store = tx.objectStore(STORES.tasks);
      for (const t of delta.tasks) store.put(t);
    }
    if (delta.steps?.length) {
      const store = tx.objectStore(STORES.steps);
      for (const s of delta.steps) store.put(s);
    }
    if (delta.purge?.groupIds?.length) {
      const store = tx.objectStore(STORES.groups);
      for (const id of delta.purge.groupIds) store.delete(id);
    }
    if (delta.purge?.listIds?.length) {
      const store = tx.objectStore(STORES.lists);
      for (const id of delta.purge.listIds) store.delete(id);
    }
    if (delta.purge?.taskIds?.length) {
      const store = tx.objectStore(STORES.tasks);
      for (const id of delta.purge.taskIds) store.delete(id);
    }
    if (delta.purge?.stepIds?.length) {
      const store = tx.objectStore(STORES.steps);
      for (const id of delta.purge.stepIds) store.delete(id);
    }
    if (delta.settings) {
      tx.objectStore(STORES.settings).put({ ...delta.settings, key: SETTINGS_KEY });
    }
  }

  private buildCacheWithDelta(base: AppSnapshot, delta: RepositoryDelta): CachedStoreState {
    const groups = new Map(base.groups.map((g) => [g.id, g]));
    const lists = new Map(base.lists.map((l) => [l.id, l]));
    const tasks = new Map(base.tasks.map((t) => [t.id, t]));
    const steps = new Map(base.steps.map((s) => [s.id, s]));

    for (const g of delta.groups ?? []) groups.set(g.id, g);
    for (const l of delta.lists ?? []) lists.set(l.id, l);
    for (const t of delta.tasks ?? []) tasks.set(t.id, t);
    for (const s of delta.steps ?? []) steps.set(s.id, s);

    for (const id of delta.purge?.groupIds ?? []) groups.delete(id);
    for (const id of delta.purge?.listIds ?? []) lists.delete(id);
    for (const id of delta.purge?.taskIds ?? []) tasks.delete(id);
    for (const id of delta.purge?.stepIds ?? []) steps.delete(id);

    return {
      groups,
      lists,
      tasks,
      steps,
      settings: delta.settings ?? base.settings,
    };
  }

  private async loadStateFromDb(): Promise<CachedStoreState> {
    const db = await this.getDb();
    const tx = db.transaction(
      [STORES.groups, STORES.lists, STORES.tasks, STORES.steps, STORES.settings],
      'readonly',
    );
    const snapshot = await this.readSnapshotFromTx(tx);

    return {
      groups: new Map(snapshot.groups.map((g) => [g.id, g])),
      lists: new Map(snapshot.lists.map((l) => [l.id, l])),
      tasks: new Map(snapshot.tasks.map((t) => [t.id, t])),
      steps: new Map(snapshot.steps.map((s) => [s.id, s])),
      settings: snapshot.settings,
    };
  }

  private ensureCache(): Promise<CachedStoreState> {
    if (this.cache) {
      return Promise.resolve(this.cache);
    }
    if (this.loadPromise) {
      return this.loadPromise;
    }

    const generation = this.cacheGeneration;
    const promise = this.loadStateFromDb().then(
      (state) => {
        if (this.cacheGeneration === generation && !this.disposed) {
          this.cache = state;
          this.loadPromise = null;
          return state;
        }
        if (this.loadPromise === promise) {
          this.loadPromise = null;
        }
        if (this.disposed) {
          return state;
        }
        return this.ensureCache();
      },
      (error: unknown) => {
        if (this.loadPromise === promise) {
          this.loadPromise = null;
        }
        throw error;
      },
    );

    this.loadPromise = promise;
    return promise;
  }

  private broadcastChange(): void {
    this.channel?.postMessage({ sender: this.tabId, type: 'DATA_CHANGED' });
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  dispose(): void {
    this.disposed = true;
    this.invalidateCache();
    this.listeners.clear();
    this.channel?.close();
    if (this.dbPromise) {
      void this.dbPromise.then((db) => db.close()).catch(() => undefined);
      this.dbPromise = null;
    }
  }

  async getGroupById(id: string): Promise<Group | null> {
    const state = await this.ensureCache();
    return state.groups.get(id) ?? null;
  }

  async getListById(id: string): Promise<List | null> {
    const state = await this.ensureCache();
    return state.lists.get(id) ?? null;
  }

  async getTaskById(id: string): Promise<Task | null> {
    const state = await this.ensureCache();
    return state.tasks.get(id) ?? null;
  }

  async getStepById(id: string): Promise<Step | null> {
    const state = await this.ensureCache();
    return state.steps.get(id) ?? null;
  }

  async getSettings(): Promise<Settings> {
    const state = await this.ensureCache();
    return state.settings;
  }

  async listActiveGroups(): Promise<readonly Group[]> {
    const state = await this.ensureCache();
    const result: Group[] = [];
    for (const group of state.groups.values()) {
      if (group.deletedAt === null) result.push(group);
    }
    return result;
  }

  async listActiveLists(filter?: { readonly groupId?: string | null }): Promise<readonly List[]> {
    const state = await this.ensureCache();
    const hasGroupFilter = filter !== undefined && filter.groupId !== undefined;
    const result: List[] = [];
    for (const list of state.lists.values()) {
      if (list.deletedAt !== null) continue;
      if (hasGroupFilter && list.groupId !== filter.groupId) continue;
      result.push(list);
    }
    return result;
  }

  async listActiveTasks(filter?: { readonly listId?: string | null }): Promise<readonly Task[]> {
    const state = await this.ensureCache();
    const hasListFilter = filter !== undefined && filter.listId !== undefined;
    const result: Task[] = [];
    for (const task of state.tasks.values()) {
      if (task.deletedAt !== null) continue;
      if (hasListFilter && task.listId !== filter.listId) continue;
      result.push(task);
    }
    return result;
  }

  async listStepsByTaskId(taskId: string): Promise<readonly Step[]> {
    const state = await this.ensureCache();
    const result: Step[] = [];
    for (const step of state.steps.values()) {
      if (step.taskId === taskId) result.push(step);
    }
    return result;
  }

  async listAllGroups(): Promise<readonly Group[]> {
    const state = await this.ensureCache();
    return Array.from(state.groups.values());
  }

  async listAllLists(): Promise<readonly List[]> {
    const state = await this.ensureCache();
    return Array.from(state.lists.values());
  }

  async listAllTasks(): Promise<readonly Task[]> {
    const state = await this.ensureCache();
    return Array.from(state.tasks.values());
  }

  async listAllSteps(): Promise<readonly Step[]> {
    const state = await this.ensureCache();
    return Array.from(state.steps.values());
  }

  async getSnapshot(): Promise<AppSnapshot> {
    const state = await this.ensureCache();
    return {
      groups: Array.from(state.groups.values()),
      lists: Array.from(state.lists.values()),
      tasks: Array.from(state.tasks.values()),
      steps: Array.from(state.steps.values()),
      settings: state.settings,
    };
  }

  async atomicTransform<T>(
    transform: (current: AppSnapshot) => SnapshotTransformOutcome<T>,
  ): Promise<T> {
    const db = await this.getDb();
    const tx = db.transaction(
      [STORES.groups, STORES.lists, STORES.tasks, STORES.steps, STORES.settings],
      'readwrite',
    );

    const donePromise = transactionDone(tx);
    const current = await this.readSnapshotFromTx(tx);

    let outcome: SnapshotTransformOutcome<T>;
    try {
      outcome = transform(current);
    } catch (error) {
      try {
        tx.abort();
      } catch {
        // Ignore if transaction already finished.
      }
      await donePromise.catch(() => undefined);
      throw error;
    }

    if (!outcome.commit) {
      await donePromise;
      return outcome.result;
    }

    if ('snapshot' in outcome) {
      this.writeSnapshotToTx(tx, outcome.snapshot);
    } else {
      this.writeDeltaToTx(tx, outcome.delta);
    }
    await donePromise;

    this.cacheGeneration += 1;
    this.loadPromise = null;
    if (!this.disposed) {
      if ('snapshot' in outcome) {
        this.cache = {
          groups: new Map(outcome.snapshot.groups.map((g) => [g.id, g])),
          lists: new Map(outcome.snapshot.lists.map((l) => [l.id, l])),
          tasks: new Map(outcome.snapshot.tasks.map((t) => [t.id, t])),
          steps: new Map(outcome.snapshot.steps.map((s) => [s.id, s])),
          settings: outcome.snapshot.settings,
        };
      } else {
        this.cache = this.buildCacheWithDelta(current, outcome.delta);
      }
    }

    this.broadcastChange();
    return outcome.result;
  }
}
