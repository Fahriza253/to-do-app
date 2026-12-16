import { isValidLocalDate, isValidLocalTime } from '../datetime/index.ts';
import { err, ok, type Result } from '../result.ts';

/**
 * Task entity: main to-do item. May be standalone (listId = null) or inside a list.
 * Ref: PRODUCT.md Section 5.2, INV-3, BR-01, BR-02.
 */
export interface Task {
  readonly id: string;
  readonly listId: string | null;
  readonly title: string;
  readonly isCompleted: boolean;
  readonly completedAt: string | null;
  readonly note: string;
  readonly dueDate: string | null;
  readonly dueTime: string | null;
  readonly reminderAt: string | null;
  readonly reminderFiredAt: string | null;
  readonly position: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
  readonly deletionBatchId: string | null;
}

export type TitleValidationError = 'TITLE_EMPTY' | 'TITLE_TOO_LONG';
export type NoteValidationError = 'NOTE_TOO_LONG';
export type DueDateTimeValidationError =
  | 'INVALID_DUE_DATE'
  | 'INVALID_DUE_TIME'
  | 'DUE_TIME_WITHOUT_DATE';

export const MAX_TITLE_LENGTH = 500;
export const MAX_NOTE_LENGTH = 10_000;

export function validateTaskTitle(rawTitle: string): Result<string, TitleValidationError> {
  const trimmed = rawTitle.trim();
  if (trimmed.length === 0) {
    return err('TITLE_EMPTY');
  }
  if (trimmed.length > MAX_TITLE_LENGTH) {
    return err('TITLE_TOO_LONG');
  }
  return ok(trimmed);
}

export function validateTaskNote(note: string): Result<string, NoteValidationError> {
  if (note.length > MAX_NOTE_LENGTH) {
    return err('NOTE_TOO_LONG');
  }
  return ok(note);
}

export function validateDueDateTime(
  dueDate: string | null,
  dueTime: string | null,
): Result<{ readonly dueDate: string | null; readonly dueTime: string | null }, DueDateTimeValidationError> {
  if (dueDate === null) {
    if (dueTime !== null) {
      return err('DUE_TIME_WITHOUT_DATE');
    }
    return ok({ dueDate: null, dueTime: null });
  }
  if (!isValidLocalDate(dueDate)) {
    return err('INVALID_DUE_DATE');
  }
  if (dueTime !== null && !isValidLocalTime(dueTime)) {
    return err('INVALID_DUE_TIME');
  }
  return ok({ dueDate, dueTime });
}
