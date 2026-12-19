import {
  err,
  ok,
  validateStepTitle,
  type Result,
  type Step,
} from '../../../domain/index.ts';
import type { AppError } from '../../errors.ts';
import type { Clock, IdGenerator, Repository } from '../../ports/index.ts';

/**
 * Step CRUD and completion use cases.
 * Ref: PRODUCT.md FR-STP-01 to FR-STP-04, FR-STP-07, FR-STP-08, BR-11, BR-14.
 */

export async function createStep(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
    readonly idGenerator: IdGenerator;
  },
  input: { readonly taskId: string; readonly title: string },
): Promise<Result<Step, AppError>> {
  const validTitle = validateStepTitle(input.title);
  if (!validTitle.ok) {
    return err({ code: validTitle.error });
  }

  const res = await deps.repository.execute({
    type: 'step.create',
    id: deps.idGenerator.nextId(),
    taskId: input.taskId,
    title: validTitle.value,
    nowIso: deps.clock.now(),
  });
  return res.ok ? ok(res.value.value) : err(res.error);
}

export async function updateStepTitle(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
  },
  input: { readonly stepId: string; readonly title: string },
): Promise<Result<Step, AppError>> {
  const validTitle = validateStepTitle(input.title);
  if (!validTitle.ok) {
    return err({ code: validTitle.error });
  }

  const res = await deps.repository.execute({
    type: 'step.updateTitle',
    stepId: input.stepId,
    title: validTitle.value,
    nowIso: deps.clock.now(),
  });
  return res.ok ? ok(res.value.value) : err(res.error);
}

export async function toggleStepCompletion(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
  },
  input: { readonly stepId: string; readonly isCompleted?: boolean },
): Promise<Result<Step, AppError>> {
  // FR-STP-07: completing all steps does NOT auto-complete the parent task.
  const res = await deps.repository.execute({
    type: 'step.toggleCompletion',
    stepId: input.stepId,
    isCompleted: input.isCompleted,
    nowIso: deps.clock.now(),
  });
  return res.ok ? ok(res.value.value) : err(res.error);
}

/**
 * FR-STP-04: Steps are deleted immediately (no Trash) and return the snapshot
 * of the deleted step for in-session Undo via restoreDeletedStep.
 */
export async function deleteStep(
  deps: { readonly repository: Repository },
  input: { readonly stepId: string },
): Promise<Result<Step, AppError>> {
  const res = await deps.repository.execute({
    type: 'step.delete',
    stepId: input.stepId,
  });
  return res.ok ? ok(res.value.value) : err(res.error);
}

export async function restoreDeletedStep(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
  },
  input: { readonly step: Step },
): Promise<Result<Step, AppError>> {
  const res = await deps.repository.execute({
    type: 'step.restore',
    step: input.step,
    nowIso: deps.clock.now(),
  });
  return res.ok ? ok(res.value.value) : err(res.error);
}

