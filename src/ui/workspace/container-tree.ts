import type { SidebarRootNode } from '../../application/index.ts';
import { MAX_CONTAINER_NAME_LENGTH } from '../../domain/index.ts';
import type { WorkspaceSession } from './workspace-session.ts';

const COLLAPSED_GROUPS_STORAGE_KEY = 'todo-app-collapsed-groups';

export interface CollapsedGroupsStorage {
  load(): readonly string[];
  save(groupIds: readonly string[]): void;
}

export function createInMemoryCollapsedGroupsStorage(
  initialIds: readonly string[] = [],
): CollapsedGroupsStorage {
  let stored = [...initialIds];
  return {
    load: () => [...stored],
    save: (groupIds) => {
      stored = [...groupIds];
    },
  };
}

export function createBrowserCollapsedGroupsStorage(
  storageKey: string = COLLAPSED_GROUPS_STORAGE_KEY,
): CollapsedGroupsStorage {
  return {
    load: () => {
      try {
        const raw = localStorage.getItem(storageKey);
        if (!raw) return [];
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.filter((item): item is string => typeof item === 'string');
        }
      } catch {
        // Ignore storage parse failures
      }
      return [];
    },
    save: (groupIds) => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(groupIds));
      } catch {
        // Ignore storage write failures
      }
    },
  };
}

/**
 * Pure persistence helper for Group expand/collapse state outside the Group entity (ADR-003).
 */
export function loadCollapsedGroupSet(storage: CollapsedGroupsStorage): ReadonlySet<string> {
  return new Set(storage.load());
}

export function toggleGroupCollapsedSet(
  prev: ReadonlySet<string>,
  groupId: string,
  storage: CollapsedGroupsStorage,
): ReadonlySet<string> {
  const next = new Set(prev);
  if (next.has(groupId)) next.delete(groupId);
  else next.add(groupId);
  storage.save(Array.from(next));
  return next;
}

export function expandGroupInSet(
  prev: ReadonlySet<string>,
  groupId: string,
  storage: CollapsedGroupsStorage,
): ReadonlySet<string> {
  if (!prev.has(groupId)) return prev;
  const next = new Set(prev);
  next.delete(groupId);
  storage.save(Array.from(next));
  return next;
}

export function collapseGroupInSet(
  prev: ReadonlySet<string>,
  groupId: string,
  storage: CollapsedGroupsStorage,
): ReadonlySet<string> {
  if (prev.has(groupId)) return prev;
  const next = new Set(prev);
  next.add(groupId);
  storage.save(Array.from(next));
  return next;
}

export type SidebarTargetKey = `list:${string}` | `group:${string}`;

export function formatSidebarTargetKey(kind: 'list' | 'group', id: string): SidebarTargetKey {
  return `${kind}:${id}`;
}

export function parseSidebarTargetKey(
  key: SidebarTargetKey,
): { readonly kind: 'list' | 'group'; readonly id: string } {
  if (key.startsWith('group:')) {
    return { kind: 'group', id: key.slice('group:'.length) };
  }
  return { kind: 'list', id: key.slice('list:'.length) };
}

export interface InlineRenameState {
  readonly kind: 'group' | 'list' | 'header-list';
  readonly id: string;
  readonly originalName: string;
  readonly draft: string;
  readonly errorKey: string | null;
}

export function createInlineRenameState(
  kind: InlineRenameState['kind'],
  id: string,
  originalName: string,
): InlineRenameState {
  return {
    kind,
    id,
    originalName,
    draft: originalName,
    errorKey: null,
  };
}

export function findSidebarRenameTarget(
  sidebarTree: readonly SidebarRootNode[],
  targetKey: SidebarTargetKey,
): InlineRenameState | null {
  const parsed = parseSidebarTargetKey(targetKey);
  if (parsed.kind === 'group') {
    const groupNode = sidebarTree.find(
      (node): node is Extract<SidebarRootNode, { readonly kind: 'group' }> =>
        node.kind === 'group' && node.group.id === parsed.id,
    );
    return groupNode
      ? createInlineRenameState('group', groupNode.group.id, groupNode.group.name)
      : null;
  }

  const matchedList = sidebarTree
    .flatMap((node) => (node.kind === 'list' ? [node.list] : node.lists))
    .find((item) => item.id === parsed.id);
  return matchedList
    ? createInlineRenameState('list', matchedList.id, matchedList.name)
    : null;
}

export function validateContainerNameDraft(draft: string): string | null {
  const trimmed = draft.trim();
  if (trimmed.length === 0) return 'errors.NAME_EMPTY';
  if (trimmed.length > MAX_CONTAINER_NAME_LENGTH) return 'errors.NAME_TOO_LONG';
  return null;
}

export async function commitContainerRename(
  renaming: InlineRenameState,
  containers: Pick<WorkspaceSession['containers'], 'renameGroup' | 'renameList'>,
): Promise<{
  readonly nextState: InlineRenameState | null;
  readonly committed: boolean;
}> {
  const trimmed = renaming.draft.trim();
  const validationError = validateContainerNameDraft(trimmed);
  if (validationError !== null) {
    return {
      nextState: { ...renaming, errorKey: validationError },
      committed: false,
    };
  }

  if (trimmed === renaming.originalName) {
    return { nextState: null, committed: true };
  }

  const errKey =
    renaming.kind === 'group'
      ? await containers.renameGroup(renaming.id, trimmed)
      : await containers.renameList(renaming.id, trimmed);

  if (errKey !== null) {
    return {
      nextState: { ...renaming, errorKey: errKey },
      committed: false,
    };
  }

  return { nextState: null, committed: true };
}

export type TreeKeyboardCommand =
  | { readonly kind: 'focus-index'; readonly index: number }
  | { readonly kind: 'expand-group'; readonly groupId: string }
  | { readonly kind: 'collapse-group'; readonly groupId: string }
  | { readonly kind: 'focus-parent-group'; readonly groupId: string };

export function resolveTreeKeyboardNavigation(input: {
  readonly key: string;
  readonly currentIndex: number;
  readonly itemCount: number;
  readonly groupId?: string;
  readonly parentGroupId?: string;
  readonly isGroupCollapsed?: boolean;
}): TreeKeyboardCommand | null {
  const { key, currentIndex, itemCount, groupId, parentGroupId, isGroupCollapsed } = input;
  if (currentIndex < 0 || currentIndex >= itemCount) return null;

  switch (key) {
    case 'ArrowDown':
      return currentIndex + 1 < itemCount
        ? { kind: 'focus-index', index: currentIndex + 1 }
        : null;
    case 'ArrowUp':
      return currentIndex - 1 >= 0
        ? { kind: 'focus-index', index: currentIndex - 1 }
        : null;
    case 'ArrowRight':
      return groupId && isGroupCollapsed
        ? { kind: 'expand-group', groupId }
        : null;
    case 'ArrowLeft':
      if (groupId && !isGroupCollapsed) {
        return { kind: 'collapse-group', groupId };
      }
      if (parentGroupId) {
        return { kind: 'focus-parent-group', groupId: parentGroupId };
      }
      return null;
    default:
      return null;
  }
}
