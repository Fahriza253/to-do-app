/**
 * Manual ordering rules using floating midpoint positions and renormalization.
 * Ref: PRODUCT.md BR-11.
 */

export const POSITION_STEP = 1024;
export const MIN_POSITION_GAP = 1e-6;

export interface PositionedItem {
  readonly id: string;
  readonly position: number;
}

export interface ReorderResult {
  readonly updates: readonly PositionedItem[];
  readonly renormalized: boolean;
}

export function appendPosition(existingPositions: readonly number[]): number {
  if (existingPositions.length === 0) {
    return POSITION_STEP;
  }
  let max = existingPositions[0]!;
  for (let i = 1; i < existingPositions.length; i++) {
    const pos = existingPositions[i]!;
    if (pos > max) max = pos;
  }
  return max + POSITION_STEP;
}

export function renormalizePositions<T extends PositionedItem>(
  orderedItems: readonly T[],
): readonly PositionedItem[] {
  return orderedItems.map((item, index) => ({
    id: item.id,
    position: (index + 1) * POSITION_STEP,
  }));
}

/**
 * Computes new position(s) when placing `movingId` at `targetIndex` within `siblings`
 * (where `siblings` excludes `movingId` and is already sorted ascending by `position`).
 */
export function computeReorder<T extends PositionedItem>(
  siblings: readonly T[],
  movingId: string,
  targetIndex: number,
): ReorderResult {
  const clampedIndex = Math.max(0, Math.min(targetIndex, siblings.length));

  if (siblings.length === 0) {
    return {
      updates: [{ id: movingId, position: POSITION_STEP }],
      renormalized: false,
    };
  }

  if (clampedIndex === 0) {
    const first = siblings[0]!;
    const candidate = first.position / 2;
    if (first.position - candidate < MIN_POSITION_GAP || candidate < MIN_POSITION_GAP) {
      const merged: readonly PositionedItem[] = [
        { id: movingId, position: 0 },
        ...siblings,
      ];
      return {
        updates: renormalizePositions(merged),
        renormalized: true,
      };
    }
    return {
      updates: [{ id: movingId, position: candidate }],
      renormalized: false,
    };
  }

  if (clampedIndex === siblings.length) {
    const last = siblings[siblings.length - 1]!;
    return {
      updates: [{ id: movingId, position: last.position + POSITION_STEP }],
      renormalized: false,
    };
  }

  const prev = siblings[clampedIndex - 1]!;
  const next = siblings[clampedIndex]!;
  const midpoint = (prev.position + next.position) / 2;
  const gapLeft = midpoint - prev.position;
  const gapRight = next.position - midpoint;

  if (gapLeft < MIN_POSITION_GAP || gapRight < MIN_POSITION_GAP) {
    const merged: PositionedItem[] = [];
    for (let i = 0; i < siblings.length; i++) {
      if (i === clampedIndex) {
        merged.push({ id: movingId, position: 0 });
      }
      merged.push(siblings[i]!);
    }
    return {
      updates: renormalizePositions(merged),
      renormalized: true,
    };
  }

  return {
    updates: [{ id: movingId, position: midpoint }],
    renormalized: false,
  };
}
