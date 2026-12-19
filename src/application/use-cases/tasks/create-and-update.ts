import {
  addDaysToLocalDate,
  err,
  ok,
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
import { reconcileReminderEffects } from '../atomic-mutation.ts';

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

  const now = deps.clock.now();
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

  const dueRes = validateDueDateTime(dueDate, null);
  if (!dueRes.ok) {
    return err({ code: dueRes.error });
  }

  const res = await deps.repository.execute({
    type: 'task.create',
    id: deps.idGenerator.nextId(),
    title: validTitle.value,
    listId,
    dueDate: dueRes.value.dueDate,
    nowIso: now,
  });
  return res.ok ? ok(res.value.value) : err(res.error);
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
  const now = deps.clock.now();

  let title: string | undefined;
  if (input.title !== undefined) {
    const res = validateTaskTitle(input.title);
    if (!res.ok) return err({ code: res.error });
    title = res.value;
  }

  let note: string | undefined;
  if (input.note !== undefined) {
    const res = validateTaskNote(input.note);
    if (!res.ok) return err({ code: res.error });
    note = res.value;
  }

  let reminderAt: string | null | undefined;
  if (input.reminderAt !== undefined) {
    if (input.reminderAt === null) {
      reminderAt = null;
    } else {
      const remRes = validateReminderInstant(input.reminderAt, now);
      if (!remRes.ok) {
        return err({ code: remRes.error });
      }
      reminderAt = remRes.value;
    }
  }

  const res = await deps.repository.execute({
    type: 'task.update',
    taskId: input.taskId,
    title,
    note,
    dueDate: input.dueDate,
    dueTime: input.dueTime,
    reminderAt,
    nowIso: now,
  });
  if (!res.ok) {
    return err(res.error);
  }

  // FR-REM-07: reconcile cancellation / contextual permission request / scheduling after commit.
  const permission = await reconcileReminderEffects(
    deps.notificationScheduler,
    res.value.effects,
    { readPermission: true },
  );

  return ok({
    task: res.value.value,
    notificationPermission: permission ?? (await deps.notificationScheduler.getPermission()),
  });
}

