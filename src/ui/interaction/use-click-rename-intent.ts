import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

export const DEFAULT_CLICK_RENAME_INTENT_DELAY_MS = 220;

export type ActivationIntentState<TTargetId extends string = string> =
  | { readonly status: 'idle' }
  | { readonly status: 'pending-primary'; readonly targetId: TTargetId }
  | { readonly status: 'rename'; readonly targetId: TTargetId };

export interface ClickRenameIntentControllerOptions<TTargetId extends string = string> {
  readonly delayMs?: number;
  readonly onPrimaryAction: (targetId: TTargetId) => void;
  readonly onRenameIntent: (targetId: TTargetId) => void;
  readonly onStateChange?: (state: ActivationIntentState<TTargetId>) => void;
}

export interface ClickRenameIntentController<TTargetId extends string = string> {
  getState: () => ActivationIntentState<TTargetId>;
  handlePointerDown: (targetId: TTargetId, pointerType: string) => void;
  handleClick: (targetId: TTargetId, detail: number) => void;
  handleDoubleClick: (targetId: TTargetId) => void;
  handleKeyDown: (targetId: TTargetId, key: string) => boolean;
  enterRename: (targetId: TTargetId) => void;
  clearIntent: (targetId?: TTargetId) => void;
  dispose: () => void;
}

function statesEqual<TTargetId extends string>(
  a: ActivationIntentState<TTargetId>,
  b: ActivationIntentState<TTargetId>,
): boolean {
  if (a.status !== b.status) return false;
  if (a.status === 'idle' || b.status === 'idle') return true;
  return a.targetId === b.targetId;
}

/**
 * Pure intent-disambiguation controller separating single-click primary activation
 * from double-click / F2 inline-rename intent (ADR-024).
 */
export function createClickRenameIntentController<TTargetId extends string = string>(
  options: ClickRenameIntentControllerOptions<TTargetId>,
): ClickRenameIntentController<TTargetId> {
  const delayMs = options.delayMs ?? DEFAULT_CLICK_RENAME_INTENT_DELAY_MS;
  let state: ActivationIntentState<TTargetId> = { status: 'idle' };
  let pendingTimer: ReturnType<typeof setTimeout> | null = null;
  let lastPointer: { readonly targetId: TTargetId; readonly pointerType: string } | null = null;

  const setState = (next: ActivationIntentState<TTargetId>) => {
    if (statesEqual(state, next)) return;
    state = next;
    options.onStateChange?.(state);
  };

  const cancelPendingTimer = () => {
    if (pendingTimer !== null) {
      clearTimeout(pendingTimer);
      pendingTimer = null;
    }
  };

  const handlePointerDown = (targetId: TTargetId, pointerType: string) => {
    lastPointer = { targetId, pointerType };
  };

  const handleClick = (targetId: TTargetId, detail: number) => {
    const isTouch =
      lastPointer !== null &&
      lastPointer.targetId === targetId &&
      lastPointer.pointerType === 'touch';

    if (detail === 0 || isTouch) {
      if (detail === 0) {
        lastPointer = null;
      }
      cancelPendingTimer();
      setState({ status: 'idle' });
      options.onPrimaryAction(targetId);
      return;
    }

    if (detail >= 2) {
      cancelPendingTimer();
      if (state.status === 'pending-primary') {
        setState({ status: 'idle' });
      }
      return;
    }

    cancelPendingTimer();
    setState({ status: 'pending-primary', targetId });
    pendingTimer = setTimeout(() => {
      pendingTimer = null;
      if (state.status === 'pending-primary' && state.targetId === targetId) {
        setState({ status: 'idle' });
        options.onPrimaryAction(targetId);
      }
    }, delayMs);
  };

  const handleDoubleClick = (targetId: TTargetId) => {
    const isTouch =
      lastPointer !== null &&
      lastPointer.targetId === targetId &&
      lastPointer.pointerType === 'touch';
    if (isTouch) {
      lastPointer = null;
      return;
    }
    cancelPendingTimer();
    setState({ status: 'rename', targetId });
    options.onRenameIntent(targetId);
  };

  const handleKeyDown = (targetId: TTargetId, key: string): boolean => {
    if (key !== 'F2') return false;
    lastPointer = null;
    cancelPendingTimer();
    setState({ status: 'rename', targetId });
    options.onRenameIntent(targetId);
    return true;
  };

  const enterRename = (targetId: TTargetId) => {
    cancelPendingTimer();
    setState({ status: 'rename', targetId });
  };

  const clearIntent = (targetId?: TTargetId) => {
    if (targetId !== undefined && (!('targetId' in state) || state.targetId !== targetId)) {
      return;
    }
    cancelPendingTimer();
    setState({ status: 'idle' });
  };

  const dispose = () => {
    cancelPendingTimer();
  };

  return {
    getState: () => state,
    handlePointerDown,
    handleClick,
    handleDoubleClick,
    handleKeyDown,
    enterRename,
    clearIntent,
    dispose,
  };
}

export interface ClickRenameTriggerProps {
  readonly onPointerDown: (e: React.PointerEvent<HTMLElement>) => void;
  readonly onClick: (e: React.MouseEvent<HTMLElement>) => void;
  readonly onDoubleClick: (e: React.MouseEvent<HTMLElement>) => void;
  readonly onKeyDown: (e: React.KeyboardEvent<HTMLElement>) => void;
}

/**
 * Reusable React hook binding click-vs-double-click/F2 activation intent
 * to interactive triggers across lists, groups, headings, or rows.
 */
export function useClickRenameIntent<TTargetId extends string = string>({
  delayMs = DEFAULT_CLICK_RENAME_INTENT_DELAY_MS,
  onPrimaryAction,
  onRenameIntent,
}: {
  readonly delayMs?: number;
  readonly onPrimaryAction: (targetId: TTargetId) => void;
  readonly onRenameIntent: (targetId: TTargetId) => void;
}) {
  const [intentState, setIntentState] = useState<ActivationIntentState<TTargetId>>({
    status: 'idle',
  });

  const primaryRef = useRef(onPrimaryAction);
  const renameRef = useRef(onRenameIntent);
  useEffect(() => {
    primaryRef.current = onPrimaryAction;
    renameRef.current = onRenameIntent;
  }, [onPrimaryAction, onRenameIntent]);

  const [controller] = useState<ClickRenameIntentController<TTargetId>>(() =>
    createClickRenameIntentController<TTargetId>({
      delayMs,
      onPrimaryAction: (targetId) => primaryRef.current(targetId),
      onRenameIntent: (targetId) => renameRef.current(targetId),
      onStateChange: setIntentState,
    }),
  );

  useEffect(() => {
    return () => {
      controller.dispose();
    };
  }, [controller]);

  const enterRename = useCallback(
    (targetId: TTargetId) => {
      controller.enterRename(targetId);
    },
    [controller],
  );

  const clearIntent = useCallback(
    (targetId?: TTargetId) => {
      controller.clearIntent(targetId);
    },
    [controller],
  );

  const getTriggerProps = useCallback(
    (targetId: TTargetId): ClickRenameTriggerProps => ({
      onPointerDown: (e) => {
        controller.handlePointerDown(targetId, e.pointerType || 'mouse');
      },
      onClick: (e) => {
        controller.handleClick(targetId, e.detail);
      },
      onDoubleClick: (e) => {
        e.stopPropagation();
        controller.handleDoubleClick(targetId);
      },
      onKeyDown: (e) => {
        if (controller.handleKeyDown(targetId, e.key)) {
          e.preventDefault();
        }
      },
    }),
    [controller],
  );

  const isPendingPrimary = useCallback(
    (targetId: TTargetId) =>
      intentState.status === 'pending-primary' && intentState.targetId === targetId,
    [intentState],
  );

  const isRenamingTarget = useCallback(
    (targetId: TTargetId) =>
      intentState.status === 'rename' && intentState.targetId === targetId,
    [intentState],
  );

  return {
    intentState,
    isPendingPrimary,
    isRenamingTarget,
    getTriggerProps,
    enterRename,
    clearIntent,
  };
}
