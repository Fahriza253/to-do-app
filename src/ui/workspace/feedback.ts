/**
 * Structured feedback descriptors emitted by WorkspaceSession and translated
 * at presentation boundaries without coupling workspace state to UI i18n strings.
 */
export type FeedbackDescriptor =
  | { readonly key: 'snackbar.exported' }
  | { readonly key: 'snackbar.exportFailed' }
  | { readonly key: 'snackbar.importedReplace' }
  | { readonly key: 'snackbar.importedMerge' }
  | { readonly key: 'snackbar.restored' }
  | { readonly key: 'snackbar.restoreDetachedTask' }
  | { readonly key: 'snackbar.restoreDetachedList' }
  | { readonly key: 'snackbar.trashEmptied' }
  | { readonly key: 'snackbar.groupDeletedEmpty' }
  | { readonly key: 'snackbar.groupDeletedListsOnly'; readonly affectedListCount: number }
  | {
      readonly key: 'snackbar.groupDeletedWithChildren';
      readonly affectedListCount: number;
      readonly affectedTaskCount: number;
    }
  | { readonly key: 'snackbar.listDeletedEmpty' }
  | { readonly key: 'snackbar.listDeletedWithTasks'; readonly affectedTaskCount: number }
  | { readonly key: 'snackbar.taskDeleted' }
  | { readonly key: 'snackbar.stepDeleted' }
  | { readonly key: 'snackbar.promotedToTask' }
  | {
      readonly key: 'nav.movedTo';
      readonly targetName: string | null;
      readonly fallbackKey: 'movePicker.noGroup' | 'movePicker.noList';
    }
  | { readonly key: 'nav.groupedLists'; readonly name: string };

export interface WorkspaceSnackbar {
  readonly id: string;
  readonly feedback: FeedbackDescriptor;
  readonly onUndo?: () => Promise<void>;
}

export interface WorkspaceAnnouncement {
  readonly id: number;
  readonly feedback: FeedbackDescriptor;
}
