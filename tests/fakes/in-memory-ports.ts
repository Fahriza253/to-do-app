import {
  executeImportBackupInSnapshot,
  executeWriteCommandInSnapshot,
  type AppError,
  type AppSnapshot,
  type Clock,
  type FileGateway,
  type IdGenerator,
  type ImportBackupCommand,
  type ImportBackupExecutionValue,
  type NotificationPermissionState,
  type NotificationScheduler,
  type PickTextFileResult,
  type Repository,
  type RepositoryDelta,
  type SaveTextFileResult,
  type WriteCommand,
  type WriteCommandResultMap,
  type WriteExecutionResult,
} from '../../src/application/index.ts';
import {
  createDefaultSettings,
  type Group,
  type List,
  type LocalDateTimeParts,
  type Result,
  type Settings,
  type Step,
  type Task,
  type TimeZoneProjector,
} from '../../src/domain/index.ts';
import { intlTimeZoneProjector } from '../../src/infrastructure/index.ts';

export class FakeClock implements Clock {
  private currentIso: string;
  private tz: string;
  private readonly projector: TimeZoneProjector;

  constructor(
    initialIso = '2026-11-14T14:10:00.000Z',
    timeZone = 'UTC',
    projector: TimeZoneProjector = intlTimeZoneProjector,
  ) {
    this.currentIso = initialIso;
    this.tz = timeZone;
    this.projector = projector;
  }

  now(): string {
    return this.currentIso;
  }

  timeZone(): string {
    return this.tz;
  }

  todayDate(): string {
    return this.toLocalParts(this.currentIso).date;
  }

  toLocalParts(utcIso: string): LocalDateTimeParts {
    return this.projector.toLocalDateTimeParts(utcIso, this.tz);
  }

  localToUtcIso(dateStr: string, timeStr: string): string {
    return this.projector.localDateTimeToUtcIso(dateStr, timeStr, this.tz);
  }

  toLocalDateTimeParts(utcIso: string, timeZone: string): LocalDateTimeParts {
    return this.projector.toLocalDateTimeParts(utcIso, timeZone);
  }

  localDateTimeToUtcIso(dateStr: string, timeStr: string, timeZone: string): string {
    return this.projector.localDateTimeToUtcIso(dateStr, timeStr, timeZone);
  }

  setNow(iso: string): void {
    this.currentIso = iso;
  }

  setTimeZone(tz: string): void {
    this.tz = tz;
  }

  advanceMinutes(minutes: number): void {
    this.currentIso = new Date(Date.parse(this.currentIso) + minutes * 60_000).toISOString();
  }
}

export class FakeIdGenerator implements IdGenerator {
  private counter = 0;

  nextId(): string {
    this.counter += 1;
    return `id-${String(this.counter).padStart(4, '0')}`;
  }
}

export class FakeNotificationScheduler implements NotificationScheduler {
  public permission: NotificationPermissionState = 'granted';
  public nextPermissionAfterRequest: NotificationPermissionState | null = null;
  public requestCalls = 0;
  public readonly scheduled = new Map<string, { readonly atIso: string; readonly title: string }>();
  public readonly cancelledIds: string[] = [];

  async schedule(taskId: string, atIso: string, title: string): Promise<void> {
    this.scheduled.set(taskId, { atIso, title });
  }

  async cancel(taskId: string): Promise<void> {
    this.scheduled.delete(taskId);
    this.cancelledIds.push(taskId);
  }

  async getPermission(): Promise<NotificationPermissionState> {
    return this.permission;
  }

  async requestPermission(): Promise<NotificationPermissionState> {
    this.requestCalls += 1;
    if (this.nextPermissionAfterRequest !== null) {
      this.permission = this.nextPermissionAfterRequest;
    }
    return this.permission;
  }
}

export class FakeFileGateway implements FileGateway {
  public savedFiles: Array<{ filename: string; content: string; mimeType: string }> = [];
  public nextPickedContent: string | null = null;
  public nextPickResult: PickTextFileResult | null = null;
  public nextSaveResult: SaveTextFileResult = { status: 'saved' };

  async saveTextFile(
    filename: string,
    content: string,
    mimeType: string,
  ): Promise<SaveTextFileResult> {
    if (this.nextSaveResult.status === 'saved') {
      this.savedFiles.push({ filename, content, mimeType });
    }
    return this.nextSaveResult;
  }

  async pickTextFile(_accept: string): Promise<PickTextFileResult> {
    if (this.nextPickResult !== null) {
      const res = this.nextPickResult;
      this.nextPickResult = null;
      return res;
    }
    return this.nextPickedContent !== null
      ? { status: 'picked', content: this.nextPickedContent }
      : { status: 'cancelled' };
  }
}

export class InMemoryRepository implements Repository {
  private groups = new Map<string, Group>();
  private lists = new Map<string, List>();
  private tasks = new Map<string, Task>();
  private steps = new Map<string, Step>();
  private settings: Settings = createDefaultSettings('en');
  private readonly listeners = new Set<() => void>();

  constructor(initial?: Partial<AppSnapshot>) {
    if (initial) {
      for (const g of initial.groups ?? []) this.groups.set(g.id, g);
      for (const l of initial.lists ?? []) this.lists.set(l.id, l);
      for (const t of initial.tasks ?? []) this.tasks.set(t.id, t);
      for (const s of initial.steps ?? []) this.steps.set(s.id, s);
      if (initial.settings) this.settings = initial.settings;
    }
  }

  async getGroupById(id: string): Promise<Group | null> {
    return this.groups.get(id) ?? null;
  }

  async getListById(id: string): Promise<List | null> {
    return this.lists.get(id) ?? null;
  }

  async getTaskById(id: string): Promise<Task | null> {
    return this.tasks.get(id) ?? null;
  }

  async getStepById(id: string): Promise<Step | null> {
    return this.steps.get(id) ?? null;
  }

  async getSettings(): Promise<Settings> {
    return this.settings;
  }

  async listActiveGroups(): Promise<readonly Group[]> {
    const result: Group[] = [];
    for (const group of this.groups.values()) {
      if (group.deletedAt === null) result.push(group);
    }
    return result;
  }

  async listActiveLists(filter?: { readonly groupId?: string | null }): Promise<readonly List[]> {
    const hasGroupFilter = filter !== undefined && filter.groupId !== undefined;
    const result: List[] = [];
    for (const list of this.lists.values()) {
      if (list.deletedAt !== null) continue;
      if (hasGroupFilter && list.groupId !== filter.groupId) continue;
      result.push(list);
    }
    return result;
  }

  async listActiveTasks(filter?: { readonly listId?: string | null }): Promise<readonly Task[]> {
    const hasListFilter = filter !== undefined && filter.listId !== undefined;
    const result: Task[] = [];
    for (const task of this.tasks.values()) {
      if (task.deletedAt !== null) continue;
      if (hasListFilter && task.listId !== filter.listId) continue;
      result.push(task);
    }
    return result;
  }

  async listStepsByTaskId(taskId: string): Promise<readonly Step[]> {
    const result: Step[] = [];
    for (const step of this.steps.values()) {
      if (step.taskId === taskId) result.push(step);
    }
    return result;
  }

  async listAllGroups(): Promise<readonly Group[]> {
    return Array.from(this.groups.values());
  }

  async listAllLists(): Promise<readonly List[]> {
    return Array.from(this.lists.values());
  }

  async listAllTasks(): Promise<readonly Task[]> {
    return Array.from(this.tasks.values());
  }

  async listAllSteps(): Promise<readonly Step[]> {
    return Array.from(this.steps.values());
  }

  async getSnapshot(): Promise<AppSnapshot> {
    return {
      groups: Array.from(this.groups.values()),
      lists: Array.from(this.lists.values()),
      tasks: Array.from(this.tasks.values()),
      steps: Array.from(this.steps.values()),
      settings: this.settings,
    };
  }

  private currentSnapshot(): AppSnapshot {
    return {
      groups: Array.from(this.groups.values()),
      lists: Array.from(this.lists.values()),
      tasks: Array.from(this.tasks.values()),
      steps: Array.from(this.steps.values()),
      settings: this.settings,
    };
  }

  private applySnapshot(snapshot: AppSnapshot): void {
    this.groups = new Map(snapshot.groups.map((g) => [g.id, g]));
    this.lists = new Map(snapshot.lists.map((l) => [l.id, l]));
    this.tasks = new Map(snapshot.tasks.map((t) => [t.id, t]));
    this.steps = new Map(snapshot.steps.map((s) => [s.id, s]));
    this.settings = snapshot.settings;
  }

  private applyDelta(delta: RepositoryDelta): void {
    for (const g of delta.groups ?? []) this.groups.set(g.id, g);
    for (const l of delta.lists ?? []) this.lists.set(l.id, l);
    for (const t of delta.tasks ?? []) this.tasks.set(t.id, t);
    for (const s of delta.steps ?? []) this.steps.set(s.id, s);
    for (const id of delta.purge?.groupIds ?? []) this.groups.delete(id);
    for (const id of delta.purge?.listIds ?? []) this.lists.delete(id);
    for (const id of delta.purge?.taskIds ?? []) this.tasks.delete(id);
    for (const id of delta.purge?.stepIds ?? []) this.steps.delete(id);
    if (delta.settings) {
      this.settings = delta.settings;
    }
  }

  async execute<C extends WriteCommand>(
    command: C,
  ): Promise<WriteExecutionResult<WriteCommandResultMap[C['type']]>> {
    const plan = executeWriteCommandInSnapshot(this.currentSnapshot(), command);
    if (!plan.commit) {
      return plan.result;
    }
    this.applyDelta(plan.delta);
    this.notify();
    return plan.result;
  }

  async importBackup(
    command: ImportBackupCommand,
  ): Promise<Result<ImportBackupExecutionValue, AppError>> {
    const plan = executeImportBackupInSnapshot(this.currentSnapshot(), command);
    if (!plan.commit) {
      return plan.result;
    }
    this.applySnapshot(plan.snapshot);
    this.notify();
    return plan.result;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  dispose(): void {
    this.listeners.clear();
  }

  private notify(): void {
    for (const listener of this.listeners) listener();
  }
}
