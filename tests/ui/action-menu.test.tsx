// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ActionMenu, type ActionMenuItem } from '../../src/ui/components/ActionMenu.tsx';

function DefaultMenuHarness({
  tick = 0,
  onSelectA,
  onSelectDisabled,
  onSelectC,
}: {
  readonly tick?: number;
  readonly onSelectA: () => void;
  readonly onSelectDisabled?: () => void;
  readonly onSelectC: () => void;
}) {
  // Fresh items array on every render to verify parent re-renders never steal focus.
  const items: ActionMenuItem[] = [
    {
      id: 'disabled-first',
      label: 'Disabled first',
      disabled: true,
      onSelect: onSelectDisabled ?? vi.fn(),
    },
    { id: 'item-a', label: 'First enabled', onSelect: onSelectA },
    { id: 'item-b', label: 'Disabled middle', disabled: true, onSelect: vi.fn() },
    { id: 'item-c', label: 'Last enabled', detail: `4:00 PM #${tick}`, danger: true, onSelect: onSelectC },
  ];

  return (
    <div>
      <span data-testid="tick">{tick}</span>
      <ActionMenu ariaLabel="More actions" items={items} />
      <div data-testid="outside">Outside area</div>
    </div>
  );
}

describe('ui/ActionMenu', () => {
  afterEach(() => {
    cleanup();
  });

  it('focuses first enabled item, supports Arrow/Home/End wrapping across disabled items, and restores focus on Escape', async () => {
    render(<DefaultMenuHarness onSelectA={vi.fn()} onSelectC={vi.fn()} />);

    const trigger = screen.getByRole('button', { name: 'More actions' });
    trigger.focus();
    fireEvent.click(trigger);

    const menu = await screen.findByRole('menu', { name: 'More actions' });
    const firstEnabled = within(menu).getByRole('menuitem', { name: 'First enabled' });
    const lastEnabled = within(menu).getByRole('menuitem', { name: /Last enabled/ });

    await waitFor(() => {
      expect(document.activeElement).toBe(firstEnabled);
    });

    expect(within(lastEnabled).getByText('4:00 PM #0')).toBeTruthy();

    // ArrowDown skips disabled middle item -> moves to Last enabled
    fireEvent.keyDown(firstEnabled, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(lastEnabled);

    // ArrowDown wraps back to First enabled (skipping disabled-first)
    fireEvent.keyDown(lastEnabled, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(firstEnabled);

    // ArrowUp wraps to Last enabled
    fireEvent.keyDown(firstEnabled, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(lastEnabled);

    // Home / End move to first and last enabled items
    fireEvent.keyDown(lastEnabled, { key: 'Home' });
    expect(document.activeElement).toBe(firstEnabled);
    fireEvent.keyDown(firstEnabled, { key: 'End' });
    expect(document.activeElement).toBe(lastEnabled);

    // Escape closes menu and returns focus to trigger
    fireEvent.keyDown(lastEnabled, { key: 'Escape' });
    await waitFor(() => {
      expect(screen.queryByRole('menu', { name: 'More actions' })).toBeNull();
    });
    expect(document.activeElement).toBe(trigger);
  });

  it('does not reset keyboard focus when parent re-renders with fresh items array', async () => {
    const onSelectA = vi.fn();
    const onSelectC = vi.fn();
    const { rerender } = render(
      <DefaultMenuHarness tick={0} onSelectA={onSelectA} onSelectC={onSelectC} />,
    );

    const trigger = screen.getByRole('button', { name: 'More actions' });
    fireEvent.click(trigger);

    const menu = await screen.findByRole('menu', { name: 'More actions' });
    const firstEnabled = within(menu).getByRole('menuitem', { name: 'First enabled' });
    const lastEnabled = within(menu).getByRole('menuitem', { name: /Last enabled/ });

    await waitFor(() => {
      expect(document.activeElement).toBe(firstEnabled);
    });

    fireEvent.keyDown(firstEnabled, { key: 'End' });
    expect(document.activeElement).toBe(lastEnabled);

    rerender(<DefaultMenuHarness tick={1} onSelectA={onSelectA} onSelectC={onSelectC} />);
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    expect(within(lastEnabled).getByText('4:00 PM #1')).toBeTruthy();
    expect(document.activeElement).toBe(lastEnabled);
  });

  it('selects enabled item and closes, ignores disabled item, and closes on outside mousedown only', async () => {
    const onSelectA = vi.fn();
    const onSelectDisabled = vi.fn();
    const onSelectC = vi.fn();
    render(
      <DefaultMenuHarness
        onSelectA={onSelectA}
        onSelectDisabled={onSelectDisabled}
        onSelectC={onSelectC}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    const menu = await screen.findByRole('menu', { name: 'More actions' });

    // Disabled item does not fire onSelect or close menu
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Disabled first' }));
    expect(onSelectDisabled).not.toHaveBeenCalled();
    expect(screen.getByRole('menu', { name: 'More actions' })).toBeTruthy();

    // Inner mousedown inside menu does not close menu
    fireEvent.mouseDown(menu);
    expect(screen.getByRole('menu', { name: 'More actions' })).toBeTruthy();

    // Outside mousedown closes menu
    fireEvent.mouseDown(screen.getByTestId('outside'));
    await waitFor(() => {
      expect(screen.queryByRole('menu', { name: 'More actions' })).toBeNull();
    });

    // Re-open and select enabled item
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    const reopened = await screen.findByRole('menu', { name: 'More actions' });
    fireEvent.click(within(reopened).getByRole('menuitem', { name: /Last enabled/ }));

    expect(onSelectC).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(screen.queryByRole('menu', { name: 'More actions' })).toBeNull();
    });
  });

  it('supports custom renderTrigger, full menuWidth, trailingAccessory, and belowTrigger composition', async () => {
    const onRemove = vi.fn();
    const onPickTime = vi.fn();

    render(
      <ActionMenu
        ariaLabel="Add due date"
        menuWidth="full"
        containerClassName="relative"
        items={[
          { id: 'today', label: 'Today', detail: 'Thu', onSelect: vi.fn() },
        ]}
        renderTrigger={(triggerProps) => (
          <button {...triggerProps}>Custom due trigger</button>
        )}
        trailingAccessory={(closeMenu) => (
          <button
            type="button"
            onClick={() => {
              closeMenu();
              onRemove();
            }}
          >
            Clear due
          </button>
        )}
        belowTrigger={(closeMenu) => (
          <button
            type="button"
            onClick={() => {
              closeMenu();
              onPickTime();
            }}
          >
            Add time
          </button>
        )}
      />,
    );

    const trigger = screen.getByRole('button', { name: 'Custom due trigger' });
    expect(trigger.getAttribute('aria-haspopup')).toBe('menu');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(trigger.getAttribute('aria-controls')).toBeNull();

    // Open menu via custom trigger
    fireEvent.click(trigger);
    const menu = await screen.findByRole('menu', { name: 'Add due date' });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(trigger.getAttribute('aria-controls')).toBe(menu.id);
    expect(menu.className).toContain('left-0');
    expect(menu.className).toContain('right-0');

    // Clicking trailingAccessory closes menu via closeMenu callback
    fireEvent.click(screen.getByRole('button', { name: 'Clear due' }));
    expect(onRemove).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(screen.queryByRole('menu', { name: 'Add due date' })).toBeNull();
    });

    // Re-open and verify belowTrigger also closes menu cleanly
    fireEvent.click(trigger);
    await screen.findByRole('menu', { name: 'Add due date' });
    fireEvent.click(screen.getByRole('button', { name: 'Add time' }));
    expect(onPickTime).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(screen.queryByRole('menu', { name: 'Add due date' })).toBeNull();
    });
  });

  it('scopes triggerClassName opacity classes to the trigger button without wrapping the open menu popover', async () => {
    render(
      <div className="group">
        <ActionMenu
          ariaLabel="List options"
          triggerClassName="[@media(hover:hover)_and_(pointer:fine)]:opacity-0 [@media(hover:hover)_and_(pointer:fine)]:group-hover:opacity-100 [@media(hover:hover)_and_(pointer:fine)]:aria-expanded:opacity-100"
          items={[{ id: 'rename', label: 'Rename', onSelect: vi.fn() }]}
        />
      </div>,
    );

    const trigger = screen.getByRole('button', { name: 'List options' });
    expect(trigger.className).toContain('opacity-0');
    expect(trigger.className).toContain('aria-expanded:opacity-100');

    fireEvent.click(trigger);
    const menu = await screen.findByRole('menu', { name: 'List options' });

    let ancestor: HTMLElement | null = menu;
    while (ancestor) {
      expect(ancestor.className).not.toContain('opacity-0');
      ancestor = ancestor.parentElement;
    }
  });
});
