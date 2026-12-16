import type React from 'react';
import { useEffect, useRef, useState } from 'react';

const VIRTUALIZATION_THRESHOLD = 100;
const INITIAL_WINDOW_SIZE = 40;
const OVERSCAN_ROWS = 15;
const DEFAULT_ROW_HEIGHT_PX = 52;

function findScrollContainer(el: HTMLElement | null): HTMLElement | null {
  let curr = el?.parentElement ?? null;
  while (curr) {
    const overflowY = window.getComputedStyle(curr).overflowY;
    if (overflowY === 'auto' || overflowY === 'scroll') {
      return curr;
    }
    curr = curr.parentElement;
  }
  return null;
}

/**
 * Windowed list renderer for smooth 5,000-task and 500-step performance (NFR-PERF-01).
 * Renders all items directly up to 100 entries; slices by scroll viewport above 100.
 */
export function WindowedList<T>({
  items,
  role = 'list',
  ariaLabel,
  className = 'space-y-[var(--space-1)]',
  as = 'div',
  estimatedRowHeight = DEFAULT_ROW_HEIGHT_PX,
  renderItem,
}: {
  readonly items: readonly T[];
  readonly role?: string;
  readonly ariaLabel?: string;
  readonly className?: string;
  readonly as?: 'div' | 'ul';
  readonly estimatedRowHeight?: number;
  readonly renderItem: (item: T, index: number) => React.ReactNode;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [range, setRange] = useState<{ readonly start: number; readonly end: number }>({
    start: 0,
    end: INITIAL_WINDOW_SIZE,
  });

  const isVirtualized = items.length > VIRTUALIZATION_THRESHOLD;

  useEffect(() => {
    if (!isVirtualized) return;

    const updateWindow = () => {
      const container = containerRef.current;
      const scroller = findScrollContainer(container);
      if (!container || !scroller || scroller.clientHeight === 0) {
        setRange({
          start: 0,
          end: Math.min(items.length, INITIAL_WINDOW_SIZE),
        });
        return;
      }

      const containerRect = container.getBoundingClientRect();
      const scrollerRect = scroller.getBoundingClientRect();
      const offsetTop = containerRect.top - scrollerRect.top;
      const visibleTop = Math.max(0, -offsetTop);
      const visibleBottom = visibleTop + scroller.clientHeight;

      const startIdx = Math.max(
        0,
        Math.floor(visibleTop / estimatedRowHeight) - OVERSCAN_ROWS,
      );
      const endIdx = Math.min(
        items.length,
        Math.ceil(visibleBottom / estimatedRowHeight) + OVERSCAN_ROWS,
      );

      setRange((prev) =>
        prev.start === startIdx && prev.end === endIdx
          ? prev
          : { start: startIdx, end: Math.max(startIdx + INITIAL_WINDOW_SIZE, endIdx) },
      );
    };

    updateWindow();

    const scroller = findScrollContainer(containerRef.current);
    if (!scroller) return;

    let rafId: number | null = null;
    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        updateWindow();
      });
    };

    scroller.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      scroller.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [isVirtualized, items.length, estimatedRowHeight]);

  if (!isVirtualized) {
    if (as === 'ul') {
      return (
        <ul aria-label={ariaLabel} className={className}>
          {items.map((item, idx) => renderItem(item, idx))}
        </ul>
      );
    }
    return (
      <div role={role} aria-label={ariaLabel} className={className}>
        {items.map((item, idx) => renderItem(item, idx))}
      </div>
    );
  }

  const start = Math.min(range.start, items.length);
  const end = Math.min(Math.max(start + INITIAL_WINDOW_SIZE, range.end), items.length);
  const topSpacerHeight = start * estimatedRowHeight;
  const bottomSpacerHeight = Math.max(0, (items.length - end) * estimatedRowHeight);
  const slice = items.slice(start, end);

  if (as === 'ul') {
    return (
      <div ref={containerRef}>
        {topSpacerHeight > 0 && (
          <div aria-hidden="true" style={{ height: `${topSpacerHeight}px` }} />
        )}
        <ul aria-label={ariaLabel} className={className}>
          {slice.map((item, idx) => renderItem(item, start + idx))}
        </ul>
        {bottomSpacerHeight > 0 && (
          <div aria-hidden="true" style={{ height: `${bottomSpacerHeight}px` }} />
        )}
      </div>
    );
  }

  return (
    <div ref={containerRef}>
      {topSpacerHeight > 0 && (
        <div aria-hidden="true" style={{ height: `${topSpacerHeight}px` }} />
      )}
      <div role={role} aria-label={ariaLabel} className={className}>
        {slice.map((item, idx) => renderItem(item, start + idx))}
      </div>
      {bottomSpacerHeight > 0 && (
        <div aria-hidden="true" style={{ height: `${bottomSpacerHeight}px` }} />
      )}
    </div>
  );
}
