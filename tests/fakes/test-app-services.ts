import {
  createAppServicesFromPorts,
  type AppServices,
  type AppSnapshot,
  type Repository,
} from '../../src/application/index.ts';
import {
  FakeClock,
  FakeFileGateway,
  FakeIdGenerator,
  FakeNotificationScheduler,
  InMemoryRepository,
} from './in-memory-ports.ts';

export function createTestServices(
  initial?: Partial<AppSnapshot>,
  options?: {
    readonly initialIso?: string;
    readonly timeZone?: string;
    readonly repository?: Repository;
  },
): {
  readonly services: AppServices;
  readonly repository: Repository;
  readonly clock: FakeClock;
  readonly notificationScheduler: FakeNotificationScheduler;
  readonly fileGateway: FakeFileGateway;
  readonly triggerOpenTask: (taskId: string) => void;
} {
  const repository = options?.repository ?? new InMemoryRepository(initial);
  const clock = new FakeClock(
    options?.initialIso ?? '2026-11-14T14:10:00.000Z',
    options?.timeZone ?? 'UTC',
  );
  const idGenerator = new FakeIdGenerator();
  const notificationScheduler = new FakeNotificationScheduler();
  const fileGateway = new FakeFileGateway();
  const openTaskListeners = new Set<(taskId: string) => void>();

  const services = createAppServicesFromPorts({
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
      openTaskListeners.clear();
    },
  });

  return {
    services,
    repository,
    clock,
    notificationScheduler,
    fileGateway,
    triggerOpenTask: (taskId: string) => {
      for (const listener of openTaskListeners) {
        listener(taskId);
      }
    },
  };
}
