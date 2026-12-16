import {
  CURRENT_SCHEMA_VERSION,
  validateGroupName,
  validateListName,
  validateStepTitle,
  type Group,
  type List,
  type Settings,
  type Step,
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
 * Per-entity record validation for settings, groups, lists, and steps.
 * Ref: PRODUCT.md FR-DAT-05, Appendix A.
 */

export function validateSettingsRecord(
  rawSettings: unknown,
  problems: BackupProblem[],
): Settings {
  if (!isPlainRecord(rawSettings)) {
    problems.push({
      path: '$.settings',
      code: 'INVALID_FIELD',
      reason: 'INVALID_SETTINGS',
      detail: 'settings must be an object.',
    });
    return { locale: 'en', theme: 'system', schemaVersion: CURRENT_SCHEMA_VERSION };
  }
  const locale = rawSettings['locale'];
  const theme = rawSettings['theme'];
  if (locale !== 'en' && locale !== 'id') {
    problems.push({
      path: '$.settings.locale',
      code: 'INVALID_FIELD',
      reason: 'INVALID_SETTINGS_LOCALE',
      detail: 'settings.locale must be "en" or "id".',
    });
  }
  if (theme !== 'light' && theme !== 'dark' && theme !== 'system') {
    problems.push({
      path: '$.settings.theme',
      code: 'INVALID_FIELD',
      reason: 'INVALID_SETTINGS_THEME',
      detail: 'settings.theme must be "light", "dark", or "system".',
    });
  }
  if ((locale === 'en' || locale === 'id') && (theme === 'light' || theme === 'dark' || theme === 'system')) {
    return { locale, theme, schemaVersion: CURRENT_SCHEMA_VERSION };
  }
  return { locale: 'en', theme: 'system', schemaVersion: CURRENT_SCHEMA_VERSION };
}

export function validateGroupRecords(
  rawGroups: readonly unknown[],
  problems: BackupProblem[],
): { readonly groups: Group[]; readonly groupById: Map<string, Group> } {
  const groups: Group[] = [];
  const groupById = new Map<string, Group>();

  for (let i = 0; i < rawGroups.length; i++) {
    const item = rawGroups[i];
    const path = `$.groups[${i}]`;
    if (!isPlainRecord(item)) {
      problems.push({
        path,
        code: 'INVALID_STRUCTURE',
        reason: 'ENTITY_NOT_OBJECT',
        params: { entity: 'group', index: i },
        detail: 'Group entry must be an object.',
      });
      continue;
    }
    const id = item['id'];
    if (typeof id !== 'string' || id.trim().length === 0) {
      problems.push({
        path: `${path}.id`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_ENTITY_ID',
        params: { entity: 'group', index: i },
        detail: 'Group id must be a non-empty string.',
      });
      continue;
    }
    if (groupById.has(id)) {
      problems.push({
        path: `${path}.id`,
        code: 'DUPLICATE_ID',
        reason: 'DUPLICATE_ENTITY_ID',
        params: { entity: 'group', id },
        detail: `Duplicate group id "${id}".`,
      });
      continue;
    }

    const name = item['name'];
    const position = item['position'];
    const nameResult = typeof name === 'string' ? validateGroupName(name) : null;
    if (!nameResult || !nameResult.ok) {
      problems.push({
        path: `${path}.name`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_CONTAINER_NAME',
        params: { entity: 'group', id },
        detail: 'Group name must be 1 to 100 chars.',
      });
    }
    if (!isFiniteNumber(position)) {
      problems.push({
        path: `${path}.position`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_POSITION',
        params: { entity: 'group', id },
        detail: 'Group position must be a finite number.',
      });
    }
    const audit = validateSoftDeleteAuditFields(item, path, 'group', id, 'Group', problems);

    if (nameResult?.ok && isFiniteNumber(position) && audit) {
      const group: Group = { id, name: nameResult.value, position, ...audit };
      groups.push(group);
      groupById.set(id, group);
    }
  }
  return { groups, groupById };
}

export function validateListRecords(
  rawLists: readonly unknown[],
  problems: BackupProblem[],
): { readonly lists: List[]; readonly listById: Map<string, List> } {
  const lists: List[] = [];
  const listById = new Map<string, List>();

  for (let i = 0; i < rawLists.length; i++) {
    const item = rawLists[i];
    const path = `$.lists[${i}]`;
    if (!isPlainRecord(item)) {
      problems.push({
        path,
        code: 'INVALID_STRUCTURE',
        reason: 'ENTITY_NOT_OBJECT',
        params: { entity: 'list', index: i },
        detail: 'List entry must be an object.',
      });
      continue;
    }
    const id = item['id'];
    if (typeof id !== 'string' || id.trim().length === 0) {
      problems.push({
        path: `${path}.id`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_ENTITY_ID',
        params: { entity: 'list', index: i },
        detail: 'List id must be a non-empty string.',
      });
      continue;
    }
    if (listById.has(id)) {
      problems.push({
        path: `${path}.id`,
        code: 'DUPLICATE_ID',
        reason: 'DUPLICATE_ENTITY_ID',
        params: { entity: 'list', id },
        detail: `Duplicate list id "${id}".`,
      });
      continue;
    }

    const groupId = item['groupId'];
    const name = item['name'];
    const position = item['position'];
    if (!isNullableString(groupId)) {
      problems.push({
        path: `${path}.groupId`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_REFERENCE_FIELD',
        params: { entity: 'list', id, field: 'groupId' },
        detail: 'List groupId must be null or string.',
      });
    }
    const nameResult = typeof name === 'string' ? validateListName(name) : null;
    if (!nameResult || !nameResult.ok) {
      problems.push({
        path: `${path}.name`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_CONTAINER_NAME',
        params: { entity: 'list', id },
        detail: 'List name must be 1 to 100 chars.',
      });
    }
    if (!isFiniteNumber(position)) {
      problems.push({
        path: `${path}.position`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_POSITION',
        params: { entity: 'list', id },
        detail: 'List position must be a finite number.',
      });
    }
    const audit = validateSoftDeleteAuditFields(item, path, 'list', id, 'List', problems);

    if (isNullableString(groupId) && nameResult?.ok && isFiniteNumber(position) && audit) {
      const list: List = { id, groupId, name: nameResult.value, position, ...audit };
      lists.push(list);
      listById.set(id, list);
    }
  }
  return { lists, listById };
}

export function validateStepRecords(
  rawSteps: readonly unknown[],
  problems: BackupProblem[],
): readonly Step[] {
  const steps: Step[] = [];
  const stepIds = new Set<string>();

  for (let i = 0; i < rawSteps.length; i++) {
    const item = rawSteps[i];
    const path = `$.steps[${i}]`;
    if (!isPlainRecord(item)) {
      problems.push({
        path,
        code: 'INVALID_STRUCTURE',
        reason: 'ENTITY_NOT_OBJECT',
        params: { entity: 'step', index: i },
        detail: 'Step entry must be an object.',
      });
      continue;
    }
    const id = item['id'];
    if (typeof id !== 'string' || id.trim().length === 0) {
      problems.push({
        path: `${path}.id`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_ENTITY_ID',
        params: { entity: 'step', index: i },
        detail: 'Step id must be a non-empty string.',
      });
      continue;
    }
    if (stepIds.has(id)) {
      problems.push({
        path: `${path}.id`,
        code: 'DUPLICATE_ID',
        reason: 'DUPLICATE_ENTITY_ID',
        params: { entity: 'step', id },
        detail: `Duplicate step id "${id}".`,
      });
      continue;
    }
    stepIds.add(id);

    const taskId = item['taskId'];
    const title = item['title'];
    const isCompleted = item['isCompleted'];
    const position = item['position'];
    const createdAtRaw = item['createdAt'];
    const updatedAtRaw = item['updatedAt'];

    const validTaskId = typeof taskId === 'string' && taskId.trim().length > 0;
    if (!validTaskId) {
      problems.push({
        path: `${path}.taskId`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_REFERENCE_FIELD',
        params: { entity: 'step', id, field: 'taskId' },
        detail: 'Step taskId must be a non-empty string.',
      });
    }
    const titleResult = typeof title === 'string' ? validateStepTitle(title) : null;
    if (!titleResult || !titleResult.ok) {
      problems.push({
        path: `${path}.title`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_TITLE',
        params: { entity: 'step', id },
        detail: 'Step title must be 1 to 500 chars.',
      });
    }
    if (typeof isCompleted !== 'boolean') {
      problems.push({
        path: `${path}.isCompleted`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_BOOLEAN_FIELD',
        params: { entity: 'step', id, field: 'isCompleted' },
        detail: 'Step isCompleted must be boolean.',
      });
    }
    if (!isFiniteNumber(position)) {
      problems.push({
        path: `${path}.position`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_POSITION',
        params: { entity: 'step', id },
        detail: 'Step position must be a finite number.',
      });
    }
    const createdAt = normalizeIsoUtc(createdAtRaw);
    if (createdAt === null) {
      problems.push({
        path: `${path}.createdAt`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_TIMESTAMP_FIELD',
        params: { entity: 'step', id, field: 'createdAt' },
        detail: 'Step createdAt must be ISO UTC.',
      });
    }
    const updatedAt = normalizeIsoUtc(updatedAtRaw);
    if (updatedAt === null) {
      problems.push({
        path: `${path}.updatedAt`,
        code: 'INVALID_FIELD',
        reason: 'INVALID_TIMESTAMP_FIELD',
        params: { entity: 'step', id, field: 'updatedAt' },
        detail: 'Step updatedAt must be ISO UTC.',
      });
    }

    if (
      validTaskId &&
      titleResult?.ok &&
      typeof isCompleted === 'boolean' &&
      isFiniteNumber(position) &&
      createdAt !== null &&
      updatedAt !== null
    ) {
      steps.push({ id, taskId, title: titleResult.value, isCompleted, position, createdAt, updatedAt });
    }
  }
  return steps;
}
