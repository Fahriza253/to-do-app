import { err, ok, type Result } from '../result.ts';
import { MAX_CONTAINER_NAME_LENGTH, type NameValidationError } from './group.ts';

/**
 * List entity: optional container of tasks. May belong to a group or root.
 * Ref: PRODUCT.md Section 5.2, BR-01, BR-02.
 */
export interface List {
  readonly id: string;
  readonly groupId: string | null;
  readonly name: string;
  readonly position: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
  readonly deletionBatchId: string | null;
}

export function validateListName(rawName: string): Result<string, NameValidationError> {
  const trimmed = rawName.trim();
  if (trimmed.length === 0) {
    return err('NAME_EMPTY');
  }
  if (trimmed.length > MAX_CONTAINER_NAME_LENGTH) {
    return err('NAME_TOO_LONG');
  }
  return ok(trimmed);
}
