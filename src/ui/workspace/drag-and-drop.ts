import type { WorkspaceSession } from './workspace-session.ts';

export type DragPayload =
  | { readonly kind: 'task'; readonly id: string }
  | { readonly kind: 'group'; readonly id: string; readonly rootIndex?: number }
  | {
      readonly kind: 'list';
      readonly id: string;
      readonly groupId: string | null;
      readonly rootIndex?: number;
      readonly childIndex?: number;
    };

export type DropPlacement = 'before' | 'inside' | 'after';

export type SidebarDropTarget =
  | { readonly kind: 'smart-tasks' }
  | {
      readonly kind: 'root-list';
      readonly listId: string;
      readonly rootIndex: number;
      readonly placement?: DropPlacement;
    }
  | {
      readonly kind: 'group';
      readonly groupId: string;
      readonly rootIndex: number;
      readonly placement?: DropPlacement;
    }
  | {
      readonly kind: 'child-list';
      readonly listId: string;
      readonly groupId: string;
      readonly childIndex: number;
      readonly placement?: DropPlacement;
    }
  | {
      readonly kind: 'root-end';
      readonly rootLength: number;
    };

export type SidebarDropAction =
  | { readonly kind: 'move-task'; readonly taskId: string; readonly targetListId: string | null }
  | {
      readonly kind: 'group-ungrouped-lists';
      readonly sourceListId: string;
      readonly targetListId: string;
      readonly groupName: string;
    }
  | {
      readonly kind: 'move-list';
      readonly listId: string;
      readonly targetGroupId: string | null;
      readonly targetIndex?: number;
      readonly expandGroupId?: string;
    }
  | {
      readonly kind: 'reorder-root-group';
      readonly groupId: string;
      readonly targetIndex: number;
    };

function computeAdjustedSiblingIndex(
  sourceIndex: number | undefined,
  targetIndex: number,
  placement: 'before' | 'after',
): number {
  let nextIndex = placement === 'before' ? targetIndex : targetIndex + 1;
  if (sourceIndex !== undefined && sourceIndex < nextIndex) {
    nextIndex -= 1;
  }
  return nextIndex;
}

export function canAcceptSidebarDrop(
  dragging: DragPayload | null,
  target: SidebarDropTarget,
): boolean {
  if (!dragging) return false;
  switch (target.kind) {
    case 'smart-tasks':
      return dragging.kind === 'task';
    case 'root-list': {
      const placement = target.placement ?? 'inside';
      if (dragging.kind === 'task') return placement === 'inside';
      if (dragging.kind === 'group') {
        if (placement === 'inside') return true;
        if (dragging.rootIndex === undefined) return true;
        return (
          computeAdjustedSiblingIndex(dragging.rootIndex, target.rootIndex, placement) !==
          dragging.rootIndex
        );
      }
      if (dragging.id === target.listId) return false;
      if (placement === 'inside') {
        return dragging.groupId === null;
      }
      if (dragging.groupId === null && dragging.rootIndex !== undefined) {
        return (
          computeAdjustedSiblingIndex(dragging.rootIndex, target.rootIndex, placement) !==
          dragging.rootIndex
        );
      }
      return true;
    }
    case 'group': {
      const placement = target.placement ?? 'inside';
      if (dragging.kind === 'task') return false;
      if (dragging.kind === 'group') {
        if (dragging.id === target.groupId) return false;
        if (placement === 'inside' || dragging.rootIndex === undefined) return true;
        return (
          computeAdjustedSiblingIndex(dragging.rootIndex, target.rootIndex, placement) !==
          dragging.rootIndex
        );
      }
      if (placement === 'inside') {
        return dragging.groupId !== target.groupId;
      }
      if (dragging.groupId === null && dragging.rootIndex !== undefined) {
        return (
          computeAdjustedSiblingIndex(dragging.rootIndex, target.rootIndex, placement) !==
          dragging.rootIndex
        );
      }
      return true;
    }
    case 'child-list': {
      const placement = target.placement ?? 'inside';
      if (dragging.kind === 'task') return placement === 'inside';
      if (dragging.kind !== 'list' || dragging.id === target.listId) return false;
      if (
        placement !== 'inside' &&
        dragging.groupId === target.groupId &&
        dragging.childIndex !== undefined
      ) {
        return (
          computeAdjustedSiblingIndex(dragging.childIndex, target.childIndex, placement) !==
          dragging.childIndex
        );
      }
      return true;
    }
    case 'root-end': {
      if (dragging.kind === 'task') return false;
      if (dragging.kind === 'group') {
        return (
          dragging.rootIndex === undefined || dragging.rootIndex < target.rootLength - 1
        );
      }
      if (dragging.groupId === null && dragging.rootIndex !== undefined) {
        return dragging.rootIndex < target.rootLength - 1;
      }
      return true;
    }
  }
}

/**
 * Resolves a sidebar drop gesture into an explicit application intent (ADR-012, FR-LST-08).
 */
export function resolveSidebarDropAction(
  dragging: DragPayload | null,
  target: SidebarDropTarget,
  defaultNewGroupName: string,
): SidebarDropAction | null {
  if (!dragging) return null;

  switch (target.kind) {
    case 'smart-tasks':
      return dragging.kind === 'task'
        ? { kind: 'move-task', taskId: dragging.id, targetListId: null }
        : null;

    case 'root-list': {
      const placement = target.placement ?? 'inside';
      if (dragging.kind === 'task') {
        return placement === 'inside'
          ? { kind: 'move-task', taskId: dragging.id, targetListId: target.listId }
          : null;
      }
      if (dragging.kind === 'list' && dragging.id !== target.listId) {
        if (placement === 'inside') {
          if (dragging.groupId === null) {
            return {
              kind: 'group-ungrouped-lists',
              sourceListId: dragging.id,
              targetListId: target.listId,
              groupName: defaultNewGroupName,
            };
          }
          return {
            kind: 'move-list',
            listId: dragging.id,
            targetGroupId: null,
            targetIndex: target.rootIndex,
          };
        }
        const targetIndex = computeAdjustedSiblingIndex(
          dragging.groupId === null ? dragging.rootIndex : undefined,
          target.rootIndex,
          placement,
        );
        if (dragging.groupId === null && targetIndex === dragging.rootIndex) {
          return null;
        }
        return {
          kind: 'move-list',
          listId: dragging.id,
          targetGroupId: null,
          targetIndex,
        };
      }
      if (dragging.kind === 'group') {
        const targetIndex =
          placement === 'inside'
            ? target.rootIndex
            : computeAdjustedSiblingIndex(dragging.rootIndex, target.rootIndex, placement);
        if (dragging.rootIndex !== undefined && targetIndex === dragging.rootIndex) {
          return null;
        }
        return {
          kind: 'reorder-root-group',
          groupId: dragging.id,
          targetIndex,
        };
      }
      return null;
    }

    case 'group': {
      const placement = target.placement ?? 'inside';
      if (dragging.kind === 'list') {
        if (placement === 'inside') {
          if (dragging.groupId === target.groupId) return null;
          return {
            kind: 'move-list',
            listId: dragging.id,
            targetGroupId: target.groupId,
            expandGroupId: target.groupId,
          };
        }
        const targetIndex = computeAdjustedSiblingIndex(
          dragging.groupId === null ? dragging.rootIndex : undefined,
          target.rootIndex,
          placement,
        );
        if (dragging.groupId === null && targetIndex === dragging.rootIndex) {
          return null;
        }
        return {
          kind: 'move-list',
          listId: dragging.id,
          targetGroupId: null,
          targetIndex,
        };
      }
      if (dragging.kind === 'group' && dragging.id !== target.groupId) {
        const targetIndex =
          placement === 'inside'
            ? target.rootIndex
            : computeAdjustedSiblingIndex(dragging.rootIndex, target.rootIndex, placement);
        if (dragging.rootIndex !== undefined && targetIndex === dragging.rootIndex) {
          return null;
        }
        return {
          kind: 'reorder-root-group',
          groupId: dragging.id,
          targetIndex,
        };
      }
      return null;
    }

    case 'child-list': {
      const placement = target.placement ?? 'inside';
      if (dragging.kind === 'task') {
        return placement === 'inside'
          ? { kind: 'move-task', taskId: dragging.id, targetListId: target.listId }
          : null;
      }
      if (dragging.kind === 'list' && dragging.id !== target.listId) {
        const targetIndex =
          placement === 'inside'
            ? target.childIndex
            : computeAdjustedSiblingIndex(
                dragging.groupId === target.groupId ? dragging.childIndex : undefined,
                target.childIndex,
                placement,
              );
        if (
          placement !== 'inside' &&
          dragging.groupId === target.groupId &&
          targetIndex === dragging.childIndex
        ) {
          return null;
        }
        return {
          kind: 'move-list',
          listId: dragging.id,
          targetGroupId: target.groupId,
          targetIndex,
          expandGroupId: target.groupId,
        };
      }
      return null;
    }

    case 'root-end': {
      if (dragging.kind === 'group') {
        const targetIndex = Math.max(0, target.rootLength - 1);
        if (dragging.rootIndex !== undefined && dragging.rootIndex >= targetIndex) {
          return null;
        }
        return {
          kind: 'reorder-root-group',
          groupId: dragging.id,
          targetIndex,
        };
      }
      if (dragging.kind === 'list') {
        const isAlreadyRoot = dragging.groupId === null;
        const targetIndex = isAlreadyRoot
          ? Math.max(0, target.rootLength - 1)
          : target.rootLength;
        if (isAlreadyRoot && dragging.rootIndex !== undefined && dragging.rootIndex >= targetIndex) {
          return null;
        }
        return {
          kind: 'move-list',
          listId: dragging.id,
          targetGroupId: null,
          targetIndex,
        };
      }
      return null;
    }
  }
}

export interface SidebarDropRowRect {
  readonly kind: 'root-list' | 'group' | 'child-list';
  readonly id: string;
  readonly groupId: string | null;
  readonly rootIndex: number;
  readonly childIndex?: number;
  readonly expanded?: boolean;
  readonly top: number;
  readonly bottom: number;
}

export interface ResolvedPointerDrop {
  readonly target: SidebarDropTarget;
  readonly highlightKey: string;
  readonly placement: DropPlacement;
  readonly isInvalid: boolean;
}

/**
 * Pure geometry resolver mapping pointer Y coordinate to an unambiguous sidebar drop target
 * (before/inside/after/root-end) with zero dragleave flicker.
 */
export function resolveSidebarPointerDropTarget(input: {
  readonly clientY: number;
  readonly rows: readonly SidebarDropRowRect[];
  readonly rootLength: number;
  readonly dragging: DragPayload;
}): ResolvedPointerDrop | null {
  const { clientY, rows, rootLength, dragging } = input;
  if (rows.length === 0) return null;

  const firstRow = rows[0]!;
  const lastRow = rows[rows.length - 1]!;

  // Above the first row -> before first row
  if (clientY < firstRow.top) {
    const candidate: SidebarDropTarget =
      firstRow.kind === 'group'
        ? { kind: 'group', groupId: firstRow.id, rootIndex: firstRow.rootIndex, placement: 'before' }
        : {
            kind: 'root-list',
            listId: firstRow.id,
            rootIndex: firstRow.rootIndex,
            placement: 'before',
          };
    if (!canAcceptSidebarDrop(dragging, candidate)) return null;
    return {
      target: candidate,
      highlightKey: `${firstRow.kind === 'group' ? 'group' : 'list'}:${firstRow.id}`,
      placement: 'before',
      isInvalid: false,
    };
  }

  // Below the last row -> root-end (or invalid if dragging group into expanded last group? No, root-end is always valid!)
  if (clientY > lastRow.bottom) {
    const candidate: SidebarDropTarget = { kind: 'root-end', rootLength };
    if (!canAcceptSidebarDrop(dragging, candidate)) return null;
    return {
      target: candidate,
      highlightKey: `root-end`,
      placement: 'after',
      isInvalid: false,
    };
  }

  // Find row containing clientY, or nearest row if in hairline gap
  let matchedRow = rows.find((r) => clientY >= r.top && clientY <= r.bottom);
  if (!matchedRow) {
    let bestDist = Number.POSITIVE_INFINITY;
    for (const r of rows) {
      const dist = clientY < r.top ? r.top - clientY : clientY - r.bottom;
      if (dist < bestDist) {
        bestDist = dist;
        matchedRow = r;
      }
    }
  }
  if (!matchedRow) return null;

  const height = Math.max(1, matchedRow.bottom - matchedRow.top);
  const ratio = Math.max(0, Math.min(1, (clientY - matchedRow.top) / height));

  if (matchedRow.kind === 'root-list') {
    let placement: DropPlacement;
    if (dragging.kind === 'list' && dragging.groupId === null) {
      placement = ratio < 0.28 ? 'before' : ratio > 0.72 ? 'after' : 'inside';
    } else {
      placement = ratio < 0.5 ? 'before' : 'after';
    }
    const candidate: SidebarDropTarget = {
      kind: 'root-list',
      listId: matchedRow.id,
      rootIndex: matchedRow.rootIndex,
      placement,
    };
    if (!canAcceptSidebarDrop(dragging, candidate)) return null;
    return {
      target: candidate,
      highlightKey: `list:${matchedRow.id}`,
      placement,
      isInvalid: false,
    };
  }

  if (matchedRow.kind === 'group') {
    let placement: DropPlacement;
    if (dragging.kind === 'group') {
      placement = ratio < 0.5 ? 'before' : 'after';
    } else {
      const isExpanded = Boolean(matchedRow.expanded);
      if (ratio < 0.28) {
        placement = 'before';
      } else if (!isExpanded && ratio > 0.72) {
        placement = 'after';
      } else {
        placement = 'inside';
      }
    }
    const candidate: SidebarDropTarget = {
      kind: 'group',
      groupId: matchedRow.id,
      rootIndex: matchedRow.rootIndex,
      placement,
    };
    if (!canAcceptSidebarDrop(dragging, candidate)) return null;
    return {
      target: candidate,
      highlightKey: `group:${matchedRow.id}`,
      placement,
      isInvalid: false,
    };
  }

  // child-list
  if (dragging.kind === 'group') {
    return {
      target: {
        kind: 'child-list',
        listId: matchedRow.id,
        groupId: matchedRow.groupId ?? '',
        childIndex: matchedRow.childIndex ?? 0,
        placement: 'inside',
      },
      highlightKey: `list:${matchedRow.id}`,
      placement: 'inside',
      isInvalid: true,
    };
  }

  const placement: DropPlacement = ratio < 0.5 ? 'before' : 'after';
  const candidate: SidebarDropTarget = {
    kind: 'child-list',
    listId: matchedRow.id,
    groupId: matchedRow.groupId ?? '',
    childIndex: matchedRow.childIndex ?? 0,
    placement,
  };
  if (!canAcceptSidebarDrop(dragging, candidate)) return null;
  return {
    target: candidate,
    highlightKey: `list:${matchedRow.id}`,
    placement,
    isInvalid: false,
  };
}

export async function executeSidebarDropAction(
  action: SidebarDropAction,
  session: {
    readonly tasks: Pick<WorkspaceSession['tasks'], 'move'>;
    readonly containers: Pick<
      WorkspaceSession['containers'],
      'groupUngroupedLists' | 'moveList' | 'reorderRootItem'
    >;
  },
  onExpandGroup: (groupId: string) => void,
): Promise<void> {
  switch (action.kind) {
    case 'move-task':
      await session.tasks.move(action.taskId, action.targetListId);
      return;
    case 'group-ungrouped-lists':
      await session.containers.groupUngroupedLists(
        action.sourceListId,
        action.targetListId,
        action.groupName,
      );
      return;
    case 'move-list':
      if (action.expandGroupId !== undefined) {
        onExpandGroup(action.expandGroupId);
      }
      await session.containers.moveList(
        action.listId,
        action.targetGroupId,
        action.targetIndex,
      );
      return;
    case 'reorder-root-group':
      await session.containers.reorderRootItem(
        'group',
        action.groupId,
        action.targetIndex,
      );
      return;
  }
}

export function computeTaskReorderTargetIndex(input: {
  readonly orderedTaskIds: readonly string[];
  readonly draggedTaskId: string;
  readonly targetIndexInList: number;
  readonly position: 'above' | 'below';
}): number {
  const { orderedTaskIds, draggedTaskId, targetIndexInList, position } = input;
  const fromIndex = orderedTaskIds.indexOf(draggedTaskId);
  let targetIndex = position === 'above' ? targetIndexInList : targetIndexInList + 1;
  if (fromIndex !== -1 && fromIndex < targetIndex) {
    targetIndex -= 1;
  }
  return targetIndex;
}
