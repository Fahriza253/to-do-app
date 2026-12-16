import {
  appendPosition,
  type Result,
  type Step,
  type Task,
} from '../../../domain/index.ts';
import type { AppError } from '../../errors.ts';
import type { Clock, IdGenerator, Repository } from '../../ports/index.ts';
import { runAtomicResult } from '../atomic-mutation.ts';
import { reorderInScope } from '../reorder.ts';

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
  return runAtomicResult(deps, ({ snapshot, now }) => {
    const step = snapshot.steps.find((s) => s.id === input.stepId);
    if (!step) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    const siblings = snapshot.steps.filter(
      (s) => s.taskId === step.taskId && s.id !== step.id,
    );

    const { updatedSiblings, movingPosition } = reorderInScope(
      siblings,
      step.id,
      step.position,
      input.targetIndex,
      now,
      (sibling, position, updatedAt) => ({ ...sibling, position, updatedAt }),
    );

    const movedStep: Step = {
      ...step,
      position: movingPosition,
      updatedAt: now,
    };

    return {
      ok: true,
      value: movedStep,
      delta: {
        steps: [...updatedSiblings, movedStep],
      },
    };
  });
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
  return runAtomicResult(deps, ({ snapshot, now }) => {
    const step = snapshot.steps.find((s) => s.id === input.stepId);
    if (!step) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    const parentTask = snapshot.tasks.find((t) => t.id === step.taskId);
    if (!parentTask || parentTask.deletedAt !== null) {
      return { ok: false, error: { code: 'NOT_FOUND' } };
    }

    const siblingPositions = snapshot.tasks
      .filter((t) => t.deletedAt === null && t.listId === parentTask.listId)
      .map((t) => t.position);

    const promotedTask: Task = {
      id: deps.idGenerator.nextId(),
      listId: parentTask.listId,
      title: step.title,
      isCompleted: step.isCompleted,
      completedAt: step.isCompleted ? now : null,
      note: '',
      dueDate: null,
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
      value: promotedTask,
      delta: {
        tasks: [promotedTask],
        purge: { stepIds: [step.id] },
      },
    };
  });
}
