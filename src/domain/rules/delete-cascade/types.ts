import type { Group, List, Step, Task } from '../../entities/index.ts';

/**
 * Shared types and constants for soft-delete cascade, restore, and purge rules.
 * Ref: PRODUCT.md BR-03, BR-04, BR-05, FR-TRS-01 to FR-TRS-05.
 */

export const TRASH_RETENTION_DAYS = 30;

export interface DomainCollectionState {
  readonly groups: readonly Group[];
  readonly lists: readonly List[];
  readonly tasks: readonly Task[];
  readonly steps: readonly Step[];
}

export interface SoftDeletePlan {
  readonly updatedGroups: readonly Group[];
  readonly updatedLists: readonly List[];
  readonly updatedTasks: readonly Task[];
  readonly affectedListCount: number;
  readonly affectedTaskCount: number;
  readonly cancelledTaskIds: readonly string[];
}

export interface RestorePlan {
  readonly updatedGroups: readonly Group[];
  readonly updatedLists: readonly List[];
  readonly updatedTasks: readonly Task[];
  readonly detachedToRoot: boolean;
  readonly detachedKind: 'list' | 'task' | null;
  readonly restoredTaskIds: readonly string[];
}

export interface PurgePlan {
  readonly groupIds: readonly string[];
  readonly listIds: readonly string[];
  readonly taskIds: readonly string[];
  readonly stepIds: readonly string[];
}
