import {
  appendPosition,
  applyStepCompletion,
  err,
  validateStepTitle,
  type Result,
  type Step,
} from '../../../domain/index.ts';
import type { AppError } from '../../errors.ts';
import type { Clock, IdGenerator, Repository } from '../../ports/index.ts';
import { runAtomicResult } from '../atomic-mutation.ts';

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

  return runAtomicResult(deps, ({ snapshot, now }) => {
    const parentTask = snapshot.tasks.find((t) => t.id === input.taskId);
    if (!parentTask || parentTask.deletedAt !== null) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    const siblingPositions = snapshot.steps
      .filter((s) => s.taskId === input.taskId)
      .map((s) => s.position);

    const step: Step = {
      id: deps.idGenerator.nextId(),
      taskId: input.taskId,
      title: validTitle.value,
      isCompleted: false,
      position: appendPosition(siblingPositions),
      createdAt: now,
      updatedAt: now,
    };

    return {
      ok: true,
      value: step,
      delta: { steps: [step] },
    };
  });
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

  return runAtomicResult(deps, ({ snapshot, now }) => {
    const existing = snapshot.steps.find((s) => s.id === input.stepId);
    if (!existing) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    const updated: Step = {
      ...existing,
      title: validTitle.value,
      updatedAt: now,
    };

    return {
      ok: true,
      value: updated,
      delta: { steps: [updated] },
    };
  });
}

export async function toggleStepCompletion(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
  },
  input: { readonly stepId: string; readonly isCompleted?: boolean },
): Promise<Result<Step, AppError>> {
  return runAtomicResult(deps, ({ snapshot, now }) => {
    const existing = snapshot.steps.find((s) => s.id === input.stepId);
    if (!existing) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    const target = input.isCompleted ?? !existing.isCompleted;
    const updated = applyStepCompletion(existing, target, now);

    // FR-STP-07: completing all steps does NOT auto-complete the parent task.
    return {
      ok: true,
      value: updated,
      delta: { steps: [updated] },
    };
  });
}

/**
 * FR-STP-04: Steps are deleted immediately (no Trash) and return the snapshot
 * of the deleted step for in-session Undo via restoreDeletedStep.
 */
export async function deleteStep(
  deps: { readonly repository: Repository },
  input: { readonly stepId: string },
): Promise<Result<Step, AppError>> {
  return runAtomicResult(deps, ({ snapshot }) => {
    const existing = snapshot.steps.find((s) => s.id === input.stepId);
    if (!existing) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    return {
      ok: true,
      value: existing,
      delta: { purge: { stepIds: [existing.id] } },
    };
  });
}

export async function restoreDeletedStep(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
  },
  input: { readonly step: Step },
): Promise<Result<Step, AppError>> {
  return runAtomicResult(deps, ({ snapshot, now }) => {
    const parentTask = snapshot.tasks.find((t) => t.id === input.step.taskId);
    if (!parentTask || parentTask.deletedAt !== null) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    const restored: Step = {
      ...input.step,
      updatedAt: now,
    };

    return {
      ok: true,
      value: restored,
      delta: { steps: [restored] },
    };
  });
}
