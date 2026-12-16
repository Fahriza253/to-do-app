import type {
  NotificationPermissionState,
  NotificationScheduler,
} from '../../application/index.ts';

/**
 * Web NotificationScheduler adapter.
 * Delivers notifications while the app/tab/PWA is alive; missed reminders fall back
 * to the Missed Reminders banner (FR-REM-06, NFR-REM).
 */
export class WebNotificationScheduler implements NotificationScheduler {
  private readonly timers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor(
    private readonly onFired?: (taskId: string) => void,
    private readonly onOpenTask?: (taskId: string) => void,
  ) {}

  async getPermission(): Promise<NotificationPermissionState> {
    if (typeof Notification === 'undefined') {
      return 'unsupported';
    }
    return Notification.permission;
  }

  async requestPermission(): Promise<NotificationPermissionState> {
    if (typeof Notification === 'undefined') {
      return 'unsupported';
    }
    try {
      return await Notification.requestPermission();
    } catch {
      return Notification.permission;
    }
  }

  async schedule(taskId: string, atIso: string, title: string): Promise<void> {
    await this.cancel(taskId);
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      return;
    }

    const delayMs = Date.parse(atIso) - Date.now();
    if (delayMs <= 0) {
      return;
    }

    // Clamp setTimeout to 32-bit signed int max (~24.8 days) to prevent immediate wrap-around.
    const MAX_TIMEOUT = 2_147_483_647;
    if (delayMs > MAX_TIMEOUT) {
      const timer = setTimeout(() => {
        void this.schedule(taskId, atIso, title);
      }, MAX_TIMEOUT);
      this.timers.set(taskId, timer);
      return;
    }

    const timer = setTimeout(() => {
      this.timers.delete(taskId);
      void this.deliverNotification(taskId, title);
    }, delayMs);

    this.timers.set(taskId, timer);
  }

  async cancel(taskId: string): Promise<void> {
    const existing = this.timers.get(taskId);
    if (existing !== undefined) {
      clearTimeout(existing);
      this.timers.delete(taskId);
    }
  }

  dispose(): void {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
  }

  private async deliverNotification(taskId: string, title: string): Promise<void> {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      return;
    }

    try {
      // Prefer Window Notification when available so clicking focuses the app and opens the task (FR-REM-05).
      const notif = new Notification(title, {
        tag: `todo-reminder-${taskId}`,
        icon: '/pwa-192x192.png',
      });
      notif.onclick = () => {
        if (typeof window !== 'undefined') {
          window.focus();
        }
        this.onOpenTask?.(taskId);
        notif.close();
      };
      this.onFired?.(taskId);
      return;
    } catch {
      // Mobile browsers (e.g., Android Chrome) forbid new Notification() directly and require ServiceWorkerRegistration.
    }

    try {
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) {
          await reg.showNotification(title, {
            tag: `todo-reminder-${taskId}`,
            data: { taskId },
            icon: '/pwa-192x192.png',
          });
          this.onFired?.(taskId);
        }
      }
    } catch {
      // Fallback handled by Missed Reminders banner when app is opened/focused (BR-15).
    }
  }
}
