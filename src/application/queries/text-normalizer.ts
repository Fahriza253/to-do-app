/**
 * Portable search text normalizer abstraction.
 * Maps to `unicode-normalization` + case folding in a future Rust/Tauri port.
 */
export interface TextNormalizer {
  normalize(value: string): string;
}

function isPureAscii(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    if (value.charCodeAt(i) > 127) return false;
  }
  return true;
}

export class UnicodeTextNormalizer implements TextNormalizer {
  normalize(value: string): string {
    if (isPureAscii(value)) {
      return value.toLowerCase();
    }
    return value
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }
}

export const defaultTextNormalizer: TextNormalizer = new UnicodeTextNormalizer();

export function normalizeText(
  value: string,
  normalizer: TextNormalizer = defaultTextNormalizer,
): string {
  return normalizer.normalize(value);
}
