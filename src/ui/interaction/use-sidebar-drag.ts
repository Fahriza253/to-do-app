import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  resolveSidebarPointerDropTarget,
  type DragPayload,
  type DropPlacement,
  type SidebarDropRowRect,
  type SidebarDropTarget,
} from '../workspace/drag-and-drop.ts';

const DRAG_ACTIVATION_THRESHOLD_PX = 5;
const AUTO_EXPAND_DELAY_MS = 450;
const AUTO_SCROLL_EDGE_PX = 36;
const AUTO_SCROLL_MAX_STEP_PX = 10;

export type SidebarDragSourceItem =
  | {
      readonly kind: 'group';
      readonly id: string;
      readonly label: string;
      readonly rootIndex: number;
      readonly childCount: number;
    }
  | {
      readonly kind: 'list';
      readonly id: string;
      readonly label: string;
      readonly count: number;
      readonly groupId: string | null;
      readonly rootIndex?: number;
      readonly childIndex?: number;
      readonly isSelected: boolean;
    };

export interface ActiveSidebarDrag {
  readonly item: SidebarDragSourceItem;
  readonly payload: DragPayload;
  readonly width: number;
  readonly height: number;
  readonly initialX: number;
  readonly initialY: number;
}

export interface SidebarDropPreview {
  readonly target: SidebarDropTarget;
  readonly highlightKey: string;
  readonly placement: DropPlacement;
  readonly isInvalid: boolean;
}

interface PendingDragSession {
  readonly pointerId: number;
  readonly item: SidebarDragSourceItem;
  readonly startX: number;
  readonly startY: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly width: number;
  readonly height: number;
  readonly rowLeft: number;
  readonly rowTop: number;
}

function toDragPayload(item: SidebarDragSourceItem): DragPayload {
  if (item.kind === 'group') {
    return { kind: 'group', id: item.id, rootIndex: item.rootIndex };
  }
  return {
    kind: 'list',
    id: item.id,
    groupId: item.groupId,
    rootIndex: item.rootIndex,
    childIndex: item.childIndex,
  };
}

function arePreviewsEqual(
  a: SidebarDropPreview | null,
  b: SidebarDropPreview | null,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.highlightKey === b.highlightKey &&
    a.placement === b.placement &&
    a.isInvalid === b.isInvalid &&
    a.target.kind === b.target.kind
  );
}

function collectRowRects(container: HTMLElement): SidebarDropRowRect[] {
  const nodes = container.querySelectorAll<HTMLElement>('[data-sidebar-drop-row]');
  const rows: SidebarDropRowRect[] = [];
  for (const el of nodes) {
    const kind = el.dataset.sidebarDropKind as
      | 'root-list'
      | 'group'
      | 'child-list'
      | undefined;
    const id = el.dataset.sidebarDropId;
    if (!kind || !id) continue;
    const rect = el.getBoundingClientRect();
    if (rect.height === 0) continue;
    const rootIndex = Number(el.dataset.sidebarRootIndex ?? '0');
    const childIndexRaw = el.dataset.sidebarChildIndex;
    rows.push({
      kind,
      id,
      groupId: el.dataset.sidebarGroupId || null,
      rootIndex,
      childIndex: childIndexRaw !== undefined ? Number(childIndexRaw) : undefined,
      expanded: el.dataset.sidebarExpanded === 'true',
      top: rect.top,
      bottom: rect.bottom,
    });
  }
  return rows;
}

export function useSidebarDrag({
  scrollContainerRef,
  rootLength,
  onCommitDrop,
  onExpandGroup,
  onDragActivate,
  onDraggingPayloadChange,
}: {
  readonly scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  readonly rootLength: number;
  readonly onCommitDrop: (payload: DragPayload, target: SidebarDropTarget) => void;
  readonly onExpandGroup: (groupId: string) => void;
  readonly onDragActivate?: () => void;
  readonly onDraggingPayloadChange?: (payload: DragPayload | null) => void;
}) {
  const [activeDrag, setActiveDrag] = useState<ActiveSidebarDrag | null>(null);
  const [dropPreview, setDropPreview] = useState<SidebarDropPreview | null>(null);

  const overlayRef = useRef<HTMLDivElement | null>(null);
  const pendingRef = useRef<PendingDragSession | null>(null);
  const activeRef = useRef<ActiveSidebarDrag | null>(null);
  const previewRef = useRef<SidebarDropPreview | null>(null);
  const suppressNextClickRef = useRef(false);
  const suppressClearTimerRef = useRef<number | null>(null);
  const lastPointerRef = useRef<{ readonly x: number; readonly y: number }>({
    x: 0,
    y: 0,
  });
  const dragOffsetRef = useRef<{ readonly x: number; readonly y: number }>({
    x: 0,
    y: 0,
  });
  const autoExpandTimerRef = useRef<{
    groupId: string;
    timerId: number;
  } | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const rootLengthRef = useRef(rootLength);
  rootLengthRef.current = rootLength;

  const onCommitDropRef = useRef(onCommitDrop);
  onCommitDropRef.current = onCommitDrop;
  const onExpandGroupRef = useRef(onExpandGroup);
  onExpandGroupRef.current = onExpandGroup;
  const onDragActivateRef = useRef(onDragActivate);
  onDragActivateRef.current = onDragActivate;
  const onPayloadChangeRef = useRef(onDraggingPayloadChange);
  onPayloadChangeRef.current = onDraggingPayloadChange;

  const clearAutoExpandTimer = useCallback(() => {
    if (autoExpandTimerRef.current !== null) {
      window.clearTimeout(autoExpandTimerRef.current.timerId);
      autoExpandTimerRef.current = null;
    }
  }, []);

  const stopAutoScroll = useCallback(() => {
    if (scrollRafRef.current !== null) {
      window.cancelAnimationFrame(scrollRafRef.current);
      scrollRafRef.current = null;
    }
  }, []);

  const updatePreviewState = useCallback((next: SidebarDropPreview | null) => {
    if (arePreviewsEqual(previewRef.current, next)) return;
    previewRef.current = next;
    setDropPreview(next);
  }, []);

  const resetSession = useCallback(() => {
    pendingRef.current = null;
    activeRef.current = null;
    previewRef.current = null;
    clearAutoExpandTimer();
    stopAutoScroll();
    document.body.style.userSelect = '';
    document.body.style.cursor = '';
    setActiveDrag(null);
    setDropPreview(null);
    onPayloadChangeRef.current?.(null);
    if (suppressNextClickRef.current) {
      if (suppressClearTimerRef.current !== null) {
        window.clearTimeout(suppressClearTimerRef.current);
      }
      suppressClearTimerRef.current = window.setTimeout(() => {
        suppressNextClickRef.current = false;
        suppressClearTimerRef.current = null;
      }, 0);
    }
  }, [clearAutoExpandTimer, stopAutoScroll]);

  const applyOverlayTransform = useCallback((clientX: number, clientY: number) => {
    const el = overlayRef.current;
    if (!el) return;
    const x = clientX - dragOffsetRef.current.x;
    const y = clientY - dragOffsetRef.current.y;
    el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }, []);

  useEffect(() => {
    if (activeDrag) {
      applyOverlayTransform(lastPointerRef.current.x, lastPointerRef.current.y);
    }
  }, [activeDrag, applyOverlayTransform]);

  const evaluateDropAtPointer = useCallback(
    (clientX: number, clientY: number) => {
      const active = activeRef.current;
      const container = scrollContainerRef.current;
      if (!active || !container) {
        updatePreviewState(null);
        return;
      }

      const containerRect = container.getBoundingClientRect();
      const insideBounds =
        clientX >= containerRect.left - 24 &&
        clientX <= containerRect.right + 24 &&
        clientY >= containerRect.top - 16 &&
        clientY <= containerRect.bottom + 16;

      if (!insideBounds) {
        clearAutoExpandTimer();
        document.body.style.cursor = 'grabbing';
        updatePreviewState(null);
        return;
      }

      const rows = collectRowRects(container);
      const resolved = resolveSidebarPointerDropTarget({
        clientY,
        rows,
        rootLength: rootLengthRef.current,
        dragging: active.payload,
      });

      document.body.style.cursor = resolved?.isInvalid ? 'not-allowed' : 'grabbing';

      // Auto-expand collapsed group when hovering inside it while dragging a list
      if (
        resolved &&
        !resolved.isInvalid &&
        resolved.target.kind === 'group' &&
        resolved.placement === 'inside' &&
        active.payload.kind === 'list'
      ) {
        const targetGroupId = resolved.target.groupId;
        const hoveredGroupRow = rows.find(
          (r) => r.kind === 'group' && r.id === targetGroupId,
        );
        if (hoveredGroupRow && !hoveredGroupRow.expanded) {
          if (autoExpandTimerRef.current?.groupId !== targetGroupId) {
            clearAutoExpandTimer();
            const timerId = window.setTimeout(() => {
              autoExpandTimerRef.current = null;
              onExpandGroupRef.current(targetGroupId);
            }, AUTO_EXPAND_DELAY_MS);
            autoExpandTimerRef.current = { groupId: targetGroupId, timerId };
          }
        } else {
          clearAutoExpandTimer();
        }
      } else {
        clearAutoExpandTimer();
      }

      updatePreviewState(resolved);
    },
    [scrollContainerRef, clearAutoExpandTimer, updatePreviewState],
  );

  const ensureAutoScrollLoop = useCallback(() => {
    if (scrollRafRef.current !== null) return;

    const tick = () => {
      const active = activeRef.current;
      const container = scrollContainerRef.current;
      if (!active || !container) {
        scrollRafRef.current = null;
        return;
      }

      const rect = container.getBoundingClientRect();
      const { x, y } = lastPointerRef.current;
      let delta = 0;

      if (y >= rect.top && y < rect.top + AUTO_SCROLL_EDGE_PX) {
        const ratio = 1 - (y - rect.top) / AUTO_SCROLL_EDGE_PX;
        delta = -Math.ceil(ratio * AUTO_SCROLL_MAX_STEP_PX);
      } else if (y <= rect.bottom && y > rect.bottom - AUTO_SCROLL_EDGE_PX) {
        const ratio = 1 - (rect.bottom - y) / AUTO_SCROLL_EDGE_PX;
        delta = Math.ceil(ratio * AUTO_SCROLL_MAX_STEP_PX);
      }

      if (delta !== 0 && container.scrollHeight > container.clientHeight) {
        const prevTop = container.scrollTop;
        container.scrollTop += delta;
        if (container.scrollTop !== prevTop) {
          evaluateDropAtPointer(x, y);
        }
        scrollRafRef.current = window.requestAnimationFrame(tick);
      } else {
        scrollRafRef.current = null;
      }
    };

    scrollRafRef.current = window.requestAnimationFrame(tick);
  }, [scrollContainerRef, evaluateDropAtPointer]);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const pending = pendingRef.current;
      if (!pending || e.pointerId !== pending.pointerId) return;

      lastPointerRef.current = { x: e.clientX, y: e.clientY };

      if (!activeRef.current) {
        const dx = e.clientX - pending.startX;
        const dy = e.clientY - pending.startY;
        if (Math.hypot(dx, dy) < DRAG_ACTIVATION_THRESHOLD_PX) return;

        suppressNextClickRef.current = true;
        if (suppressClearTimerRef.current !== null) {
          window.clearTimeout(suppressClearTimerRef.current);
          suppressClearTimerRef.current = null;
        }
        onDragActivateRef.current?.();

        const payload = toDragPayload(pending.item);
        const initialX = e.clientX - pending.offsetX;
        const initialY = e.clientY - pending.offsetY;
        const nextActive: ActiveSidebarDrag = {
          item: pending.item,
          payload,
          width: pending.width,
          height: pending.height,
          initialX,
          initialY,
        };
        dragOffsetRef.current = { x: pending.offsetX, y: pending.offsetY };
        activeRef.current = nextActive;
        document.body.style.userSelect = 'none';
        document.body.style.cursor = 'grabbing';
        setActiveDrag(nextActive);
        onPayloadChangeRef.current?.(payload);
        evaluateDropAtPointer(e.clientX, e.clientY);
        return;
      }

      applyOverlayTransform(e.clientX, e.clientY);
      evaluateDropAtPointer(e.clientX, e.clientY);
      ensureAutoScrollLoop();
    };

    const finishPointer = (e: PointerEvent, commit: boolean) => {
      const pending = pendingRef.current;
      if (!pending || e.pointerId !== pending.pointerId) return;

      const active = activeRef.current;
      const preview = previewRef.current;
      resetSession();

      if (commit && active && preview && !preview.isInvalid) {
        onCommitDropRef.current(active.payload, preview.target);
      }
    };

    const onPointerUp = (e: PointerEvent) => finishPointer(e, true);
    const onPointerCancel = (e: PointerEvent) => finishPointer(e, false);
    const onClickCapture = (e: MouseEvent) => {
      if (!suppressNextClickRef.current) return;
      suppressNextClickRef.current = false;
      if (suppressClearTimerRef.current !== null) {
        window.clearTimeout(suppressClearTimerRef.current);
        suppressClearTimerRef.current = null;
      }
      e.preventDefault();
      e.stopPropagation();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && (activeRef.current || pendingRef.current)) {
        e.preventDefault();
        e.stopPropagation();
        resetSession();
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('click', onClickCapture, true);
    window.addEventListener('keydown', onKeyDown, true);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('click', onClickCapture, true);
      window.removeEventListener('keydown', onKeyDown, true);
      if (suppressClearTimerRef.current !== null) {
        window.clearTimeout(suppressClearTimerRef.current);
        suppressClearTimerRef.current = null;
      }
      resetSession();
    };
  }, [applyOverlayTransform, ensureAutoScrollLoop, evaluateDropAtPointer, resetSession]);

  const beginRowPointerDown = useCallback(
    (
      e: React.PointerEvent<HTMLElement>,
      item: SidebarDragSourceItem,
      options?: { readonly fromHandle?: boolean },
    ) => {
      if (e.button !== 0 && e.pointerType !== 'touch') return;
      if (pendingRef.current !== null) return;

      const targetEl = e.target as HTMLElement | null;
      if (!options?.fromHandle && targetEl?.closest('[data-no-drag="true"]')) {
        return;
      }
      // On touch devices, only initiate drag from the dedicated handle so vertical scroll stays natural.
      if (e.pointerType === 'touch' && !options?.fromHandle) {
        return;
      }

      const rowEl = e.currentTarget.closest<HTMLElement>('[data-sidebar-drop-row]');
      const rect = (rowEl ?? e.currentTarget).getBoundingClientRect();
      const offsetX = e.clientX - rect.left;
      const offsetY = e.clientY - rect.top;

      pendingRef.current = {
        pointerId: e.pointerId,
        item,
        startX: e.clientX,
        startY: e.clientY,
        offsetX,
        offsetY,
        width: rect.width,
        height: rect.height,
        rowLeft: rect.left,
        rowTop: rect.top,
      };
      lastPointerRef.current = { x: e.clientX, y: e.clientY };
    },
    [],
  );

  return {
    activeDrag,
    dropPreview,
    overlayRef,
    beginRowPointerDown,
  };
}
