/**
 * Local notification scheduler port.
 * Ref: PRODUCT.md Section 10.3, FR-REM-05 to FR-REM-08.
 */
export type NotificationPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export interface NotificationScheduler {
  schedule(taskId: string, atIso: string, title: string): Promise<void>;
  cancel(taskId: string): Promise<void>;
  getPermission(): Promise<NotificationPermissionState>;
  requestPermission(): Promise<NotificationPermissionState>;
}
