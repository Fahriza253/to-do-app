import { err, ok, type Result } from '../result.ts';
import { MAX_TITLE_LENGTH, type TitleValidationError } from './task.ts';

/**
 * Step entity: sub-item inside a Task. Follows parent task lifecycle.
 * Ref: PRODUCT.md Section 5.2, BR-02, BR-14.
 */
export interface Step {
  readonly id: string;
  readonly taskId: string;
  readonly title: string;
  readonly isCompleted: boolean;
  readonly position: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export function validateStepTitle(rawTitle: string): Result<string, TitleValidationError> {
  const trimmed = rawTitle.trim();
  if (trimmed.length === 0) {
    return err('TITLE_EMPTY');
  }
  if (trimmed.length > MAX_TITLE_LENGTH) {
    return err('TITLE_TOO_LONG');
  }
  return ok(trimmed);
}
