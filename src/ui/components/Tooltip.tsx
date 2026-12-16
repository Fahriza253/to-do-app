import type React from 'react';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

const HOVER_DELAY_MS = 500;
const WARM_WINDOW_MS = 350;
const TOOLTIP_GAP_PX = 6;
const VIEWPORT_MARGIN_PX = 8;

let activeTooltipCount = 0;
let lastTooltipClosedAt = 0;

interface TooltipPosition {
  readonly top: number;
  readonly left: number;
  readonly side: 'top' | 'bottom';
  readonly originX: number;
}

/**
 * Reset module-level warm-up state (exposed for deterministic unit testing).
 */
export function resetTooltipWarmupState() {
  activeTooltipCount = 0;
  lastTooltipClosedAt = 0;
}

/**
 * Token-styled tooltip for icon-only controls (DESIGN_SYSTEM.md C-18).
 * Portals out of overflow-clipped containers (and stays inside open <dialog> top-layer),
 * auto-flips/clamps to viewport bounds, skips delay for warm neighbors, and keeps
 * aria-hidden="true" so the control's aria-label remains its single accessible name.
 */
export function Tooltip({
  label,
  preferredSide = 'top',
  children,
}: {
  readonly label: string;
  readonly preferredSide?: 'top' | 'bottom';
  readonly children: React.ReactNode;
}) {
  const [visible, setVisible] = useState(false);
  const [instant, setInstant] = useState(false);
  const [position, setPosition] = useState<TooltipPosition | null>(null);

  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const bubbleRef = useRef<HTMLSpanElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const isTouchRef = useRef(false);
  const isOpenRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const show = useCallback((shouldSkipAnimation: boolean) => {
    if (!isOpenRef.current) {
      isOpenRef.current = true;
      activeTooltipCount += 1;
    }
    setInstant(shouldSkipAnimation);
    setVisible(true);
  }, []);

  const hide = useCallback(
    (recordWarmClose = true) => {
      clearTimer();
      if (isOpenRef.current) {
        isOpenRef.current = false;
        activeTooltipCount = Math.max(0, activeTooltipCount - 1);
        if (recordWarmClose) {
          lastTooltipClosedAt = Date.now();
        }
      }
      setVisible(false);
      setPosition(null);
    },
    [clearTimer],
  );

  useEffect(() => {
    return () => {
      clearTimer();
      if (isOpenRef.current) {
        isOpenRef.current = false;
        activeTooltipCount = Math.max(0, activeTooltipCount - 1);
      }
    };
  }, [clearTimer]);

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    const bubbleEl = bubbleRef.current;
    if (!triggerEl || !bubbleEl) return;

    const triggerRect = triggerEl.getBoundingClientRect();
    const bubbleRect = bubbleEl.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const topCandidate = triggerRect.top - bubbleRect.height - TOOLTIP_GAP_PX;
    const bottomCandidate = triggerRect.bottom + TOOLTIP_GAP_PX;

    let side: 'top' | 'bottom' = preferredSide;
    if (preferredSide === 'top') {
      const fitsTop = topCandidate >= VIEWPORT_MARGIN_PX;
      const fitsBottom = bottomCandidate + bubbleRect.height <= vh - VIEWPORT_MARGIN_PX;
      if (!fitsTop && (fitsBottom || vh - triggerRect.bottom > triggerRect.top)) {
        side = 'bottom';
      }
    } else {
      const fitsBottom = bottomCandidate + bubbleRect.height <= vh - VIEWPORT_MARGIN_PX;
      const fitsTop = topCandidate >= VIEWPORT_MARGIN_PX;
      if (!fitsBottom && (fitsTop || triggerRect.top > vh - triggerRect.bottom)) {
        side = 'top';
      }
    }

    const rawTop = side === 'top' ? topCandidate : bottomCandidate;
    const maxTop = Math.max(VIEWPORT_MARGIN_PX, vh - bubbleRect.height - VIEWPORT_MARGIN_PX);
    const top = Math.min(Math.max(VIEWPORT_MARGIN_PX, rawTop), maxTop);

    const triggerCenterX = triggerRect.left + triggerRect.width / 2;
    const idealLeft = triggerCenterX - bubbleRect.width / 2;
    const maxLeft = Math.max(VIEWPORT_MARGIN_PX, vw - bubbleRect.width - VIEWPORT_MARGIN_PX);
    const left = Math.min(Math.max(VIEWPORT_MARGIN_PX, idealLeft), maxLeft);

    const originX =
      bubbleRect.width > 0
        ? Math.max(6, Math.min(bubbleRect.width - 6, triggerCenterX - left))
        : 0;

    setPosition({ top, left, side, originX });
  }, [preferredSide]);

  useLayoutEffect(() => {
    if (!visible) return;
    updatePosition();
  }, [visible, label, updatePosition]);

  useEffect(() => {
    if (!visible) return;
    const dismissOnViewportChange = () => hide(false);
    const dismissOnEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        hide(false);
      }
    };
    window.addEventListener('scroll', dismissOnViewportChange, {
      capture: true,
      passive: true,
    });
    window.addEventListener('resize', dismissOnViewportChange, { passive: true });
    window.addEventListener('keydown', dismissOnEscape);
    return () => {
      window.removeEventListener('scroll', dismissOnViewportChange, { capture: true });
      window.removeEventListener('resize', dismissOnViewportChange);
      window.removeEventListener('keydown', dismissOnEscape);
    };
  }, [visible, hide]);

  const portalTarget =
    typeof document !== 'undefined'
      ? (triggerRef.current?.closest('dialog[open]') ?? document.body)
      : null;

  return (
    <span
      ref={triggerRef}
      className="inline-flex shrink-0"
      onPointerDown={(e) => {
        isTouchRef.current = e.pointerType === 'touch';
        hide(false);
      }}
      onPointerEnter={(e) => {
        isTouchRef.current = e.pointerType === 'touch';
      }}
      onMouseDown={() => {
        hide(false);
      }}
      onMouseEnter={() => {
        if (isTouchRef.current) return;
        clearTimer();
        const isWarm =
          activeTooltipCount > 0 ||
          (lastTooltipClosedAt > 0 && Date.now() - lastTooltipClosedAt < WARM_WINDOW_MS);
        if (isWarm) {
          show(true);
        } else {
          timerRef.current = window.setTimeout(() => show(false), HOVER_DELAY_MS);
        }
      }}
      onMouseLeave={() => {
        hide(true);
      }}
      onFocus={(e) => {
        if (e.target instanceof HTMLElement && e.target.matches(':focus-visible')) {
          clearTimer();
          show(false);
        }
      }}
      onBlur={() => {
        hide(true);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && visible) {
          hide(false);
        }
      }}
    >
      {children}
      {visible &&
        portalTarget &&
        createPortal(
          <span
            ref={bubbleRef}
            aria-hidden="true"
            data-side={position?.side ?? preferredSide}
            data-instant={instant ? 'true' : 'false'}
            className="motion-tooltip pointer-events-none fixed z-[60] w-max max-w-[min(260px,calc(100vw-16px))] text-center break-words rounded-[var(--radius-sm)] bg-[var(--color-snackbar-bg)] text-[var(--color-snackbar-text)] px-[var(--space-2)] py-[var(--space-1)] border border-[var(--color-border-hairline)]"
            style={{
              top: position ? `${position.top}px` : 0,
              left: position ? `${position.left}px` : 0,
              visibility: position ? 'visible' : 'hidden',
              transformOrigin: position
                ? `${position.originX}px ${position.side === 'top' ? '100%' : '0%'}`
                : 'center bottom',
              font: 'var(--text-caption)',
              boxShadow: 'var(--shadow-popover)',
            }}
          >
            {label}
          </span>,
          portalTarget,
        )}
    </span>
  );
}
