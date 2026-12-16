import {
  createAppServicesFromPorts,
  markReminderFired,
  runAutoPurge,
  type AppServices,
} from './application/index.ts';
import {
  BrowserFileGateway,
  IndexedDBRepository,
  SystemClock,
  UlidGenerator,
  WebNotificationScheduler,
} from './infrastructure/index.ts';

/**
 * Composition root: wires infrastructure adapters into application ports
 * and exposes an async, IPC-ready AppServices interface to the UI layer.
 * Ref: PRODUCT.md Section 10.2.
 */
export function createAppServices(): AppServices {
  const repository = new IndexedDBRepository();
  const clock = new SystemClock();
  const idGenerator = new UlidGenerator();
  const fileGateway = new BrowserFileGateway();

  const openTaskListeners = new Set<(taskId: string) => void>();

  const notificationScheduler = new WebNotificationScheduler(
    (taskId) => {
      void markReminderFired({ repository, clock }, { taskIds: [taskId] }).catch(
        () => undefined,
      );
    },
    (taskId) => {
      for (const listener of openTaskListeners) {
        listener(taskId);
      }
    },
  );

  // BR-05: Auto-purge expired Trash entries (>30 days) on startup and every 24h.
  const triggerAutoPurge = () => {
    void runAutoPurge({ repository, clock, notificationScheduler }).catch(
      () => undefined,
    );
  };
  triggerAutoPurge();
  const autoPurgeTimerId = setInterval(triggerAutoPurge, 24 * 60 * 60 * 1000);

  return createAppServicesFromPorts({
    repository,
    clock,
    idGenerator,
    notificationScheduler,
    fileGateway,
    subscribeOpenTask: (listener) => {
      openTaskListeners.add(listener);
      return () => openTaskListeners.delete(listener);
    },
    onDispose: () => {
      clearInterval(autoPurgeTimerId);
      openTaskListeners.clear();
      notificationScheduler.dispose();
    },
  });
}
