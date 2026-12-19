import {
  err,
  ok,
  validateGroupName,
  type Group,
  type Result,
} from '../../domain/index.ts';
import type { AppError } from '../errors.ts';
import type {
  Clock,
  IdGenerator,
  NotificationScheduler,
  Repository,
} from '../ports/index.ts';
import { reconcileReminderEffects } from './atomic-mutation.ts';

/**
 * Group use cases.
 * Ref: PRODUCT.md FR-GRP-01 to FR-GRP-05, BR-02, BR-03, BR-11.
 */

export async function createGroup(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
    readonly idGenerator: IdGenerator;
  },
  input: { readonly name: string },
): Promise<Result<Group, AppError>> {
  const validName = validateGroupName(input.name);
  if (!validName.ok) {
    return err({ code: validName.error });
  }

  const res = await deps.repository.execute({
    type: 'group.create',
    id: deps.idGenerator.nextId(),
    name: validName.value,
    nowIso: deps.clock.now(),
  });
  return res.ok ? ok(res.value.value) : err(res.error);
}

export async function renameGroup(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
  },
  input: { readonly groupId: string; readonly name: string },
): Promise<Result<Group, AppError>> {
  const validName = validateGroupName(input.name);
  if (!validName.ok) {
    return err({ code: validName.error });
  }

  const res = await deps.repository.execute({
    type: 'group.rename',
    groupId: input.groupId,
    name: validName.value,
    nowIso: deps.clock.now(),
  });
  return res.ok ? ok(res.value.value) : err(res.error);
}

export interface DeleteGroupOutcome {
  readonly batchId: string;
  readonly affectedListCount: number;
  readonly affectedTaskCount: number;
}

export async function deleteGroup(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
    readonly idGenerator: IdGenerator;
    readonly notificationScheduler: NotificationScheduler;
  },
  input: { readonly groupId: string },
): Promise<Result<DeleteGroupOutcome, AppError>> {
  const res = await deps.repository.execute({
    type: 'group.delete',
    groupId: input.groupId,
    batchId: deps.idGenerator.nextId(),
    nowIso: deps.clock.now(),
  });
  if (!res.ok) {
    return err(res.error);
  }

  // FR-REM-08 / BR-06: cancel pending notifications for soft-deleted tasks.
  await reconcileReminderEffects(deps.notificationScheduler, res.value.effects);
  return ok(res.value.value);
}

/**
 * Reorders a root sidebar item (either a Group or an ungrouped List) in the shared
 * root position space (BR-11, FR-GRP-05, FR-LST-07).
 */
export async function reorderRootItem(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
  },
  input: {
    readonly itemType: 'group' | 'list';
    readonly itemId: string;
    readonly targetIndex: number;
  },
): Promise<Result<void, AppError>> {
  const res = await deps.repository.execute({
    type: 'root.reorder',
    itemType: input.itemType,
    itemId: input.itemId,
    targetIndex: input.targetIndex,
    nowIso: deps.clock.now(),
  });
  return res.ok ? ok(undefined) : err(res.error);
}

