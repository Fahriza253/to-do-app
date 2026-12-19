import type { Group, List, Result, Settings, Step, Task } from '../../domain/index.ts';
import type { AppError } from '../errors.ts';
import type {
  ImportBackupCommand,
  ImportBackupExecutionValue,
  WriteCommand,
  WriteCommandResultMap,
  WriteExecutionResult,
} from './write-commands.ts';

/**
 * Persistence port (implemented by IndexedDB in web, or SQLite in Tauri).
 * Ref: PRODUCT.md Section 10.3, NFR-DATA-01 to NFR-DATA-04.
 */

export interface AppSnapshot {
  readonly groups: readonly Group[];
  readonly lists: readonly List[];
  readonly tasks: readonly Task[];
  readonly steps: readonly Step[];
  readonly settings: Settings;
}

export interface RepositoryDelta {
  readonly groups?: readonly Group[];
  readonly lists?: readonly List[];
  readonly tasks?: readonly Task[];
  readonly steps?: readonly Step[];
  readonly purge?: {
    readonly groupIds?: readonly string[];
    readonly listIds?: readonly string[];
    readonly taskIds?: readonly string[];
    readonly stepIds?: readonly string[];
  };
  readonly settings?: Settings;
}

export interface Repository {
  // Granular single-entity reads
  getGroupById(id: string): Promise<Group | null>;
  getListById(id: string): Promise<List | null>;
  getTaskById(id: string): Promise<Task | null>;
  getStepById(id: string): Promise<Step | null>;
  getSettings(): Promise<Settings>;

  // Scoped collection reads (mirror indexed SQL WHERE clauses in Rust/SQLite)
  listActiveGroups(): Promise<readonly Group[]>;
  listActiveLists(filter?: { readonly groupId?: string | null }): Promise<readonly List[]>;
  listActiveTasks(filter?: { readonly listId?: string | null }): Promise<readonly Task[]>;
  listStepsByTaskId(taskId: string): Promise<readonly Step[]>;

  // Bulk / Trash / Backup reads
  listAllGroups(): Promise<readonly Group[]>;
  listAllLists(): Promise<readonly List[]>;
  listAllTasks(): Promise<readonly Task[]>;
  listAllSteps(): Promise<readonly Step[]>;
  getSnapshot(): Promise<AppSnapshot>;

  // Command-based write seam & bulk backup import (docs/adr/0001-command-based-repository-seam.md)
  execute<C extends WriteCommand>(
    command: C,
  ): Promise<WriteExecutionResult<WriteCommandResultMap[C['type']]>>;
  importBackup(
    command: ImportBackupCommand,
  ): Promise<Result<ImportBackupExecutionValue, AppError>>;

  /** Subscribe to changes initiated in other tabs (NFR-DATA-03). */
  subscribe(listener: () => void): () => void;
  dispose?(): void;
}
