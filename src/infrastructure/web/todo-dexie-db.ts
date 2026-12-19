import Dexie, { type Table } from 'dexie';
import type { Group, List, Settings, Step, Task } from '../../domain/index.ts';

/**
 * Dexie.js database schema matching the existing raw IndexedDB v1 layout.
 * Ref: .scratch/dexie-migration/spec.md, PRODUCT.md NFR-DATA-01 to NFR-DATA-04.
 */

export const DB_NAME = 'todo-app-db';
export const DB_VERSION = 1;
export const SETTINGS_KEY = 'app-settings';
export const SYNC_CHANNEL_NAME = 'todo-app-sync';

export interface StoredSettingsRecord extends Settings {
  readonly key: string;
}

export class TodoDexieDb extends Dexie {
  groups!: Table<Group, string>;
  lists!: Table<List, string>;
  tasks!: Table<Task, string>;
  steps!: Table<Step, string>;
  settings!: Table<StoredSettingsRecord, string>;

  constructor(name: string = DB_NAME) {
    super(name);

    this.version(DB_VERSION).stores({
      groups: 'id, deletedAt',
      lists: 'id, groupId, deletedAt',
      tasks: 'id, listId, deletedAt',
      steps: 'id, taskId',
      settings: 'key',
    });
  }
}
