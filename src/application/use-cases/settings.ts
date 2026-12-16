import type { Locale, Result, Settings, ThemeMode } from '../../domain/index.ts';
import type { AppError } from '../errors.ts';
import type { Repository } from '../ports/index.ts';
import { runAtomicResult } from './atomic-mutation.ts';

/**
 * Settings use cases (locale and appearance theme).
 * Ref: PRODUCT.md FR-LOC-01 to FR-LOC-05.
 */

export async function updateSettings(
  deps: { readonly repository: Repository },
  input: { readonly locale?: Locale; readonly theme?: ThemeMode },
): Promise<Result<Settings, AppError>> {
  return runAtomicResult(deps, ({ snapshot }) => {
    const next: Settings = {
      ...snapshot.settings,
      locale: input.locale ?? snapshot.settings.locale,
      theme: input.theme ?? snapshot.settings.theme,
    };

    return {
      ok: true,
      value: next,
      delta: { settings: next },
    };
  });
}
