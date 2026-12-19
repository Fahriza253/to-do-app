import {
  appendPosition,
  applyStepCompletion,
  applyTaskCompletion,
  canScheduleReminder,
  err,
  isReminderMissed,
  mergeBackupData,
  ok,
  planEmptyTrash,
  planExpiredTrashPurge,
  planGroupSoftDelete,
  planListSoftDelete,
  planRestore,
  planSingleItemPurge,
  planTaskSoftDelete,
  validateAndMigrateBackup,
  validateDueDateTime,
  validateGroupName,
  validateListName,
  validateReminderInstant,
  validateStepTitle,
  validateTaskNote,
  validateTaskTitle,
  type Group,
  type List,
  type Result,
  type Settings,
  type Step,
  type Task,
} from '../domain/index.ts';
import type { AppError } from './errors.ts';
import type { AppSnapshot, RepositoryDelta } from './ports/repository.ts';
import {
  EMPTY_REMINDER_EFFECTS,
  type ImportBackupCommand,
  type ImportBackupExecutionValue,
  type ReminderEffects,
  type WriteCommand,
  type WriteCommandResultMap,
  type WriteExecutionResult,
} from './ports/write-commands.ts';
import { reorderInRootScope, reorderInScope } from './use-cases/reorder.ts';

/**
 * Shared pure write-command executor for JS-hosted storage adapters
 * (DexieRepository, InMemoryRepository, and future SQLite WASM adapters).
 * Reuses domain rules directly so business logic is never duplicated.
 * Ref: docs/adr/0001-command-based-repository-seam.md
 */

export type WritePlanOutcome<T> =
  | {
      readonly commit: false;
      readonly result: WriteExecutionResult<T>;
    }
  | {
      readonly commit: true;
      readonly delta: RepositoryDelta;
      readonly result: WriteExecutionResult<T>;
    };

export type ImportBackupPlanOutcome =
  | {
      readonly commit: false;
      readonly result: Result<ImportBackupExecutionValue, AppError>;
    }
  | {
      readonly commit: true;
      readonly snapshot: AppSnapshot;
      readonly result: Result<ImportBackupExecutionValue, AppError>;
    };

function fail<T>(error: AppError): WritePlanOutcome<T> {
  return { commit: false, result: err(error) };
}

function succeedNoWrite<T>(value: T): WritePlanOutcome<T> {
  return { commit: false, result: ok({ value, effects: EMPTY_REMINDER_EFFECTS }) };
}

function commitDelta<T>(
  value: T,
  delta: RepositoryDelta,
  effects: ReminderEffects = EMPTY_REMINDER_EFFECTS,
): WritePlanOutcome<T> {
  return { commit: true, delta, result: ok({ value, effects }) };
}

function eligibleScheduleTasks(tasks: readonly Task[], nowIso: string): readonly Task[] {
  return tasks.filter((task) => canScheduleReminder(task, nowIso) && task.reminderAt !== null);
}

function planTaskMove(
  snapshot: AppSnapshot,
  nowIso: string,
  input: {
    readonly taskId: string;
    readonly targetListId: string | null;
    readonly targetIndex?: number;
  },
): WritePlanOutcome<WriteCommandResultMap['task.move']> {
  const task = snapshot.tasks.find((t) => t.id === input.taskId);
  if (!task || task.deletedAt !== null) {
    return fail({ code: 'NOT_FOUND' });
  }

  let targetListName: string | null = null;
  if (input.targetListId !== null) {
    const targetList = snapshot.lists.find((l) => l.id === input.targetListId);
    if (!targetList) {
      return fail({ code: 'NOT_FOUND' });
    }
    if (targetList.deletedAt !== null) {
      return fail({ code: 'CONTAINER_DELETED' });
    }
    targetListName = targetList.name;
  }

  const siblings = snapshot.tasks.filter(
    (t) =>
      t.deletedAt === null &&
      t.listId === input.targetListId &&
      t.id !== task.id,
  );

  const { updatedSiblings, movingPosition } = reorderInScope(
    siblings,
    task.id,
    task.position,
    input.targetIndex,
    nowIso,
    (sibling, position, updatedAt) => ({ ...sibling, position, updatedAt }),
  );

  const movedTask: Task = {
    ...task,
    listId: input.targetListId,
    position: movingPosition,
    updatedAt: nowIso,
  };

  return commitDelta(
    { task: movedTask, targetListName },
    { tasks: [...updatedSiblings, movedTask] },
  );
}

export function executeWriteCommandInSnapshot<C extends WriteCommand>(
  snapshot: AppSnapshot,
  command: C,
): WritePlanOutcome<WriteCommandResultMap[C['type']]> {
  return executeCommandInternal(snapshot, command) as WritePlanOutcome<
    WriteCommandResultMap[C['type']]
  >;
}

function executeCommandInternal(
  snapshot: AppSnapshot,
  command: WriteCommand,
): WritePlanOutcome<unknown> {
  switch (command.type) {
    case 'group.create': {
      const validName = validateGroupName(command.name);
      if (!validName.ok) return fail({ code: validName.error });

      const rootPositions = [
        ...snapshot.groups.filter((g) => g.deletedAt === null).map((g) => g.position),
        ...snapshot.lists
          .filter((l) => l.deletedAt === null && l.groupId === null)
          .map((l) => l.position),
      ];

      const group: Group = {
        id: command.id,
        name: validName.value,
        position: appendPosition(rootPositions),
        createdAt: command.nowIso,
        updatedAt: command.nowIso,
        deletedAt: null,
        deletionBatchId: null,
      };

      return commitDelta(group, { groups: [group] });
    }

    case 'group.rename': {
      const validName = validateGroupName(command.name);
      if (!validName.ok) return fail({ code: validName.error });

      const existing = snapshot.groups.find((g) => g.id === command.groupId);
      if (!existing || existing.deletedAt !== null) {
        return fail({ code: 'NOT_FOUND' });
      }

      const updated: Group = {
        ...existing,
        name: validName.value,
        updatedAt: command.nowIso,
      };
      return commitDelta(updated, { groups: [updated] });
    }

    case 'group.delete': {
      const plan = planGroupSoftDelete(command.groupId, snapshot, command.nowIso, command.batchId);
      if (!plan) return fail({ code: 'NOT_FOUND' });

      return commitDelta(
        {
          batchId: command.batchId,
          affectedListCount: plan.affectedListCount,
          affectedTaskCount: plan.affectedTaskCount,
        },
        {
          groups: plan.updatedGroups,
          lists: plan.updatedLists,
          tasks: plan.updatedTasks,
        },
        {
          cancelTaskIds: plan.cancelledTaskIds,
          scheduleTasks: [],
          requestPermissionOnSchedule: false,
        },
      );
    }

    case 'root.reorder': {
      const movingItem =
        command.itemType === 'group'
          ? (() => {
              const entity = snapshot.groups.find(
                (g) => g.id === command.itemId && g.deletedAt === null,
              );
              return entity ? { kind: 'group' as const, entity } : null;
            })()
          : (() => {
              const entity = snapshot.lists.find(
                (l) => l.id === command.itemId && l.deletedAt === null && l.groupId === null,
              );
              return entity ? { kind: 'list' as const, entity } : null;
            })();

      if (!movingItem) return fail({ code: 'NOT_FOUND' });

      const { updatedGroups, updatedLists } = reorderInRootScope(
        snapshot.groups,
        snapshot.lists,
        movingItem,
        command.targetIndex,
        command.nowIso,
      );

      return commitDelta(undefined, { groups: updatedGroups, lists: updatedLists });
    }

    case 'list.create': {
      const validName = validateListName(command.name);
      if (!validName.ok) return fail({ code: validName.error });

      let siblingPositions: number[];
      if (command.groupId !== null) {
        const parentGroup = snapshot.groups.find((g) => g.id === command.groupId);
        if (!parentGroup) return fail({ code: 'NOT_FOUND' });
        if (parentGroup.deletedAt !== null) return fail({ code: 'CONTAINER_DELETED' });
        siblingPositions = snapshot.lists
          .filter((l) => l.deletedAt === null && l.groupId === command.groupId)
          .map((l) => l.position);
      } else {
        siblingPositions = [
          ...snapshot.groups.filter((g) => g.deletedAt === null).map((g) => g.position),
          ...snapshot.lists
            .filter((l) => l.deletedAt === null && l.groupId === null)
            .map((l) => l.position),
        ];
      }

      const list: List = {
        id: command.id,
        groupId: command.groupId,
        name: validName.value,
        position: appendPosition(siblingPositions),
        createdAt: command.nowIso,
        updatedAt: command.nowIso,
        deletedAt: null,
        deletionBatchId: null,
      };
      return commitDelta(list, { lists: [list] });
    }

    case 'list.rename': {
      const validName = validateListName(command.name);
      if (!validName.ok) return fail({ code: validName.error });

      const existing = snapshot.lists.find((l) => l.id === command.listId);
      if (!existing || existing.deletedAt !== null) {
        return fail({ code: 'NOT_FOUND' });
      }

      const updated: List = {
        ...existing,
        name: validName.value,
        updatedAt: command.nowIso,
      };
      return commitDelta(updated, { lists: [updated] });
    }

    case 'list.delete': {
      const plan = planListSoftDelete(command.listId, snapshot, command.nowIso, command.batchId);
      if (!plan) return fail({ code: 'NOT_FOUND' });

      return commitDelta(
        {
          batchId: command.batchId,
          affectedTaskCount: plan.affectedTaskCount,
        },
        {
          lists: plan.updatedLists,
          tasks: plan.updatedTasks,
        },
        {
          cancelTaskIds: plan.cancelledTaskIds,
          scheduleTasks: [],
          requestPermissionOnSchedule: false,
        },
      );
    }

    case 'list.move': {
      const list = snapshot.lists.find((l) => l.id === command.listId);
      if (!list || list.deletedAt !== null) return fail({ code: 'NOT_FOUND' });

      let targetGroupName: string | null = null;
      if (command.targetGroupId !== null) {
        const targetGroup = snapshot.groups.find((g) => g.id === command.targetGroupId);
        if (!targetGroup) return fail({ code: 'NOT_FOUND' });
        if (targetGroup.deletedAt !== null) return fail({ code: 'CONTAINER_DELETED' });
        targetGroupName = targetGroup.name;
      }

      if (command.targetGroupId === null) {
        const { updatedGroups, updatedLists, movingPosition } = reorderInRootScope(
          snapshot.groups,
          snapshot.lists,
          { kind: 'list', entity: list },
          command.targetIndex,
          command.nowIso,
        );

        const movedList =
          updatedLists.find((l) => l.id === list.id) ?? {
            ...list,
            groupId: null,
            position: movingPosition,
            updatedAt: command.nowIso,
          };

        return commitDelta(
          { list: movedList, targetGroupName: null },
          { groups: updatedGroups, lists: updatedLists },
        );
      }

      const groupSiblings = snapshot.lists.filter(
        (l) =>
          l.deletedAt === null &&
          l.groupId === command.targetGroupId &&
          l.id !== list.id,
      );

      const { updatedSiblings, movingPosition } = reorderInScope(
        groupSiblings,
        list.id,
        list.position,
        command.targetIndex,
        command.nowIso,
        (sibling, position, updatedAt) => ({ ...sibling, position, updatedAt }),
      );

      const movedList: List = {
        ...list,
        groupId: command.targetGroupId,
        position: movingPosition,
        updatedAt: command.nowIso,
      };

      return commitDelta(
        { list: movedList, targetGroupName },
        { lists: [...updatedSiblings, movedList] },
      );
    }

    case 'list.groupUngrouped': {
      if (command.sourceListId === command.targetListId) {
        return fail({ code: 'INVALID_MOVE_TARGET' });
      }
      const validName = validateListName(command.groupName);
      if (!validName.ok) return fail({ code: validName.error });

      const source = snapshot.lists.find((l) => l.id === command.sourceListId);
      const target = snapshot.lists.find((l) => l.id === command.targetListId);
      if (
        !source ||
        source.deletedAt !== null ||
        source.groupId !== null ||
        !target ||
        target.deletedAt !== null ||
        target.groupId !== null
      ) {
        return fail({ code: 'NOT_FOUND' });
      }

      const group: Group = {
        id: command.groupId,
        name: validName.value,
        position: target.position,
        createdAt: command.nowIso,
        updatedAt: command.nowIso,
        deletedAt: null,
        deletionBatchId: null,
      };

      const updatedTarget: List = {
        ...target,
        groupId: group.id,
        position: 1024,
        updatedAt: command.nowIso,
      };
      const updatedSource: List = {
        ...source,
        groupId: group.id,
        position: 2048,
        updatedAt: command.nowIso,
      };

      return commitDelta(
        { group, lists: [updatedTarget, updatedSource] },
        { groups: [group], lists: [updatedTarget, updatedSource] },
      );
    }

    case 'task.create': {
      const validTitle = validateTaskTitle(command.title);
      if (!validTitle.ok) return fail({ code: validTitle.error });

      if (command.listId !== null) {
        const parentList = snapshot.lists.find((l) => l.id === command.listId);
        if (!parentList) return fail({ code: 'NOT_FOUND' });
        if (parentList.deletedAt !== null) return fail({ code: 'CONTAINER_DELETED' });
      }

      const dueRes = validateDueDateTime(command.dueDate, null);
      if (!dueRes.ok) return fail({ code: dueRes.error });

      const siblingPositions = snapshot.tasks
        .filter((t) => t.deletedAt === null && t.listId === command.listId)
        .map((t) => t.position);

      const task: Task = {
        id: command.id,
        listId: command.listId,
        title: validTitle.value,
        isCompleted: false,
        completedAt: null,
        note: '',
        dueDate: dueRes.value.dueDate,
        dueTime: null,
        reminderAt: null,
        reminderFiredAt: null,
        position: appendPosition(siblingPositions),
        createdAt: command.nowIso,
        updatedAt: command.nowIso,
        deletedAt: null,
        deletionBatchId: null,
      };

      return commitDelta(task, { tasks: [task] });
    }

    case 'task.update': {
      const existing = snapshot.tasks.find((t) => t.id === command.taskId);
      if (!existing || existing.deletedAt !== null) return fail({ code: 'NOT_FOUND' });

      let nextTitle = existing.title;
      if (command.title !== undefined) {
        const res = validateTaskTitle(command.title);
        if (!res.ok) return fail({ code: res.error });
        nextTitle = res.value;
      }

      let nextNote = existing.note;
      if (command.note !== undefined) {
        const res = validateTaskNote(command.note);
        if (!res.ok) return fail({ code: res.error });
        nextNote = res.value;
      }

      let nextDueDate = existing.dueDate;
      let nextDueTime = existing.dueTime;

      if (command.dueDate !== undefined || command.dueTime !== undefined) {
        nextDueDate = command.dueDate !== undefined ? command.dueDate : existing.dueDate;
        nextDueTime =
          nextDueDate === null
            ? null
            : command.dueTime !== undefined
              ? command.dueTime
              : existing.dueTime;

        const dueRes = validateDueDateTime(nextDueDate, nextDueTime);
        if (!dueRes.ok) return fail({ code: dueRes.error });
        nextDueDate = dueRes.value.dueDate;
        nextDueTime = dueRes.value.dueTime;
      }

      let nextReminderAt = existing.reminderAt;
      let nextReminderFiredAt = existing.reminderFiredAt;
      const reminderChanged =
        command.reminderAt !== undefined && command.reminderAt !== existing.reminderAt;

      if (command.reminderAt !== undefined) {
        if (command.reminderAt === null) {
          nextReminderAt = null;
          nextReminderFiredAt = null;
        } else {
          const remRes = validateReminderInstant(command.reminderAt, command.nowIso);
          if (!remRes.ok) return fail({ code: remRes.error });
          nextReminderAt = remRes.value;
          if (reminderChanged) {
            nextReminderFiredAt = null;
          }
        }
      }

      const updated: Task = {
        ...existing,
        title: nextTitle,
        note: nextNote,
        dueDate: nextDueDate,
        dueTime: nextDueTime,
        reminderAt: nextReminderAt,
        reminderFiredAt: nextReminderFiredAt,
        updatedAt: command.nowIso,
      };

      const shouldSchedule =
        command.reminderAt !== null &&
        (reminderChanged || command.title !== undefined) &&
        canScheduleReminder(updated, command.nowIso) &&
        updated.reminderAt !== null;

      const effects: ReminderEffects =
        command.reminderAt === null
          ? {
              cancelTaskIds: [updated.id],
              scheduleTasks: [],
              requestPermissionOnSchedule: false,
            }
          : shouldSchedule
            ? {
                cancelTaskIds: [],
                scheduleTasks: [updated],
                requestPermissionOnSchedule: reminderChanged,
              }
            : EMPTY_REMINDER_EFFECTS;

      return commitDelta(updated, { tasks: [updated] }, effects);
    }

    case 'task.toggleCompletion': {
      const existing = snapshot.tasks.find((t) => t.id === command.taskId);
      if (!existing || existing.deletedAt !== null) return fail({ code: 'NOT_FOUND' });

      const targetCompleted = command.isCompleted ?? !existing.isCompleted;
      const updated = applyTaskCompletion(existing, targetCompleted, command.nowIso);

      const effects: ReminderEffects = updated.isCompleted
        ? {
            cancelTaskIds: [updated.id],
            scheduleTasks: [],
            requestPermissionOnSchedule: false,
          }
        : {
            cancelTaskIds: [],
            scheduleTasks: eligibleScheduleTasks([updated], command.nowIso),
            requestPermissionOnSchedule: false,
          };

      return commitDelta(updated, { tasks: [updated] }, effects);
    }

    case 'task.delete': {
      const existing = snapshot.tasks.find((t) => t.id === command.taskId);
      if (!existing || existing.deletedAt !== null) return fail({ code: 'NOT_FOUND' });

      const plan = planTaskSoftDelete(
        command.taskId,
        { groups: [], lists: [], tasks: [existing], steps: [] },
        command.nowIso,
        command.batchId,
      );
      if (!plan) return fail({ code: 'NOT_FOUND' });

      return commitDelta(
        { batchId: command.batchId },
        { tasks: plan.updatedTasks },
        {
          cancelTaskIds: plan.cancelledTaskIds,
          scheduleTasks: [],
          requestPermissionOnSchedule: false,
        },
      );
    }

    case 'task.move':
      return planTaskMove(snapshot, command.nowIso, {
        taskId: command.taskId,
        targetListId: command.targetListId,
        targetIndex: command.targetIndex,
      });

    case 'task.reorder': {
      const task = snapshot.tasks.find((t) => t.id === command.taskId);
      if (!task || task.deletedAt !== null) return fail({ code: 'NOT_FOUND' });

      const moveOutcome = planTaskMove(snapshot, command.nowIso, {
        taskId: task.id,
        targetListId: task.listId,
        targetIndex: command.targetIndex,
      });
      if (!moveOutcome.commit || !moveOutcome.result.ok) {
        return moveOutcome;
      }

      return commitDelta(moveOutcome.result.value.value.task, moveOutcome.delta);
    }

    case 'step.create': {
      const validTitle = validateStepTitle(command.title);
      if (!validTitle.ok) return fail({ code: validTitle.error });

      const parentTask = snapshot.tasks.find((t) => t.id === command.taskId);
      if (!parentTask || parentTask.deletedAt !== null) return fail({ code: 'NOT_FOUND' });

      const siblingPositions = snapshot.steps
        .filter((s) => s.taskId === command.taskId)
        .map((s) => s.position);

      const step: Step = {
        id: command.id,
        taskId: command.taskId,
        title: validTitle.value,
        isCompleted: false,
        position: appendPosition(siblingPositions),
        createdAt: command.nowIso,
        updatedAt: command.nowIso,
      };
      return commitDelta(step, { steps: [step] });
    }

    case 'step.updateTitle': {
      const validTitle = validateStepTitle(command.title);
      if (!validTitle.ok) return fail({ code: validTitle.error });

      const existing = snapshot.steps.find((s) => s.id === command.stepId);
      if (!existing) return fail({ code: 'NOT_FOUND' });

      const updated: Step = {
        ...existing,
        title: validTitle.value,
        updatedAt: command.nowIso,
      };
      return commitDelta(updated, { steps: [updated] });
    }

    case 'step.toggleCompletion': {
      const existing = snapshot.steps.find((s) => s.id === command.stepId);
      if (!existing) return fail({ code: 'NOT_FOUND' });

      const target = command.isCompleted ?? !existing.isCompleted;
      const updated = applyStepCompletion(existing, target, command.nowIso);
      return commitDelta(updated, { steps: [updated] });
    }

    case 'step.delete': {
      const existing = snapshot.steps.find((s) => s.id === command.stepId);
      if (!existing) return fail({ code: 'NOT_FOUND' });

      return commitDelta(existing, { purge: { stepIds: [existing.id] } });
    }

    case 'step.restore': {
      const parentTask = snapshot.tasks.find((t) => t.id === command.step.taskId);
      if (!parentTask || parentTask.deletedAt !== null) return fail({ code: 'NOT_FOUND' });

      const restored: Step = {
        ...command.step,
        updatedAt: command.nowIso,
      };
      return commitDelta(restored, { steps: [restored] });
    }

    case 'step.reorder': {
      const step = snapshot.steps.find((s) => s.id === command.stepId);
      if (!step) return fail({ code: 'NOT_FOUND' });

      const siblings = snapshot.steps.filter(
        (s) => s.taskId === step.taskId && s.id !== step.id,
      );

      const { updatedSiblings, movingPosition } = reorderInScope(
        siblings,
        step.id,
        step.position,
        command.targetIndex,
        command.nowIso,
        (sibling, position, updatedAt) => ({ ...sibling, position, updatedAt }),
      );

      const movedStep: Step = {
        ...step,
        position: movingPosition,
        updatedAt: command.nowIso,
      };
      return commitDelta(movedStep, { steps: [...updatedSiblings, movedStep] });
    }

    case 'step.promoteToTask': {
      const step = snapshot.steps.find((s) => s.id === command.stepId);
      if (!step) return fail({ code: 'NOT_FOUND' });

      const parentTask = snapshot.tasks.find((t) => t.id === step.taskId);
      if (!parentTask || parentTask.deletedAt !== null) return fail({ code: 'NOT_FOUND' });

      const siblingPositions = snapshot.tasks
        .filter((t) => t.deletedAt === null && t.listId === parentTask.listId)
        .map((t) => t.position);

      const promotedTask: Task = {
        id: command.taskId,
        listId: parentTask.listId,
        title: step.title,
        isCompleted: step.isCompleted,
        completedAt: step.isCompleted ? command.nowIso : null,
        note: '',
        dueDate: null,
        dueTime: null,
        reminderAt: null,
        reminderFiredAt: null,
        position: appendPosition(siblingPositions),
        createdAt: command.nowIso,
        updatedAt: command.nowIso,
        deletedAt: null,
        deletionBatchId: null,
      };

      return commitDelta(promotedTask, {
        tasks: [promotedTask],
        purge: { stepIds: [step.id] },
      });
    }

    case 'trash.restore': {
      const plan = planRestore(
        command.targetType,
        command.targetId,
        snapshot,
        command.nowIso,
      );
      if (!plan) return fail({ code: 'NOT_FOUND' });

      return commitDelta(
        {
          detachedToRoot: plan.detachedToRoot,
          detachedKind: plan.detachedKind,
          restoredTaskIds: plan.restoredTaskIds,
        },
        {
          groups: plan.updatedGroups,
          lists: plan.updatedLists,
          tasks: plan.updatedTasks,
        },
        {
          cancelTaskIds: [],
          scheduleTasks: eligibleScheduleTasks(plan.updatedTasks, command.nowIso),
          requestPermissionOnSchedule: false,
        },
      );
    }

    case 'trash.purgeItem': {
      const plan = planSingleItemPurge(command.targetType, command.targetId, snapshot);
      if (!plan) return fail({ code: 'NOT_FOUND' });

      return commitDelta(
        undefined,
        { purge: plan },
        {
          cancelTaskIds: plan.taskIds,
          scheduleTasks: [],
          requestPermissionOnSchedule: false,
        },
      );
    }

    case 'trash.empty': {
      const plan = planEmptyTrash(snapshot);
      const totalRemoved =
        plan.groupIds.length + plan.listIds.length + plan.taskIds.length;
      if (totalRemoved === 0) return succeedNoWrite(0);

      return commitDelta(
        totalRemoved,
        { purge: plan },
        {
          cancelTaskIds: plan.taskIds,
          scheduleTasks: [],
          requestPermissionOnSchedule: false,
        },
      );
    }

    case 'trash.autoPurge': {
      const plan = planExpiredTrashPurge(snapshot, command.nowIso);
      const totalRemoved =
        plan.groupIds.length + plan.listIds.length + plan.taskIds.length;
      if (totalRemoved === 0) return succeedNoWrite(0);

      return commitDelta(
        totalRemoved,
        { purge: plan },
        {
          cancelTaskIds: plan.taskIds,
          scheduleTasks: [],
          requestPermissionOnSchedule: false,
        },
      );
    }

    case 'reminder.markFired': {
      if (command.taskIds.length === 0) return succeedNoWrite([]);

      const uniqueIds = Array.from(new Set(command.taskIds));
      const tasksById = new Map(snapshot.tasks.map((t) => [t.id, t]));
      const updated: Task[] = [];

      for (const id of uniqueIds) {
        const task = tasksById.get(id);
        if (task && task.deletedAt === null && task.reminderFiredAt === null) {
          updated.push({
            ...task,
            reminderFiredAt: command.nowIso,
            updatedAt: command.nowIso,
          });
        }
      }

      if (updated.length === 0) return succeedNoWrite([]);
      return commitDelta(updated, { tasks: updated });
    }

    case 'reminder.ackOnOpen': {
      const task = snapshot.tasks.find((t) => t.id === command.taskId);
      if (!task || task.deletedAt !== null) return succeedNoWrite(null);

      const value = { taskId: task.id, listId: task.listId };
      if (!isReminderMissed(task, command.nowIso)) {
        return succeedNoWrite(value);
      }

      const updated: Task = {
        ...task,
        reminderFiredAt: command.nowIso,
        updatedAt: command.nowIso,
      };
      return commitDelta(value, { tasks: [updated] });
    }

    case 'settings.update': {
      const next: Settings = {
        ...snapshot.settings,
        locale: command.locale ?? snapshot.settings.locale,
        theme: command.theme ?? snapshot.settings.theme,
      };
      return commitDelta(next, { settings: next });
    }

    default: {
      const _exhaustive: never = command;
      throw new Error(`Unhandled write command: ${String(_exhaustive)}`);
    }
  }
}

export function executeImportBackupInSnapshot(
  existing: AppSnapshot,
  command: ImportBackupCommand,
): ImportBackupPlanOutcome {
  const validation = validateAndMigrateBackup(
    command.parsedPayload,
    existing,
    command.mode,
  );
  if (!validation.ok) {
    const newer = validation.error.find((p) => p.code === 'NEWER_SCHEMA_VERSION');
    const error: AppError = newer
      ? { code: 'NEWER_SCHEMA_VERSION' }
      : { code: 'BACKUP_VALIDATION_FAILED', problems: validation.error };
    return {
      commit: false,
      result: err(error),
    };
  }

  const nextSnapshot =
    command.mode === 'replace'
      ? validation.value
      : mergeBackupData(existing, validation.value);

  return {
    commit: true,
    snapshot: nextSnapshot,
    result: ok({
      importedTaskCount: validation.value.tasks.length,
      previousTaskIds: existing.tasks.map((t) => t.id),
      nextTasks: nextSnapshot.tasks,
    }),
  };
}
