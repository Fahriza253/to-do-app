import { describe, expect, it } from 'vitest';
import { createAppServicesFromPorts } from '../../src/application/index.ts';
import {
  FakeClock,
  FakeFileGateway,
  FakeIdGenerator,
  FakeNotificationScheduler,
  InMemoryRepository,
} from '../fakes/in-memory-ports.ts';

describe('application/createAppServicesFromPorts', () => {
  it('wires queries, mutations, and lifecycle consistently from injected ports', async () => {
    const repository = new InMemoryRepository();
    const clock = new FakeClock('2026-11-14T14:10:00.000Z', 'UTC');
    const idGenerator = new FakeIdGenerator();
    const notificationScheduler = new FakeNotificationScheduler();
    const fileGateway = new FakeFileGateway();
    const openListeners = new Set<(taskId: string) => void>();

    let disposedCustom = false;

    const services = createAppServicesFromPorts({
      repository,
      clock,
      idGenerator,
      notificationScheduler,
      fileGateway,
      subscribeOpenTask: (listener) => {
        openListeners.add(listener);
        return () => openListeners.delete(listener);
      },
      onDispose: () => {
        openListeners.clear();
        disposedCustom = true;
      },
    });

    const bootstrap = await services.getBootstrapState();
    expect(bootstrap.todayDate).toBe('2026-11-14');

    const createdList = await services.createList({ name: 'Inbox' });
    expect(createdList.ok).toBe(true);
    if (!createdList.ok) return;

    const createdTask = await services.createTask({
      title: 'Verify shared factory',
      context: { kind: 'list', listId: createdList.value.id },
    });
    expect(createdTask.ok).toBe(true);

    const listView = await services.getListView(createdList.value.id);
    expect(listView.incomplete.map((item) => item.task.title)).toEqual([
      'Verify shared factory',
    ]);

    const openSpy: string[] = [];
    services.subscribeOpenTask((taskId) => openSpy.push(taskId));
    for (const listener of openListeners) listener('t-1');
    expect(openSpy).toEqual(['t-1']);

    services.dispose();
    expect(disposedCustom).toBe(true);
    expect(openListeners.size).toBe(0);
  });
});
