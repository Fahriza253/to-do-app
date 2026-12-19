import { err, ok, type Result, type Step, type Task } from '../../../domain/index.ts';
import type { AppError } from '../../errors.ts';
import type { Clock, IdGenerator, Repository } from '../../ports/index.ts';

/**
 * Step ordering and promotion use cases.
 * Ref: PRODUCT.md FR-STP-05, FR-STP-06, BR-11.
 */

export async function reorderStep(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
  },
  input: { readonly stepId: string; readonly targetIndex: number },
): Promise<Result<Step, AppError>> {
  const res = await deps.repository.execute({
    type: 'step.reorder',
    stepId: input.stepId,
    targetIndex: input.targetIndex,
    nowIso: deps.clock.now(),
  });
  return res.ok ? ok(res.value.value) : err(res.error);
}

/**
 * FR-STP-06: Promotes a step to a task in the same list as its parent task.
 */
export async function promoteStepToTask(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
    readonly idGenerator: IdGenerator;
  },
  input: { readonly stepId: string },
): Promise<Result<Task, AppError>> {
  const res = await deps.repository.execute({
    type: 'step.promoteToTask',
    taskId: deps.idGenerator.nextId(),
    stepId: input.stepId,
    nowIso: deps.clock.now(),
  });
  return res.ok ? ok(res.value.value) : err(res.error);
}

