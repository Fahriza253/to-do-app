import { err, ok, type Locale, type Result, type Settings, type ThemeMode } from '../../domain/index.ts';
import type { AppError } from '../errors.ts';
import type { Repository } from '../ports/index.ts';

/**
 * Settings use cases (locale and appearance theme).
 * Ref: PRODUCT.md FR-LOC-01 to FR-LOC-05.
 */

export async function updateSettings(
  deps: { readonly repository: Repository },
  input: { readonly locale?: Locale; readonly theme?: ThemeMode },
): Promise<Result<Settings, AppError>> {
  const res = await deps.repository.execute({
    type: 'settings.update',
    locale: input.locale,
    theme: input.theme,
  });
  return res.ok ? ok(res.value.value) : err(res.error);
}

