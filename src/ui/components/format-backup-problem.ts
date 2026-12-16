import type { BackupProblem } from '../../domain/index.ts';

type TranslateFn = (
  key: string,
  params?: Readonly<Record<string, string | number>>,
) => string;

function capitalizeFirst(text: string): string {
  if (text.length === 0) return text;
  return text[0]!.toUpperCase() + text.slice(1);
}

/**
 * Formats a structured domain BackupProblem into the active UI locale.
 * Ref: PRODUCT.md FR-LOC-02, FR-DAT-05, ADR-025.
 */
export function formatBackupProblem(problem: BackupProblem, t: TranslateFn): string {
  const params: Record<string, string | number> = problem.params
    ? { ...problem.params }
    : {};

  if (typeof params['entity'] === 'string') {
    params['entity'] = t(`backupErrors.entities.${params['entity']}`);
  }
  if (typeof params['parentEntity'] === 'string') {
    params['parentEntity'] = t(`backupErrors.entities.${params['parentEntity']}`);
  }
  if (problem.reason === 'INVALID_DUE_DATE_TIME' && typeof params['reason'] === 'string') {
    params['reason'] = t(`backupErrors.dueReasons.${params['reason']}`);
  }

  const key = `backupErrors.reasons.${problem.reason}`;
  const translated = t(key, params);
  if (translated === key) {
    return problem.detail;
  }
  return capitalizeFirst(translated);
}
