import {
  canScheduleReminder,
  createExportPayload,
  err,
  mergeBackupData,
  ok,
  validateAndMigrateBackup,
  type Result,
  type Task,
} from '../../domain/index.ts';
import type { AppError } from '../errors.ts';
import type {
  Clock,
  FileGateway,
  NotificationScheduler,
  Repository,
} from '../ports/index.ts';

/**
 * Export and Import backup use cases.
 * Ref: PRODUCT.md FR-DAT-01 to FR-DAT-06, Appendix A, AC-12, ADR-025.
 */

export async function exportBackup(deps: {
  readonly repository: Repository;
  readonly clock: Clock;
  readonly fileGateway: FileGateway;
}): Promise<Result<string | null, AppError>> {
  try {
    const snapshot = await deps.repository.getSnapshot();
    const now = deps.clock.now();
    const localDate = deps.clock.todayDate();
    const filename = `todo-backup-${localDate}.json`;

    const payload = createExportPayload(snapshot, now);
    const json = JSON.stringify(payload, null, 2);

    const writeResult = await deps.fileGateway.saveTextFile(
      filename,
      json,
      'application/json',
    );
    if (writeResult.status === 'cancelled') {
      return ok(null);
    }
    if (writeResult.status === 'write_error') {
      return err({ code: 'EXPORT_FAILED' });
    }
    return ok(filename);
  } catch {
    return err({ code: 'EXPORT_FAILED' });
  }
}

type AtomicImportOutcome =
  | { readonly ok: false; readonly error: AppError }
  | {
      readonly ok: true;
      readonly importedTaskCount: number;
      readonly previousTaskIds: readonly string[];
      readonly nextTasks: readonly Task[];
    };

export async function importBackupFromJson(
  deps: {
    readonly repository: Repository;
    readonly clock: Clock;
    readonly notificationScheduler: NotificationScheduler;
  },
  input: {
    readonly rawJson: string;
    readonly mode: 'merge' | 'replace';
  },
): Promise<Result<{ readonly importedTaskCount: number }, AppError>> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(input.rawJson);
  } catch {
    return err({ code: 'INVALID_JSON' });
  }

  let outcome: AtomicImportOutcome;
  try {
    outcome = await deps.repository.atomicTransform<AtomicImportOutcome>((existing) => {
      const validation = validateAndMigrateBackup(parsed, existing, input.mode);
      if (!validation.ok) {
        const newer = validation.error.find((p) => p.code === 'NEWER_SCHEMA_VERSION');
        const error: AppError = newer
          ? { code: 'NEWER_SCHEMA_VERSION' }
          : { code: 'BACKUP_VALIDATION_FAILED', problems: validation.error };
        return {
          commit: false,
          result: { ok: false, error },
        };
      }

      const nextSnapshot =
        input.mode === 'replace'
          ? validation.value
          : mergeBackupData(existing, validation.value);

      return {
        commit: true,
        snapshot: nextSnapshot,
        result: {
          ok: true,
          importedTaskCount: validation.value.tasks.length,
          previousTaskIds: existing.tasks.map((t) => t.id),
          nextTasks: nextSnapshot.tasks,
        },
      };
    });
  } catch {
    return err({ code: 'IMPORT_FAILED' });
  }

  if (!outcome.ok) {
    return err(outcome.error);
  }

  // Reconcile scheduled notifications best-effort after atomic commit (ADR-025).
  try {
    const now = deps.clock.now();
    const permission = await deps.notificationScheduler.getPermission();
    const nextTaskIds = new Set(outcome.nextTasks.map((task) => task.id));
    const removedTaskIds = Array.from(new Set(outcome.previousTaskIds)).filter(
      (id) => !nextTaskIds.has(id),
    );
    const reconcileTask = async (task: Task): Promise<void> => {
      if (permission === 'granted' && canScheduleReminder(task, now) && task.reminderAt !== null) {
        await deps.notificationScheduler.schedule(task.id, task.reminderAt, task.title);
      } else {
        await deps.notificationScheduler.cancel(task.id);
      }
    };
    const cancelRemoved = async (removedId: string): Promise<void> => {
      await deps.notificationScheduler.cancel(removedId);
    };

    await Promise.allSettled([
      ...outcome.nextTasks.map((task) => reconcileTask(task)),
      ...removedTaskIds.map((removedId) => cancelRemoved(removedId)),
    ]);
  } catch {
    // Best-effort notification reconciliation; database state is already committed.
  }

  return ok({ importedTaskCount: outcome.importedTaskCount });
}
