import {
  err,
  ok,
  validateListName,
  type Group,
  type List,
  type Result,
} from '../../../domain/index.ts';
import type { AppError } from '../../errors.ts';
import type { Clock, IdGenerator, Repository } from '../../ports/index.ts';

/**
 * List organization (move and group-on-drop) use cases.
 * Ref: PRODUCT.md FR-LST-06 to FR-LST-08, BR-11, BR-12.
 */

export interface MoveListOutcome {
  readonly list: List;
  readonly targetGroupName: string | null;
}

export async function moveList(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
  },
  input: {
    readonly listId: string;
    readonly targetGroupId: string | null;
    readonly targetIndex?: number;
  },
): Promise<Result<MoveListOutcome, AppError>> {
  const res = await deps.repository.execute({
    type: 'list.move',
    listId: input.listId,
    targetGroupId: input.targetGroupId,
    targetIndex: input.targetIndex,
    nowIso: deps.clock.now(),
  });
  return res.ok ? ok(res.value.value) : err(res.error);
}

/**
 * FR-LST-08: Dragging an ungrouped list onto another ungrouped list creates
 * a new group containing both.
 */
export async function groupUngroupedLists(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
    readonly idGenerator: IdGenerator;
  },
  input: {
    readonly sourceListId: string;
    readonly targetListId: string;
    readonly groupName: string;
  },
): Promise<Result<{ readonly group: Group; readonly lists: readonly List[] }, AppError>> {
  if (input.sourceListId === input.targetListId) {
    return err({ code: 'INVALID_MOVE_TARGET' });
  }

  const validName = validateListName(input.groupName);
  if (!validName.ok) {
    return err({ code: validName.error });
  }

  const res = await deps.repository.execute({
    type: 'list.groupUngrouped',
    groupId: deps.idGenerator.nextId(),
    sourceListId: input.sourceListId,
    targetListId: input.targetListId,
    groupName: validName.value,
    nowIso: deps.clock.now(),
  });
  return res.ok ? ok(res.value.value) : err(res.error);
}

