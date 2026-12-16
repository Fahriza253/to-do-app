import {
  validateDueDateTime,
  validateTaskNote,
  validateTaskTitle,
  type Task,
} from '../../entities/index.ts';
import {
  isFiniteNumber,
  isNullableString,
  isPlainRecord,
  normalizeIsoUtc,
  validateSoftDeleteAuditFields,
  type BackupProblem,
} from './types.ts';

/**
 * Task record field validation for imported backup payloads.
 * Ref: PRODUCT.md FR-DAT-05, BR-06, INV-3, Appendix A.
 */

export function validateTaskRecords(
  rawTasks: readonly unknown[],
  problems: BackupProblem[],
): { readonly tasks: Task[]; readonly taskById: Map<string, Task> } {
  const tasks: Task[] = [];
  const taskById = new Map<string, Task>();

  for (let i = 0; i < rawTasks.length; i++) {
    const item = rawTasks[i];
    const path = `$.tasks[${i}]`;
    if (!isPlainRecord(item)) {
      problems.push({
        path,
        code: 'INVALID_STRUCTURE',
        reason: 'ENTITY_NOT_OBJECT',
        params: { entity: 'task', index: i },
        detail: 'Task entry must be an object.',
      });
      continue;
    }

    const id = item['id'];
    if (typeof id !== 'string' || id.trim().length === 0) {
      problems.push({
        path: `${path}.id`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_ENTITY_ID',
        params: { entity: 'task', index: i },
        detail: 'Task id must be a non-empty string.',
      });
      continue;
    }
    if (taskById.has(id)) {
      problems.push({
        path: `${path}.id`,
        code: 'DUPLICATE_ID',
        reason: 'DUPLICATE_ENTITY_ID',
        params: { entity: 'task', id },
        detail: `Duplicate task id "${id}".`,
      });
      continue;
    }

    const listId = item['listId'];
    const title = item['title'];
    const isCompleted = item['isCompleted'];
    const completedAtRaw = item['completedAt'];
    const note = item['note'];
    const dueDate = item['dueDate'];
    const dueTime = item['dueTime'];
    const reminderAtRaw = item['reminderAt'];
    const reminderFiredAtRaw = item['reminderFiredAt'];
    const position = item['position'];

    const validListId = isNullableString(listId);
    if (!validListId) {
      problems.push({
        path: `${path}.listId`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_REFERENCE_FIELD',
        params: { entity: 'task', id, field: 'listId' },
        detail: 'Task listId must be null or string.',
      });
    }
    const titleResult = typeof title === 'string' ? validateTaskTitle(title) : null;
    if (!titleResult || !titleResult.ok) {
      problems.push({
        path: `${path}.title`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_TITLE',
        params: { entity: 'task', id },
        detail: 'Task title must be 1 to 500 chars.',
      });
    }
    if (typeof isCompleted !== 'boolean') {
      problems.push({
        path: `${path}.isCompleted`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_BOOLEAN_FIELD',
        params: { entity: 'task', id, field: 'isCompleted' },
        detail: 'Task isCompleted must be boolean.',
      });
    }
    const completedAt =
      completedAtRaw === null ? null : normalizeIsoUtc(completedAtRaw);
    const validCompletedAt = completedAtRaw === null || completedAt !== null;
    if (!validCompletedAt) {
      problems.push({
        path: `${path}.completedAt`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_TIMESTAMP_FIELD',
        params: { entity: 'task', id, field: 'completedAt' },
        detail: 'Task completedAt must be null or ISO UTC.',
      });
    }

    const validCompletionInvariant =
      typeof isCompleted === 'boolean' &&
      validCompletedAt &&
      ((isCompleted && completedAt !== null) || (!isCompleted && completedAt === null));
    if (typeof isCompleted === 'boolean' && validCompletedAt && !validCompletionInvariant) {
      problems.push({
        path: `${path}.completedAt`,
        code: 'INVARIANT_VIOLATION',
        reason: 'INCONSISTENT_COMPLETION',
        params: { id },
        detail: `Task "${id}" completedAt must be set iff isCompleted is true.`,
      });
    }

    const validNote = typeof note === 'string' && validateTaskNote(note).ok;
    if (!validNote) {
      problems.push({
        path: `${path}.note`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_NOTE',
        params: { id },
        detail: 'Task note must be string up to 10,000 chars.',
      });
    }
    if (!isNullableString(dueDate)) {
      problems.push({
        path: `${path}.dueDate`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_DUE_DATE_TYPE',
        params: { id },
        detail: 'Task dueDate must be null or YYYY-MM-DD.',
      });
    }
    if (!isNullableString(dueTime)) {
      problems.push({
        path: `${path}.dueTime`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_DUE_TIME_TYPE',
        params: { id },
        detail: 'Task dueTime must be null or HH:mm.',
      });
    }
    const dueRes =
      isNullableString(dueDate) && isNullableString(dueTime)
        ? validateDueDateTime(dueDate, dueTime)
        : null;
    if (dueRes && !dueRes.ok) {
      problems.push({
        path: `${path}.dueDate`,
        code: 'INVARIANT_VIOLATION',
        reason: 'INVALID_DUE_DATE_TIME',
        params: { id, reason: dueRes.error },
        detail: `Invalid due date/time (${dueRes.error}).`,
      });
    }
    const reminderAt =
      reminderAtRaw === null ? null : normalizeIsoUtc(reminderAtRaw);
    const validReminderAt = reminderAtRaw === null || reminderAt !== null;
    if (!validReminderAt) {
      problems.push({
        path: `${path}.reminderAt`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_TIMESTAMP_FIELD',
        params: { entity: 'task', id, field: 'reminderAt' },
        detail: 'Task reminderAt must be null or ISO UTC.',
      });
    }
    const reminderFiredAt =
      reminderFiredAtRaw === null ? null : normalizeIsoUtc(reminderFiredAtRaw);
    const validReminderFiredAt =
      reminderFiredAtRaw === null || reminderFiredAt !== null;
    if (!validReminderFiredAt) {
      problems.push({
        path: `${path}.reminderFiredAt`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_TIMESTAMP_FIELD',
        params: { entity: 'task', id, field: 'reminderFiredAt' },
        detail: 'Task reminderFiredAt must be null or ISO UTC.',
      });
    }
    if (!isFiniteNumber(position)) {
      problems.push({
        path: `${path}.position`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_POSITION',
        params: { entity: 'task', id },
        detail: 'Task position must be a finite number.',
      });
    }
    const audit = validateSoftDeleteAuditFields(item, path, 'task', id, 'Task', problems);

    if (
      validListId &&
      titleResult?.ok &&
      validCompletionInvariant &&
      validNote &&
      dueRes?.ok &&
      validReminderAt &&
      validReminderFiredAt &&
      isFiniteNumber(position) &&
      audit
    ) {
      const task: Task = {
        id,
        listId,
        title: titleResult.value,
        isCompleted,
        completedAt,
        note,
        dueDate: dueRes.value.dueDate,
        dueTime: dueRes.value.dueTime,
        reminderAt,
        reminderFiredAt,
        position,
        ...audit,
      };
      tasks.push(task);
      taskById.set(id, task);
    }
  }

  return { tasks, taskById };
}
