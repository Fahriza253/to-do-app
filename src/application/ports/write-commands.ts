import type {
  Group,
  List,
  Locale,
  Result,
  Settings,
  Step,
  Task,
  ThemeMode,
} from '../../domain/index.ts';
import type { AppError } from '../errors.ts';

/**
 * Single-roundtrip, plain-serializable write command seam and effect summaries.
 * Designed for Dexie, InMemory, and future Tauri 2 / SQLite async IPC adapters.
 * Ref: docs/adr/0001-command-based-repository-seam.md, .scratch/command-based-repository/spec.md
 */

export interface ReminderEffects {
  readonly cancelTaskIds: readonly string[];
  readonly scheduleTasks: readonly Task[];
  readonly requestPermissionOnSchedule: boolean;
}

export const EMPTY_REMINDER_EFFECTS: ReminderEffects = {
  cancelTaskIds: [],
  scheduleTasks: [],
  requestPermissionOnSchedule: false,
};

export interface DeleteGroupValue {
  readonly batchId: string;
  readonly affectedListCount: number;
  readonly affectedTaskCount: number;
}

export interface DeleteListValue {
  readonly batchId: string;
  readonly affectedTaskCount: number;
}

export interface MoveListValue {
  readonly list: List;
  readonly targetGroupName: string | null;
}

export interface GroupUngroupedListsValue {
  readonly group: Group;
  readonly lists: readonly List[];
}

export interface DeleteTaskValue {
  readonly batchId: string;
}

export interface MoveTaskValue {
  readonly task: Task;
  readonly targetListName: string | null;
}

export interface RestoreTrashValue {
  readonly detachedToRoot: boolean;
  readonly detachedKind: 'list' | 'task' | null;
  readonly restoredTaskIds: readonly string[];
}

export interface OpenTaskAckValue {
  readonly taskId: string;
  readonly listId: string | null;
}

export type WriteCommand =
  // Groups
  | { readonly type: 'group.create'; readonly id: string; readonly name: string; readonly nowIso: string }
  | { readonly type: 'group.rename'; readonly groupId: string; readonly name: string; readonly nowIso: string }
  | { readonly type: 'group.delete'; readonly groupId: string; readonly batchId: string; readonly nowIso: string }
  | {
      readonly type: 'root.reorder';
      readonly itemType: 'group' | 'list';
      readonly itemId: string;
      readonly targetIndex: number;
      readonly nowIso: string;
    }
  // Lists
  | {
      readonly type: 'list.create';
      readonly id: string;
      readonly name: string;
      readonly groupId: string | null;
      readonly nowIso: string;
    }
  | { readonly type: 'list.rename'; readonly listId: string; readonly name: string; readonly nowIso: string }
  | { readonly type: 'list.delete'; readonly listId: string; readonly batchId: string; readonly nowIso: string }
  | {
      readonly type: 'list.move';
      readonly listId: string;
      readonly targetGroupId: string | null;
      readonly targetIndex?: number;
      readonly nowIso: string;
    }
  | {
      readonly type: 'list.groupUngrouped';
      readonly groupId: string;
      readonly sourceListId: string;
      readonly targetListId: string;
      readonly groupName: string;
      readonly nowIso: string;
    }
  // Tasks
  | {
      readonly type: 'task.create';
      readonly id: string;
      readonly title: string;
      readonly listId: string | null;
      readonly dueDate: string | null;
      readonly nowIso: string;
    }
  | {
      readonly type: 'task.update';
      readonly taskId: string;
      readonly title?: string;
      readonly note?: string;
      readonly dueDate?: string | null;
      readonly dueTime?: string | null;
      readonly reminderAt?: string | null;
      readonly nowIso: string;
    }
  | {
      readonly type: 'task.toggleCompletion';
      readonly taskId: string;
      readonly isCompleted?: boolean;
      readonly nowIso: string;
    }
  | { readonly type: 'task.delete'; readonly taskId: string; readonly batchId: string; readonly nowIso: string }
  | {
      readonly type: 'task.move';
      readonly taskId: string;
      readonly targetListId: string | null;
      readonly targetIndex?: number;
      readonly nowIso: string;
    }
  | { readonly type: 'task.reorder'; readonly taskId: string; readonly targetIndex: number; readonly nowIso: string }
  // Steps
  | {
      readonly type: 'step.create';
      readonly id: string;
      readonly taskId: string;
      readonly title: string;
      readonly nowIso: string;
    }
  | { readonly type: 'step.updateTitle'; readonly stepId: string; readonly title: string; readonly nowIso: string }
  | {
      readonly type: 'step.toggleCompletion';
      readonly stepId: string;
      readonly isCompleted?: boolean;
      readonly nowIso: string;
    }
  | { readonly type: 'step.delete'; readonly stepId: string }
  | { readonly type: 'step.restore'; readonly step: Step; readonly nowIso: string }
  | { readonly type: 'step.reorder'; readonly stepId: string; readonly targetIndex: number; readonly nowIso: string }
  | { readonly type: 'step.promoteToTask'; readonly taskId: string; readonly stepId: string; readonly nowIso: string }
  // Trash
  | {
      readonly type: 'trash.restore';
      readonly targetType: 'group' | 'list' | 'task';
      readonly targetId: string;
      readonly nowIso: string;
    }
  | {
      readonly type: 'trash.purgeItem';
      readonly targetType: 'group' | 'list' | 'task';
      readonly targetId: string;
    }
  | { readonly type: 'trash.empty' }
  | { readonly type: 'trash.autoPurge'; readonly nowIso: string }
  // Reminders
  | { readonly type: 'reminder.markFired'; readonly taskIds: readonly string[]; readonly nowIso: string }
  | { readonly type: 'reminder.ackOnOpen'; readonly taskId: string; readonly nowIso: string }
  // Settings
  | { readonly type: 'settings.update'; readonly locale?: Locale; readonly theme?: ThemeMode };

export interface WriteCommandResultMap {
  readonly 'group.create': Group;
  readonly 'group.rename': Group;
  readonly 'group.delete': DeleteGroupValue;
  readonly 'root.reorder': void;
  readonly 'list.create': List;
  readonly 'list.rename': List;
  readonly 'list.delete': DeleteListValue;
  readonly 'list.move': MoveListValue;
  readonly 'list.groupUngrouped': GroupUngroupedListsValue;
  readonly 'task.create': Task;
  readonly 'task.update': Task;
  readonly 'task.toggleCompletion': Task;
  readonly 'task.delete': DeleteTaskValue;
  readonly 'task.move': MoveTaskValue;
  readonly 'task.reorder': Task;
  readonly 'step.create': Step;
  readonly 'step.updateTitle': Step;
  readonly 'step.toggleCompletion': Step;
  readonly 'step.delete': Step;
  readonly 'step.restore': Step;
  readonly 'step.reorder': Step;
  readonly 'step.promoteToTask': Task;
  readonly 'trash.restore': RestoreTrashValue;
  readonly 'trash.purgeItem': void;
  readonly 'trash.empty': number;
  readonly 'trash.autoPurge': number;
  readonly 'reminder.markFired': readonly Task[];
  readonly 'reminder.ackOnOpen': OpenTaskAckValue | null;
  readonly 'settings.update': Settings;
}

export interface WriteSuccessPayload<T> {
  readonly value: T;
  readonly effects: ReminderEffects;
}

export type WriteExecutionResult<T> = Result<WriteSuccessPayload<T>, AppError>;

export interface ImportBackupCommand {
  readonly parsedPayload: unknown;
  readonly mode: 'merge' | 'replace';
}

export interface ImportBackupExecutionValue {
  readonly importedTaskCount: number;
  readonly previousTaskIds: readonly string[];
  readonly nextTasks: readonly Task[];
}
