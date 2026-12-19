import {
  executeImportBackupInSnapshot,
  executeWriteCommandInSnapshot,
  type AppError,
  type AppSnapshot,
  type ImportBackupCommand,
  type ImportBackupExecutionValue,
  type Repository,
  type RepositoryDelta,
  type WriteCommand,
  type WriteCommandResultMap,
  type WriteExecutionResult,
} from '../../application/index.ts';
import {
  createDefaultSettings,
  type Group,
  type List,
  type Result,
  type Settings,
  type Step,
  type Task,
} from '../../domain/index.ts';
import { detectDeviceLocale } from './detect-locale.ts';
import {
  DB_NAME,
  SETTINGS_KEY,
  SYNC_CHANNEL_NAME,
  TodoDexieDb,
} from './todo-dexie-db.ts';

/**
 * Dexie.js Repository adapter with in-memory read caching, durable atomic
 * transactions, storage persistence request, and BroadcastChannel multi-tab sync.
 * Ref: .scratch/dexie-migration/spec.md, PRODUCT.md Section 10.3, NFR-DATA-01 to NFR-DATA-04.
 */

interface CachedStoreState {
  readonly groups: Map<string, Group>;
  readonly lists: Map<string, List>;
  readonly tasks: Map<string, Task>;
  readonly steps: Map<string, Step>;
  settings: Settings;
}

export class DexieRepository implements Repository {
  private readonly dbName: string;
  private dbPromise: Promise<TodoDexieDb> | null = null;
  private cache: CachedStoreState | null = null;
  private loadPromise: Promise<CachedStoreState> | null = null;
  private cacheGeneration = 0;
  private disposed = false;
  private readonly channel: BroadcastChannel | null;
  private readonly listeners = new Set<() => void>();
  private readonly tabId =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : String(Math.random());

  constructor(dbName: string = DB_NAME) {
    this.dbName = dbName;

    if (typeof BroadcastChannel !== 'undefined') {
      this.channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      this.channel.onmessage = (event: MessageEvent<unknown>) => {
        if (this.disposed) return;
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

  private getDb(): Promise<TodoDexieDb> {
    if (!this.dbPromise) {
      const db = new TodoDexieDb(this.dbName);
      db.on('versionchange', () => {
        db.close();
        if (this.dbPromise === openPromise) {
          this.dbPromise = null;
        }
        this.invalidateCache();
      });

      const openPromise = db.open().then(
        () => {
          if (this.disposed) {
            db.close();
            throw new Error('DexieRepository has been disposed');
          }
          // NFR-DATA-01: Request persistent storage best-effort.
          if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
            void navigator.storage.persist().catch(() => undefined);
          }
          return db;
        },
        (error: unknown) => {
          db.close();
          if (this.dbPromise === openPromise) {
            this.dbPromise = null;
          }
          throw error;
        },
      );

      this.dbPromise = openPromise;
    }
    return this.dbPromise;
  }

  private async readSnapshotFromDb(db: TodoDexieDb): Promise<AppSnapshot> {
    const [groups, lists, tasks, steps, storedSettings] = await Promise.all([
      db.groups.toArray(),
      db.lists.toArray(),
      db.tasks.toArray(),
      db.steps.toArray(),
      db.settings.get(SETTINGS_KEY),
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

  private async writeSnapshotToDb(db: TodoDexieDb, snapshot: AppSnapshot): Promise<void> {
    await Promise.all([
      db.groups.clear(),
      db.lists.clear(),
      db.tasks.clear(),
      db.steps.clear(),
    ]);

    const writes: Array<Promise<unknown>> = [
      db.settings.put({ ...snapshot.settings, key: SETTINGS_KEY }),
    ];
    if (snapshot.groups.length) {
      writes.push(db.groups.bulkPut([...snapshot.groups]));
    }
    if (snapshot.lists.length) {
      writes.push(db.lists.bulkPut([...snapshot.lists]));
    }
    if (snapshot.tasks.length) {
      writes.push(db.tasks.bulkPut([...snapshot.tasks]));
    }
    if (snapshot.steps.length) {
      writes.push(db.steps.bulkPut([...snapshot.steps]));
    }
    await Promise.all(writes);
  }

  private async writeDeltaToDb(db: TodoDexieDb, delta: RepositoryDelta): Promise<void> {
    const writes: Array<Promise<unknown>> = [];

    if (delta.groups?.length) {
      writes.push(db.groups.bulkPut([...delta.groups]));
    }
    if (delta.lists?.length) {
      writes.push(db.lists.bulkPut([...delta.lists]));
    }
    if (delta.tasks?.length) {
      writes.push(db.tasks.bulkPut([...delta.tasks]));
    }
    if (delta.steps?.length) {
      writes.push(db.steps.bulkPut([...delta.steps]));
    }
    if (delta.purge?.groupIds?.length) {
      writes.push(db.groups.bulkDelete([...delta.purge.groupIds]));
    }
    if (delta.purge?.listIds?.length) {
      writes.push(db.lists.bulkDelete([...delta.purge.listIds]));
    }
    if (delta.purge?.taskIds?.length) {
      writes.push(db.tasks.bulkDelete([...delta.purge.taskIds]));
    }
    if (delta.purge?.stepIds?.length) {
      writes.push(db.steps.bulkDelete([...delta.purge.stepIds]));
    }
    if (delta.settings) {
      writes.push(db.settings.put({ ...delta.settings, key: SETTINGS_KEY }));
    }

    if (writes.length > 0) {
      await Promise.all(writes);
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
    const snapshot = await db.transaction(
      'r',
      [db.groups, db.lists, db.tasks, db.steps, db.settings],
      () => this.readSnapshotFromDb(db),
    );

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
      const pending = this.dbPromise;
      this.dbPromise = null;
      void pending.then((db) => db.close()).catch(() => undefined);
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

  private buildCacheFromSnapshot(snapshot: AppSnapshot): CachedStoreState {
    return {
      groups: new Map(snapshot.groups.map((g) => [g.id, g])),
      lists: new Map(snapshot.lists.map((l) => [l.id, l])),
      tasks: new Map(snapshot.tasks.map((t) => [t.id, t])),
      steps: new Map(snapshot.steps.map((s) => [s.id, s])),
      settings: snapshot.settings,
    };
  }

  private commitCacheUpdate(
    update:
      | { readonly kind: 'snapshot'; readonly snapshot: AppSnapshot }
      | { readonly kind: 'delta'; readonly base: AppSnapshot; readonly delta: RepositoryDelta },
  ): void {
    this.cacheGeneration += 1;
    this.loadPromise = null;
    if (!this.disposed) {
      this.cache =
        update.kind === 'snapshot'
          ? this.buildCacheFromSnapshot(update.snapshot)
          : this.buildCacheWithDelta(update.base, update.delta);
    }
    this.broadcastChange();
  }

  async execute<C extends WriteCommand>(
    command: C,
  ): Promise<WriteExecutionResult<WriteCommandResultMap[C['type']]>> {
    const db = await this.getDb();

    const { current, outcome } = await db.transaction(
      'rw',
      [db.groups, db.lists, db.tasks, db.steps, db.settings],
      async () => {
        const snapshot = await this.readSnapshotFromDb(db);
        const plan = executeWriteCommandInSnapshot(snapshot, command);
        if (plan.commit) {
          await this.writeDeltaToDb(db, plan.delta);
        }
        return { current: snapshot, outcome: plan };
      },
    );

    if (!outcome.commit) {
      return outcome.result;
    }

    this.commitCacheUpdate({ kind: 'delta', base: current, delta: outcome.delta });
    return outcome.result;
  }

  async importBackup(
    command: ImportBackupCommand,
  ): Promise<Result<ImportBackupExecutionValue, AppError>> {
    const db = await this.getDb();

    const outcome = await db.transaction(
      'rw',
      [db.groups, db.lists, db.tasks, db.steps, db.settings],
      async () => {
        const snapshot = await this.readSnapshotFromDb(db);
        const plan = executeImportBackupInSnapshot(snapshot, command);
        if (plan.commit) {
          await this.writeSnapshotToDb(db, plan.snapshot);
        }
        return plan;
      },
    );

    if (!outcome.commit) {
      return outcome.result;
    }

    this.commitCacheUpdate({ kind: 'snapshot', snapshot: outcome.snapshot });
    return outcome.result;
  }
}
