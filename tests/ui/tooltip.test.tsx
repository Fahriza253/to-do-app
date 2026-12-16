// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetTooltipWarmupState, Tooltip } from '../../src/ui/components/Tooltip.tsx';

function mockRect(
  el: Element,
  rect: { left: number; top: number; width: number; height: number },
) {
  Object.defineProperty(el, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      right: rect.left + rect.width,
      bottom: rect.top + rect.height,
      x: rect.left,
      y: rect.top,
      toJSON: () => {},
    }),
  });
}

describe('ui/Tooltip', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetTooltipWarmupState();
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 844 });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('portals to document.body, flips to bottom near the top edge, and clamps inside viewport bounds', () => {
    render(
      <div className="overflow-hidden" data-testid="clipped-parent">
        <Tooltip label="Close navigation">
          <button type="button" aria-label="Close navigation">
            X
          </button>
        </Tooltip>
      </div>,
    );

    const button = screen.getByRole('button', { name: 'Close navigation' });
    const triggerWrapper = button.parentElement as HTMLElement;
    mockRect(triggerWrapper, { left: 342, top: 8, width: 40, height: 40 });

    const originalGetBCR = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this === triggerWrapper) {
        return {
          left: 342,
          top: 8,
          width: 40,
          height: 40,
          right: 382,
          bottom: 48,
          x: 342,
          y: 8,
          toJSON: () => {},
        } as DOMRect;
      }
      if (this.textContent === 'Close navigation' && this.getAttribute('aria-hidden') === 'true') {
        return {
          left: 0,
          top: 0,
          width: 112,
          height: 26,
          right: 112,
          bottom: 26,
          x: 0,
          y: 0,
          toJSON: () => {},
        } as DOMRect;
      }
      return originalGetBCR.call(this);
    });

    fireEvent.mouseEnter(button);
    act(() => {
      vi.advanceTimersByTime(500);
    });

    const bubble = screen.getByText('Close navigation');
    expect(bubble.parentElement).toBe(document.body);
    expect(screen.getByTestId('clipped-parent').contains(bubble)).toBe(false);
    expect(bubble.getAttribute('data-side')).toBe('bottom');
    expect(bubble.style.top).toBe('54px');
    expect(bubble.style.left).toBe('270px');
  });

  it('skips hover delay for neighboring tooltips within the warm window and dismisses on scroll or click', () => {
    render(
      <div>
        <Tooltip label="First action">
          <button type="button" aria-label="First action">
            1
          </button>
        </Tooltip>
        <Tooltip label="Second action">
          <button type="button" aria-label="Second action">
            2
          </button>
        </Tooltip>
      </div>,
    );

    const first = screen.getByRole('button', { name: 'First action' });
    const second = screen.getByRole('button', { name: 'Second action' });

    fireEvent.mouseEnter(first);
    expect(screen.queryByText('First action')).toBeNull();

    act(() => {
      vi.advanceTimersByTime(500);
    });
    const firstBubble = screen.getByText('First action');
    expect(firstBubble.getAttribute('data-instant')).toBe('false');

    fireEvent.mouseLeave(first);
    expect(screen.queryByText('First action')).toBeNull();

    act(() => {
      vi.advanceTimersByTime(100);
    });
    fireEvent.mouseEnter(second);
    const secondBubble = screen.getByText('Second action');
    expect(secondBubble.getAttribute('data-instant')).toBe('true');

    fireEvent.scroll(window);
    expect(screen.queryByText('Second action')).toBeNull();

    fireEvent.mouseEnter(second);
    expect(screen.getByText('Second action')).toBeTruthy();
    fireEvent.mouseDown(second);
    expect(screen.queryByText('Second action')).toBeNull();
  });

  it('portals inside an open dialog so tooltips stay in the top layer above modal backdrops', () => {
    render(
      <dialog open data-testid="modal-dialog">
        <Tooltip label="Close">
          <button type="button" aria-label="Close">
            X
          </button>
        </Tooltip>
      </dialog>,
    );

    const button = screen.getByRole('button', { name: 'Close' });
    fireEvent.mouseEnter(button);
    act(() => {
      vi.advanceTimersByTime(500);
    });

    const bubble = screen.getByText('Close');
    expect(bubble.parentElement).toBe(screen.getByTestId('modal-dialog'));
  });
});
