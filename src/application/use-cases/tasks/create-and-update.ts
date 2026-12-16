import {
  addDaysToLocalDate,
  appendPosition,
  canScheduleReminder,
  err,
  validateDueDateTime,
  validateReminderInstant,
  validateTaskNote,
  validateTaskTitle,
  type Result,
  type Task,
} from '../../../domain/index.ts';
import type { AppError } from '../../errors.ts';
import type {
  Clock,
  IdGenerator,
  NotificationPermissionState,
  NotificationScheduler,
  Repository,
} from '../../ports/index.ts';
import { cancelTaskNotifications, runAtomicResult } from '../atomic-mutation.ts';

/**
 * Task creation and editing use cases.
 * Ref: PRODUCT.md FR-TSK-01 to FR-TSK-04, FR-DUE-01..05, FR-REM-01..07, BR-06..15.
 */

export type QuickAddContext =
  | { readonly kind: 'tasks' }
  | { readonly kind: 'today' }
  | { readonly kind: 'upcoming' }
  | { readonly kind: 'list'; readonly listId: string };

export async function createTask(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
    readonly idGenerator: IdGenerator;
  },
  input: {
    readonly title: string;
    readonly context?: QuickAddContext;
    readonly listId?: string | null;
    readonly dueDate?: string | null;
  },
): Promise<Result<Task, AppError>> {
  const validTitle = validateTaskTitle(input.title);
  if (!validTitle.ok) {
    return err({ code: validTitle.error });
  }

  return runAtomicResult(deps, ({ snapshot, now }) => {
    const todayStr = deps.clock.todayDate();

    let listId: string | null = input.listId ?? null;
    let dueDate: string | null = input.dueDate ?? null;

    // BR-13: Quick-add context placement rules
    if (input.context) {
      if (input.context.kind === 'list') {
        listId = input.context.listId;
      } else if (input.context.kind === 'tasks') {
        listId = null;
      } else if (input.context.kind === 'today') {
        listId = null;
        dueDate = dueDate ?? todayStr;
      } else if (input.context.kind === 'upcoming') {
        listId = null;
        dueDate = dueDate ?? addDaysToLocalDate(todayStr, 1);
      }
    }

    if (listId !== null) {
      const parentList = snapshot.lists.find((l) => l.id === listId);
      if (!parentList) {
        return { ok: false, error: { code: 'NOT_FOUND' } };
      }
      if (parentList.deletedAt !== null) {
        return { ok: false, error: { code: 'CONTAINER_DELETED' } };
      }
    }

    const dueRes = validateDueDateTime(dueDate, null);
    if (!dueRes.ok) {
      return { ok: false, error: { code: dueRes.error } };
    }

    const siblingPositions = snapshot.tasks
      .filter((t) => t.deletedAt === null && t.listId === listId)
      .map((t) => t.position);

    const task: Task = {
      id: deps.idGenerator.nextId(),
      listId,
      title: validTitle.value,
      isCompleted: false,
      completedAt: null,
      note: '',
      dueDate: dueRes.value.dueDate,
      dueTime: null,
      reminderAt: null,
      reminderFiredAt: null,
      position: appendPosition(siblingPositions),
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
      deletionBatchId: null,
    };

    return {
      ok: true,
      value: task,
      delta: { tasks: [task] },
    };
  });
}

export interface UpdateTaskInput {
  readonly taskId: string;
  readonly title?: string;
  readonly note?: string;
  readonly dueDate?: string | null;
  readonly dueTime?: string | null;
  readonly reminderAt?: string | null;
}

export interface UpdateTaskOutcome {
  readonly task: Task;
  readonly notificationPermission: NotificationPermissionState;
}

export async function updateTask(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
    readonly notificationScheduler: NotificationScheduler;
  },
  input: UpdateTaskInput,
): Promise<Result<UpdateTaskOutcome, AppError>> {
  return runAtomicResult<
    {
      readonly updated: Task;
      readonly reminderChanged: boolean;
      readonly now: string;
    },
    UpdateTaskOutcome
  >(deps, ({ snapshot, now }) => {
    const existing = snapshot.tasks.find((t) => t.id === input.taskId);
    if (!existing || existing.deletedAt !== null) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    let nextTitle = existing.title;
    if (input.title !== undefined) {
      const res = validateTaskTitle(input.title);
      if (!res.ok) return { ok: false, error: { code: res.error } };
      nextTitle = res.value;
    }

    let nextNote = existing.note;
    if (input.note !== undefined) {
      const res = validateTaskNote(input.note);
      if (!res.ok) return { ok: false, error: { code: res.error } };
      nextNote = res.value;
    }

    let nextDueDate = existing.dueDate;
    let nextDueTime = existing.dueTime;

    if (input.dueDate !== undefined || input.dueTime !== undefined) {
      nextDueDate = input.dueDate !== undefined ? input.dueDate : existing.dueDate;
      // FR-DUE-03: removing the due date also removes the due time.
      nextDueTime =
        nextDueDate === null
          ? null
          : input.dueTime !== undefined
            ? input.dueTime
            : existing.dueTime;

      const dueRes = validateDueDateTime(nextDueDate, nextDueTime);
      if (!dueRes.ok) {
        return { ok: false, error: { code: dueRes.error } };
      }
      nextDueDate = dueRes.value.dueDate;
      nextDueTime = dueRes.value.dueTime;
    }

    let nextReminderAt = existing.reminderAt;
    let nextReminderFiredAt = existing.reminderFiredAt;
    const reminderChanged =
      input.reminderAt !== undefined && input.reminderAt !== existing.reminderAt;

    if (input.reminderAt !== undefined) {
      if (input.reminderAt === null) {
        nextReminderAt = null;
        nextReminderFiredAt = null;
      } else {
        const remRes = validateReminderInstant(input.reminderAt, now);
        if (!remRes.ok) {
          return { ok: false, error: { code: remRes.error } };
        }
        nextReminderAt = remRes.value;
        // BR-15: reset reminderFiredAt whenever reminderAt changes.
        if (reminderChanged) {
          nextReminderFiredAt = null;
        }
      }
    }

    const updated: Task = {
      ...existing,
      title: nextTitle,
      note: nextNote,
      dueDate: nextDueDate,
      dueTime: nextDueTime,
      reminderAt: nextReminderAt,
      reminderFiredAt: nextReminderFiredAt,
      updatedAt: now,
    };

    return {
      ok: true,
      value: { updated, reminderChanged, now },
      delta: { tasks: [updated] },
      postCommit: async (committed) => {
        let permission = await deps.notificationScheduler.getPermission();

        if (input.reminderAt === null) {
          await cancelTaskNotifications(deps.notificationScheduler, [committed.updated.id]);
        } else if (
          (committed.reminderChanged || input.title !== undefined) &&
          canScheduleReminder(committed.updated, committed.now)
        ) {
          // FR-REM-07: request permission contextually when the user sets a reminder.
          if (committed.reminderChanged && permission === 'default') {
            permission = await deps.notificationScheduler.requestPermission();
          }
          if (permission === 'granted' && committed.updated.reminderAt !== null) {
            await deps.notificationScheduler.schedule(
              committed.updated.id,
              committed.updated.reminderAt,
              committed.updated.title,
            );
          }
        }

        return { task: committed.updated, notificationPermission: permission };
      },
    };
  });
}
