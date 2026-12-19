import {
  err,
  ok,
  validateListName,
  type List,
  type Result,
} from '../../../domain/index.ts';
import type { AppError } from '../../errors.ts';
import type {
  Clock,
  IdGenerator,
  NotificationScheduler,
  Repository,
} from '../../ports/index.ts';
import { reconcileReminderEffects } from '../atomic-mutation.ts';

/**
 * List CRUD use cases.
 * Ref: PRODUCT.md FR-LST-01 to FR-LST-05, BR-01, BR-02, BR-03, BR-11.
 */

export async function createList(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
    readonly idGenerator: IdGenerator;
  },
  input: { readonly name: string; readonly groupId?: string | null },
): Promise<Result<List, AppError>> {
  const validName = validateListName(input.name);
  if (!validName.ok) {
    return err({ code: validName.error });
  }

  const res = await deps.repository.execute({
    type: 'list.create',
    id: deps.idGenerator.nextId(),
    name: validName.value,
    groupId: input.groupId ?? null,
    nowIso: deps.clock.now(),
  });
  return res.ok ? ok(res.value.value) : err(res.error);
}

export async function renameList(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
  },
  input: { readonly listId: string; readonly name: string },
): Promise<Result<List, AppError>> {
  const validName = validateListName(input.name);
  if (!validName.ok) {
    return err({ code: validName.error });
  }

  const res = await deps.repository.execute({
    type: 'list.rename',
    listId: input.listId,
    name: validName.value,
    nowIso: deps.clock.now(),
  });
  return res.ok ? ok(res.value.value) : err(res.error);
}

export interface DeleteListOutcome {
  readonly batchId: string;
  readonly affectedTaskCount: number;
}

export async function deleteList(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
    readonly idGenerator: IdGenerator;
    readonly notificationScheduler: NotificationScheduler;
  },
  input: { readonly listId: string },
): Promise<Result<DeleteListOutcome, AppError>> {
  const res = await deps.repository.execute({
    type: 'list.delete',
    listId: input.listId,
    batchId: deps.idGenerator.nextId(),
    nowIso: deps.clock.now(),
  });
  if (!res.ok) {
    return err(res.error);
  }

  await reconcileReminderEffects(deps.notificationScheduler, res.value.effects);
  return ok(res.value.value);
}

