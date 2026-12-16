import { err, ok, type Result } from '../result.ts';

/**
 * Group entity: optional container of lists.
 * Ref: PRODUCT.md Section 5.2, BR-02.
 */
export interface Group {
  readonly id: string;
  readonly name: string;
  readonly position: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
  readonly deletionBatchId: string | null;
}

export type NameValidationError = 'NAME_EMPTY' | 'NAME_TOO_LONG';

export const MAX_CONTAINER_NAME_LENGTH = 100;

export function validateGroupName(rawName: string): Result<string, NameValidationError> {
  const trimmed = rawName.trim();
  if (trimmed.length === 0) {
    return err('NAME_EMPTY');
  }
  if (trimmed.length > MAX_CONTAINER_NAME_LENGTH) {
    return err('NAME_TOO_LONG');
  }
  return ok(trimmed);
}
