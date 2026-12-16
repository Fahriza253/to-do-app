// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ModalDialog, type ModalDialogVariant } from '../../src/ui/components/ModalDialog.tsx';

function DialogHarness({
  initialOpen = false,
  variant = 'dialog',
  useExplicitInitialFocus = false,
  onCloseSpy,
}: {
  readonly initialOpen?: boolean;
  readonly variant?: ModalDialogVariant;
  readonly useExplicitInitialFocus?: boolean;
  readonly onCloseSpy?: () => void;
}) {
  const [open, setOpen] = useState(initialOpen);
  const [count, setCount] = useState(0);
  const secondInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Open modal
      </button>
      <ModalDialog
        open={open}
        variant={variant}
        labelledBy="test-modal-title"
        describedBy="test-modal-desc"
        initialFocusRef={useExplicitInitialFocus ? secondInputRef : undefined}
        onClose={() => {
          onCloseSpy?.();
          setOpen(false);
        }}
      >
        <h2 id="test-modal-title">Test modal</h2>
        <p id="test-modal-desc">Modal description</p>
        <button type="button" disabled>
          Disabled button
        </button>
        <button type="button">First action</button>
        <input ref={secondInputRef} type="text" aria-label="Target input" />
        <button type="button" onClick={() => setCount((c) => c + 1)}>
          Increment {count}
        </button>
      </ModalDialog>
    </div>
  );
}

describe('ui/ModalDialog', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('falls back to focusing the first enabled focusable element and restores focus to trigger on Escape', async () => {
    render(<DialogHarness />);

    const trigger = screen.getByRole('button', { name: 'Open modal' });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = await screen.findByRole('dialog', { name: 'Test modal' });
    expect(dialog.getAttribute('aria-describedby')).toBe('test-modal-desc');

    const firstAction = screen.getByRole('button', { name: 'First action' });
    await waitFor(() => {
      expect(document.activeElement).toBe(firstAction);
    });

    fireEvent.keyDown(firstAction, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Test modal' })).toBeNull();
    });
    expect(document.activeElement).toBe(trigger);
  });

  it('focuses initialFocusRef when provided and keeps focus stable across parent re-renders with new onClose closures', async () => {
    render(<DialogHarness initialOpen useExplicitInitialFocus />);

    const targetInput = await screen.findByLabelText('Target input');
    await waitFor(() => {
      expect(document.activeElement).toBe(targetInput);
    });

    const incrementBtn = screen.getByRole('button', { name: 'Increment 0' });
    incrementBtn.focus();
    expect(document.activeElement).toBe(incrementBtn);

    fireEvent.click(incrementBtn);
    const updatedBtn = await screen.findByRole('button', { name: 'Increment 1' });
    // Wait a couple animation frames to ensure parent re-render did not re-focus initialFocusRef.
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    expect(document.activeElement).toBe(updatedBtn);
  });

  it('traps Tab and Shift+Tab focus within the dialog', async () => {
    render(<DialogHarness initialOpen />);

    const firstAction = await screen.findByRole('button', { name: 'First action' });
    const lastAction = screen.getByRole('button', { name: 'Increment 0' });

    lastAction.focus();
    fireEvent.keyDown(lastAction, { key: 'Tab' });
    expect(document.activeElement).toBe(firstAction);

    firstAction.focus();
    fireEvent.keyDown(firstAction, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(lastAction);
  });

  it('dismisses on backdrop mousedown only and not on inner content mousedown', async () => {
    const onCloseSpy = vi.fn();
    render(<DialogHarness initialOpen onCloseSpy={onCloseSpy} variant="sheet" />);

    const dialog = await screen.findByRole('dialog', { name: 'Test modal' });
    const title = screen.getByText('Test modal');

    // Sheet variant renders the mobile drag indicator.
    expect(dialog.querySelector('[aria-hidden="true"]')).not.toBeNull();

    fireEvent.mouseDown(title);
    expect(onCloseSpy).not.toHaveBeenCalled();

    fireEvent.mouseDown(dialog);
    expect(onCloseSpy).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Test modal' })).toBeNull();
    });
  });

  it('uses native showModal and close when available and respects cancel events', async () => {
    const showModalMock = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    const closeMock = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    });

    Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
      configurable: true,
      value: showModalMock,
    });
    Object.defineProperty(HTMLDialogElement.prototype, 'close', {
      configurable: true,
      value: closeMock,
    });

    try {
      const onCloseSpy = vi.fn();
      render(<DialogHarness initialOpen onCloseSpy={onCloseSpy} />);

      const dialog = await screen.findByRole('dialog', { name: 'Test modal' });
      expect(showModalMock).toHaveBeenCalledTimes(1);

      fireEvent(dialog, new Event('cancel', { cancelable: true }));
      expect(onCloseSpy).toHaveBeenCalledTimes(1);
      await waitFor(() => {
        expect(screen.queryByRole('dialog', { name: 'Test modal' })).toBeNull();
      });
      expect(closeMock).toHaveBeenCalledTimes(1);
    } finally {
      delete (HTMLDialogElement.prototype as { showModal?: unknown }).showModal;
      delete (HTMLDialogElement.prototype as { close?: unknown }).close;
    }
  });
});
