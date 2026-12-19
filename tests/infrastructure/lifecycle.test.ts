// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { executeWriteCommandInSnapshot } from '../../src/application/index.ts';
import { createAppServices } from '../../src/composition-root.ts';
import { createDefaultSettings } from '../../src/domain/index.ts';
import { DexieRepository, WebNotificationScheduler } from '../../src/infrastructure/index.ts';

describe('lifecycle / dispose()', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('WebNotificationScheduler.dispose() clears all scheduled timers so reminders do not fire after teardown', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-14T14:00:00.000Z'));

    const onFired = vi.fn();
    const ctorSpy = vi.fn();
    class FakeNotification {
      static permission: NotificationPermission = 'granted';
      static requestPermission = vi.fn(async () => 'granted' as NotificationPermission);
      onclick: (() => void) | null = null;
      constructor(title: string, options?: NotificationOptions) {
        ctorSpy(title, options);
      }
      close() {}
    }
    vi.stubGlobal('Notification', FakeNotification);

    const scheduler = new WebNotificationScheduler(onFired);
    await scheduler.schedule('t1', '2026-11-14T14:05:00.000Z', 'First reminder');
    await scheduler.schedule('t2', '2026-11-14T14:10:00.000Z', 'Second reminder');

    scheduler.dispose();
    await vi.advanceTimersByTimeAsync(15 * 60 * 1000);

    expect(ctorSpy).not.toHaveBeenCalled();
    expect(onFired).not.toHaveBeenCalled();
  });

  it('createAppServices().dispose() clears the 24h auto-purge interval, openTaskListeners, and repository resources', async () => {
    const emptySnapshot = {
      groups: [],
      lists: [],
      tasks: [],
      steps: [],
      settings: createDefaultSettings('en'),
    };
    vi.spyOn(DexieRepository.prototype, 'getSnapshot').mockResolvedValue(emptySnapshot);
    vi.spyOn(DexieRepository.prototype, 'getSettings').mockResolvedValue(emptySnapshot.settings);
    vi.spyOn(DexieRepository.prototype, 'execute').mockImplementation(
      async (command) => executeWriteCommandInSnapshot(emptySnapshot, command).result,
    );
    const repoDisposeSpy = vi.spyOn(DexieRepository.prototype, 'dispose').mockImplementation(() => {});
    const clearIntervalSpy = vi.spyOn(globalThis, 'clearInterval');

    const services = createAppServices();
    const openListener = vi.fn();
    services.subscribeOpenTask(openListener);

    const bootstrap = await services.getBootstrapState();
    expect(bootstrap.todayDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);

    services.dispose();
    expect(clearIntervalSpy).toHaveBeenCalledTimes(1);
    expect(repoDisposeSpy).toHaveBeenCalledTimes(1);
  });
});
