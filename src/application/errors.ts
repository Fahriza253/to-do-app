import type { BackupProblem } from '../domain/index.ts';

/**
 * Typed application error values (Rule 4: Errors are values).
 * Ref: PRODUCT.md Section 10.4.
 */
export type AppError =
  | { readonly code: 'NAME_EMPTY' }
  | { readonly code: 'NAME_TOO_LONG' }
  | { readonly code: 'TITLE_EMPTY' }
  | { readonly code: 'TITLE_TOO_LONG' }
  | { readonly code: 'NOTE_TOO_LONG' }
  | { readonly code: 'NOT_FOUND' }
  | { readonly code: 'CONTAINER_DELETED' }
  | { readonly code: 'INVALID_DUE_DATE' }
  | { readonly code: 'INVALID_DUE_TIME' }
  | { readonly code: 'DUE_TIME_WITHOUT_DATE' }
  | { readonly code: 'INVALID_REMINDER_AT' }
  | { readonly code: 'REMINDER_IN_PAST' }
  | { readonly code: 'INVALID_MOVE_TARGET' }
  | { readonly code: 'INVALID_JSON' }
  | { readonly code: 'NEWER_SCHEMA_VERSION' }
  | { readonly code: 'EXPORT_FAILED' }
  | { readonly code: 'IMPORT_FAILED' }
  | { readonly code: 'BACKUP_VALIDATION_FAILED'; readonly problems: readonly BackupProblem[] };
