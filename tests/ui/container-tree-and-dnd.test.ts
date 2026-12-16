import { describe, expect, it, vi } from 'vitest';
import type { SidebarRootNode } from '../../src/application/index.ts';
import type { Group, List } from '../../src/domain/index.ts';
import {
  collapseGroupInSet,
  commitContainerRename,
  createInMemoryCollapsedGroupsStorage,
  createInlineRenameState,
  expandGroupInSet,
  findSidebarRenameTarget,
  loadCollapsedGroupSet,
  resolveTreeKeyboardNavigation,
  toggleGroupCollapsedSet,
} from '../../src/ui/workspace/container-tree.ts';
import {
  canAcceptSidebarDrop,
  computeTaskReorderTargetIndex,
  executeSidebarDropAction,
  resolveSidebarDropAction,
  resolveSidebarPointerDropTarget,
  type SidebarDropRowRect,
} from '../../src/ui/workspace/drag-and-drop.ts';

function makeGroup(id: string, name: string): Group {
  const now = '2026-11-14T08:00:00.000Z';
  return {
    id,
    name,
    position: 1000,
    deletedAt: null,
    deletionBatchId: null,
    createdAt: now,
    updatedAt: now,
  };
}

function makeList(id: string, name: string, groupId: string | null = null): List {
  const now = '2026-11-14T08:00:00.000Z';
  return {
    id,
    name,
    groupId,
    position: 1000,
    deletedAt: null,
    deletionBatchId: null,
    createdAt: now,
    updatedAt: now,
  };
}

describe('ui/workspace/container-tree', () => {
  it('persists group collapsed state via storage adapter without duplicating entries', () => {
    const storage = createInMemoryCollapsedGroupsStorage(['g-1']);
    let collapsed = loadCollapsedGroupSet(storage);
    expect(collapsed.has('g-1')).toBe(true);

    collapsed = toggleGroupCollapsedSet(collapsed, 'g-2', storage);
    expect(storage.load()).toEqual(['g-1', 'g-2']);

    collapsed = expandGroupInSet(collapsed, 'g-1', storage);
    expect(collapsed.has('g-1')).toBe(false);
    expect(storage.load()).toEqual(['g-2']);

    // Idempotent expand when already expanded
    const sameRef = expandGroupInSet(collapsed, 'g-1', storage);
    expect(sameRef).toBe(collapsed);

    collapsed = collapseGroupInSet(collapsed, 'g-1', storage);
    expect(storage.load()).toEqual(['g-2', 'g-1']);
  });

  it('finds sidebar rename targets across groups and nested lists and commits with validation', async () => {
    const tree: SidebarRootNode[] = [
      { kind: 'list', list: makeList('l-root', 'Inbox') },
      {
        kind: 'group',
        group: makeGroup('g-work', 'Work'),
        lists: [makeList('l-sprint', 'Sprint', 'g-work')],
      },
    ];

    expect(findSidebarRenameTarget(tree, 'group:g-work')?.originalName).toBe('Work');
    expect(findSidebarRenameTarget(tree, 'list:l-sprint')?.originalName).toBe('Sprint');
    expect(findSidebarRenameTarget(tree, 'list:missing')).toBeNull();

    const renameGroup = vi.fn().mockResolvedValue(null);
    const renameList = vi.fn().mockResolvedValue('errors.NAME_TOO_LONG');

    const emptyRes = await commitContainerRename(
      { ...createInlineRenameState('list', 'l-root', 'Inbox'), draft: '   ' },
      { renameGroup, renameList },
    );
    expect(emptyRes.committed).toBe(false);
    expect(emptyRes.nextState?.errorKey).toBe('errors.NAME_EMPTY');

    const noOpRes = await commitContainerRename(
      { ...createInlineRenameState('list', 'l-root', 'Inbox'), draft: '  Inbox ' },
      { renameGroup, renameList },
    );
    expect(noOpRes.committed).toBe(true);
    expect(noOpRes.nextState).toBeNull();
    expect(renameList).not.toHaveBeenCalled();

    const groupRes = await commitContainerRename(
      { ...createInlineRenameState('group', 'g-work', 'Work'), draft: 'Projects' },
      { renameGroup, renameList },
    );
    expect(groupRes.committed).toBe(true);
    expect(renameGroup).toHaveBeenCalledWith('g-work', 'Projects');

    const errRes = await commitContainerRename(
      { ...createInlineRenameState('header-list', 'l-sprint', 'Sprint'), draft: 'Updated' },
      { renameGroup, renameList },
    );
    expect(errRes.committed).toBe(false);
    expect(errRes.nextState?.errorKey).toBe('errors.NAME_TOO_LONG');
  });

  it('resolves tree arrow-key navigation across root groups, collapsed state, and nested lists', () => {
    expect(
      resolveTreeKeyboardNavigation({ key: 'ArrowDown', currentIndex: 0, itemCount: 3 }),
    ).toEqual({ kind: 'focus-index', index: 1 });

    expect(
      resolveTreeKeyboardNavigation({ key: 'ArrowUp', currentIndex: 0, itemCount: 3 }),
    ).toBeNull();

    expect(
      resolveTreeKeyboardNavigation({
        key: 'ArrowRight',
        currentIndex: 1,
        itemCount: 3,
        groupId: 'g-1',
        isGroupCollapsed: true,
      }),
    ).toEqual({ kind: 'expand-group', groupId: 'g-1' });

    expect(
      resolveTreeKeyboardNavigation({
        key: 'ArrowLeft',
        currentIndex: 1,
        itemCount: 3,
        groupId: 'g-1',
        isGroupCollapsed: false,
      }),
    ).toEqual({ kind: 'collapse-group', groupId: 'g-1' });

    expect(
      resolveTreeKeyboardNavigation({
        key: 'ArrowLeft',
        currentIndex: 2,
        itemCount: 3,
        parentGroupId: 'g-1',
      }),
    ).toEqual({ kind: 'focus-parent-group', groupId: 'g-1' });
  });
});

describe('ui/workspace/drag-and-drop', () => {
  it('resolves and executes sidebar drop actions including grouping two ungrouped lists', async () => {
    expect(
      canAcceptSidebarDrop({ kind: 'list', id: 'l-1', groupId: null }, { kind: 'smart-tasks' }),
    ).toBe(false);
    expect(
      canAcceptSidebarDrop({ kind: 'task', id: 't-1' }, { kind: 'smart-tasks' }),
    ).toBe(true);

    const groupAction = resolveSidebarDropAction(
      { kind: 'list', id: 'l-1', groupId: null },
      { kind: 'root-list', listId: 'l-2', rootIndex: 1 },
      'New group',
    );
    expect(groupAction).toEqual({
      kind: 'group-ungrouped-lists',
      sourceListId: 'l-1',
      targetListId: 'l-2',
      groupName: 'New group',
    });

    const moveToGroupAction = resolveSidebarDropAction(
      { kind: 'list', id: 'l-1', groupId: null },
      { kind: 'group', groupId: 'g-1', rootIndex: 0 },
      'New group',
    );
    expect(moveToGroupAction).toEqual({
      kind: 'move-list',
      listId: 'l-1',
      targetGroupId: 'g-1',
      expandGroupId: 'g-1',
    });

    const onExpandGroup = vi.fn();
    const sessionStub = {
      tasks: {
        move: vi.fn().mockResolvedValue(undefined),
      },
      containers: {
        groupUngroupedLists: vi.fn().mockResolvedValue(undefined),
        moveList: vi.fn().mockResolvedValue(undefined),
        reorderRootItem: vi.fn().mockResolvedValue(undefined),
      },
    };

    await executeSidebarDropAction(
      moveToGroupAction!,
      sessionStub,
      onExpandGroup,
    );
    expect(onExpandGroup).toHaveBeenCalledWith('g-1');
    expect(sessionStub.containers.moveList).toHaveBeenCalledWith('l-1', 'g-1', undefined);
  });

  it('resolves directional before/after/root-end reordering with adjusted sibling indices and prevents no-ops', () => {
    // Drag root list at idx 0 after root list at idx 2 => adjusted targetIndex = 2
    expect(
      resolveSidebarDropAction(
        { kind: 'list', id: 'l-0', groupId: null, rootIndex: 0 },
        { kind: 'root-list', listId: 'l-2', rootIndex: 2, placement: 'after' },
        'New group',
      ),
    ).toEqual({
      kind: 'move-list',
      listId: 'l-0',
      targetGroupId: null,
      targetIndex: 2,
    });

    // Drag root list at idx 0 immediately before idx 1 is a no-op
    expect(
      resolveSidebarDropAction(
        { kind: 'list', id: 'l-0', groupId: null, rootIndex: 0 },
        { kind: 'root-list', listId: 'l-1', rootIndex: 1, placement: 'before' },
        'New group',
      ),
    ).toBeNull();

    // Drag root list at idx 2 before root list at idx 0 => targetIndex = 0
    expect(
      resolveSidebarDropAction(
        { kind: 'list', id: 'l-2', groupId: null, rootIndex: 2 },
        { kind: 'root-list', listId: 'l-0', rootIndex: 0, placement: 'before' },
        'New group',
      ),
    ).toEqual({
      kind: 'move-list',
      listId: 'l-2',
      targetGroupId: null,
      targetIndex: 0,
    });

    // Drag group at idx 0 after root list at idx 2 => reorder-root-group targetIndex = 2
    expect(
      resolveSidebarDropAction(
        { kind: 'group', id: 'g-0', rootIndex: 0 },
        { kind: 'root-list', listId: 'l-2', rootIndex: 2, placement: 'after' },
        'New group',
      ),
    ).toEqual({
      kind: 'reorder-root-group',
      groupId: 'g-0',
      targetIndex: 2,
    });

    // Drag child list out to root-end when root has 3 items => moves to root index 3
    expect(
      resolveSidebarDropAction(
        { kind: 'list', id: 'l-child', groupId: 'g-0', childIndex: 0 },
        { kind: 'root-end', rootLength: 3 },
        'New group',
      ),
    ).toEqual({
      kind: 'move-list',
      listId: 'l-child',
      targetGroupId: null,
      targetIndex: 3,
    });

    // Drag child list down inside same group (0 after 2) => childIndex 2
    expect(
      resolveSidebarDropAction(
        { kind: 'list', id: 'c-0', groupId: 'g-0', childIndex: 0 },
        { kind: 'child-list', listId: 'c-2', groupId: 'g-0', childIndex: 2, placement: 'after' },
        'New group',
      ),
    ).toEqual({
      kind: 'move-list',
      listId: 'c-0',
      targetGroupId: 'g-0',
      targetIndex: 2,
      expandGroupId: 'g-0',
    });
  });

  it('maps pointer Y geometry cleanly across root lists, collapsed/expanded groups, child lists, and bounds', () => {
    const rows: SidebarDropRowRect[] = [
      { kind: 'root-list', id: 'l-1', groupId: null, rootIndex: 0, top: 0, bottom: 40 },
      { kind: 'root-list', id: 'l-2', groupId: null, rootIndex: 1, top: 42, bottom: 82 },
      {
        kind: 'group',
        id: 'g-1',
        groupId: null,
        rootIndex: 2,
        expanded: true,
        top: 84,
        bottom: 124,
      },
      { kind: 'child-list', id: 'c-1', groupId: 'g-1', rootIndex: 2, childIndex: 0, top: 126, bottom: 166 },
      {
        kind: 'group',
        id: 'g-2',
        groupId: null,
        rootIndex: 3,
        expanded: false,
        top: 168,
        bottom: 208,
      },
    ];

    // Dragging l-1 onto center of l-2 => inside (create group)
    const centerOnL2 = resolveSidebarPointerDropTarget({
      clientY: 62,
      rows,
      rootLength: 4,
      dragging: { kind: 'list', id: 'l-1', groupId: null, rootIndex: 0 },
    });
    expect(centerOnL2).toMatchObject({
      highlightKey: 'list:l-2',
      placement: 'inside',
      isInvalid: false,
    });

    // Dragging l-1 onto bottom band of l-2 => after (reorder)
    const afterL2 = resolveSidebarPointerDropTarget({
      clientY: 78,
      rows,
      rootLength: 4,
      dragging: { kind: 'list', id: 'l-1', groupId: null, rootIndex: 0 },
    });
    expect(afterL2).toMatchObject({
      highlightKey: 'list:l-2',
      placement: 'after',
      isInvalid: false,
    });

    // Dragging l-1 onto collapsed group g-2 bottom band => after (reorders below group without nesting)
    const afterCollapsedG2 = resolveSidebarPointerDropTarget({
      clientY: 204,
      rows,
      rootLength: 4,
      dragging: { kind: 'list', id: 'l-1', groupId: null, rootIndex: 0 },
    });
    expect(afterCollapsedG2).toMatchObject({
      highlightKey: 'group:g-2',
      placement: 'after',
      isInvalid: false,
    });

    // Dragging l-1 below last row => root-end
    const rootEnd = resolveSidebarPointerDropTarget({
      clientY: 230,
      rows,
      rootLength: 4,
      dragging: { kind: 'list', id: 'l-1', groupId: null, rootIndex: 0 },
    });
    expect(rootEnd).toMatchObject({
      highlightKey: 'root-end',
      placement: 'after',
      isInvalid: false,
    });

    // Dragging group g-2 onto child list c-1 => invalid drop
    const groupOverChild = resolveSidebarPointerDropTarget({
      clientY: 145,
      rows,
      rootLength: 4,
      dragging: { kind: 'group', id: 'g-2', rootIndex: 3 },
    });
    expect(groupOverChild?.isInvalid).toBe(true);
  });

  it('computes accurate above/below task reorder indices', () => {
    const ids = ['t-1', 't-2', 't-3', 't-4'];
    // Dragging t-1 below t-3 (idx 2): target raw is 3, adjusted -1 => 2
    expect(
      computeTaskReorderTargetIndex({
        orderedTaskIds: ids,
        draggedTaskId: 't-1',
        targetIndexInList: 2,
        position: 'below',
      }),
    ).toBe(2);

    // Dragging t-4 above t-2 (idx 1): target is 1 (fromIndex 3 > 1, no adjustment)
    expect(
      computeTaskReorderTargetIndex({
        orderedTaskIds: ids,
        draggedTaskId: 't-4',
        targetIndexInList: 1,
        position: 'above',
      }),
    ).toBe(1);
  });
});
