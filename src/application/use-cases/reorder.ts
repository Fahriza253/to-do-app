import {
  computeReorder,
  type Group,
  type List,
  type PositionedItem,
} from '../../domain/index.ts';

/**
 * Shared sibling-reordering logic across root Task Containers, Group child Lists,
 * List Tasks, and Task Steps (BR-11, FR-GRP-05, FR-LST-07, FR-TSK-09, FR-STP-05).
 */

export function sortByPositionAndId<T extends PositionedItem>(items: readonly T[]): T[] {
  return [...items].sort((a, b) =>
    a.position !== b.position ? a.position - b.position : a.id.localeCompare(b.id),
  );
}

export interface ScopeReorderOutcome<T> {
  readonly updatedSiblings: readonly T[];
  readonly movingPosition: number;
}

export function reorderInScope<T extends PositionedItem>(
  siblings: readonly T[],
  movingId: string,
  fallbackPosition: number,
  targetIndex: number | undefined,
  now: string,
  withPosition: (item: T, position: number, updatedAt: string) => T,
): ScopeReorderOutcome<T> {
  const sorted = sortByPositionAndId(siblings);
  const clampedTarget = targetIndex ?? sorted.length;
  const reorder = computeReorder(sorted, movingId, clampedTarget);
  const posById = new Map(reorder.updates.map((u) => [u.id, u.position]));

  const updatedSiblings: T[] = [];
  for (const sibling of sorted) {
    const newPos = posById.get(sibling.id);
    if (newPos !== undefined) {
      updatedSiblings.push(withPosition(sibling, newPos, now));
    }
  }

  return {
    updatedSiblings,
    movingPosition: posById.get(movingId) ?? fallbackPosition,
  };
}

type RootSiblingEntry =
  | { readonly kind: 'group'; readonly id: string; readonly position: number; readonly entity: Group }
  | { readonly kind: 'list'; readonly id: string; readonly position: number; readonly entity: List };

export interface RootScopeReorderOutcome {
  readonly updatedGroups: readonly Group[];
  readonly updatedLists: readonly List[];
  readonly movingPosition: number;
}

export function reorderInRootScope(
  groups: readonly Group[],
  lists: readonly List[],
  movingItem:
    | { readonly kind: 'group'; readonly entity: Group }
    | { readonly kind: 'list'; readonly entity: List },
  targetIndex: number | undefined,
  now: string,
): RootScopeReorderOutcome {
  const siblings: RootSiblingEntry[] = [
    ...groups
      .filter(
        (g) =>
          g.deletedAt === null &&
          !(movingItem.kind === 'group' && g.id === movingItem.entity.id),
      )
      .map((g) => ({ kind: 'group' as const, id: g.id, position: g.position, entity: g })),
    ...lists
      .filter(
        (l) =>
          l.deletedAt === null &&
          l.groupId === null &&
          !(movingItem.kind === 'list' && l.id === movingItem.entity.id),
      )
      .map((l) => ({ kind: 'list' as const, id: l.id, position: l.position, entity: l })),
  ];

  const { updatedSiblings, movingPosition } = reorderInScope(
    siblings,
    movingItem.entity.id,
    movingItem.entity.position,
    targetIndex,
    now,
    (entry, position, updatedAt) =>
      entry.kind === 'group'
        ? { ...entry, position, entity: { ...entry.entity, position, updatedAt } }
        : { ...entry, position, entity: { ...entry.entity, position, updatedAt } },
  );

  const updatedGroups: Group[] = [];
  const updatedLists: List[] = [];

  for (const entry of updatedSiblings) {
    if (entry.kind === 'group') {
      updatedGroups.push(entry.entity);
    } else {
      updatedLists.push(entry.entity);
    }
  }

  if (movingItem.kind === 'group') {
    updatedGroups.push({
      ...movingItem.entity,
      position: movingPosition,
      updatedAt: now,
    });
  } else {
    updatedLists.push({
      ...movingItem.entity,
      groupId: null,
      position: movingPosition,
      updatedAt: now,
    });
  }

  return { updatedGroups, updatedLists, movingPosition };
}
