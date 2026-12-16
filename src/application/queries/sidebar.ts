import type { Group, List, Task } from '../../domain/index.ts';
import type { AppSnapshot, Clock } from '../ports/index.ts';
import { projectTrashEntries } from './trash-and-reminders.ts';
import type { SidebarCounts, SidebarRootNode } from './types.ts';

/**
 * Sidebar navigation tree and active-item count projections.
 * Ref: PRODUCT.md FR-VEW-04, FR-GRP-05, FR-LST-07.
 */

export function projectSidebarTree(
  groups: readonly Group[],
  lists: readonly List[],
): readonly SidebarRootNode[] {
  const activeGroups = groups.filter((g) => g.deletedAt === null);
  const activeLists = lists.filter((l) => l.deletedAt === null);

  const listsByGroup = new Map<string, List[]>();
  const rootLists: List[] = [];

  for (const list of activeLists) {
    if (list.groupId === null) {
      rootLists.push(list);
    } else {
      const bucket = listsByGroup.get(list.groupId) ?? [];
      bucket.push(list);
      listsByGroup.set(list.groupId, bucket);
    }
  }

  for (const bucket of listsByGroup.values()) {
    bucket.sort((a, b) =>
      a.position !== b.position ? a.position - b.position : a.id.localeCompare(b.id),
    );
  }

  const nodes: Array<SidebarRootNode & { readonly position: number; readonly id: string }> = [
    ...activeGroups.map((g) => ({
      kind: 'group' as const,
      group: g,
      lists: listsByGroup.get(g.id) ?? [],
      position: g.position,
      id: g.id,
    })),
    ...rootLists.map((l) => ({
      kind: 'list' as const,
      list: l,
      position: l.position,
      id: l.id,
    })),
  ];

  nodes.sort((a, b) =>
    a.position !== b.position ? a.position - b.position : a.id.localeCompare(b.id),
  );

  return nodes.map((n) =>
    n.kind === 'group'
      ? { kind: 'group', group: n.group, lists: n.lists }
      : { kind: 'list', list: n.list },
  );
}

export function getSidebarTree(snapshot: AppSnapshot): readonly SidebarRootNode[] {
  return projectSidebarTree(snapshot.groups, snapshot.lists);
}

export function projectSidebarCounts(
  tasks: readonly Task[],
  groups: readonly Group[],
  lists: readonly List[],
  clock: Clock,
): SidebarCounts {
  const todayDate = clock.todayDate();
  let tasksCount = 0;
  let today = 0;
  let upcoming = 0;
  const byListId: Record<string, number> = {};

  for (const task of tasks) {
    if (task.deletedAt !== null || task.isCompleted) continue;

    if (task.listId === null) {
      tasksCount++;
    } else {
      byListId[task.listId] = (byListId[task.listId] ?? 0) + 1;
    }

    if (task.dueDate !== null) {
      if (task.dueDate <= todayDate) today++;
      else upcoming++;
    }
  }

  return {
    tasks: tasksCount,
    today,
    upcoming,
    trash: projectTrashEntries(groups, lists, tasks).length,
    byListId,
  };
}

export function getSidebarCounts(
  snapshot: AppSnapshot,
  clock: Clock,
): SidebarCounts {
  return projectSidebarCounts(snapshot.tasks, snapshot.groups, snapshot.lists, clock);
}
