import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createClickRenameIntentController,
  DEFAULT_CLICK_RENAME_INTENT_DELAY_MS,
} from '../../src/ui/interaction/use-click-rename-intent.ts';

describe('ui/interaction/use-click-rename-intent', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('starts idle, enters pending-primary on mouse single-click, and commits primary action after delay', () => {
    const onPrimaryAction = vi.fn();
    const onRenameIntent = vi.fn();
    const observedStates: string[] = [];

    const controller = createClickRenameIntentController({
      onPrimaryAction,
      onRenameIntent,
      onStateChange: (state) => observedStates.push(`${state.status}:${'targetId' in state ? state.targetId : ''}`),
    });

    expect(controller.getState()).toEqual({ status: 'idle' });

    controller.handlePointerDown('list:1', 'mouse');
    controller.handleClick('list:1', 1);

    expect(controller.getState()).toEqual({ status: 'pending-primary', targetId: 'list:1' });
    expect(onPrimaryAction).not.toHaveBeenCalled();

    vi.advanceTimersByTime(DEFAULT_CLICK_RENAME_INTENT_DELAY_MS - 1);
    expect(onPrimaryAction).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(onPrimaryAction).toHaveBeenCalledTimes(1);
    expect(onPrimaryAction).toHaveBeenCalledWith('list:1');
    expect(onRenameIntent).not.toHaveBeenCalled();
    expect(controller.getState()).toEqual({ status: 'idle' });
    expect(observedStates).toEqual(['pending-primary:list:1', 'idle:']);
  });

  it('cancels pending primary action and enters rename intent on double-click', () => {
    const onPrimaryAction = vi.fn();
    const onRenameIntent = vi.fn();

    const controller = createClickRenameIntentController({
      onPrimaryAction,
      onRenameIntent,
    });

    controller.handlePointerDown('group:1', 'mouse');
    controller.handleClick('group:1', 1);
    vi.advanceTimersByTime(80);
    controller.handlePointerDown('group:1', 'mouse');
    controller.handleClick('group:1', 2);
    controller.handleDoubleClick('group:1');

    expect(controller.getState()).toEqual({ status: 'rename', targetId: 'group:1' });
    expect(onRenameIntent).toHaveBeenCalledTimes(1);
    expect(onRenameIntent).toHaveBeenCalledWith('group:1');

    vi.advanceTimersByTime(500);
    expect(onPrimaryAction).not.toHaveBeenCalled();
  });

  it('executes primary action immediately for keyboard activation (detail === 0) and touch taps', () => {
    const onPrimaryAction = vi.fn();
    const onRenameIntent = vi.fn();

    const controller = createClickRenameIntentController({
      onPrimaryAction,
      onRenameIntent,
    });

    controller.handleClick('list:kbd', 0);
    expect(onPrimaryAction).toHaveBeenCalledWith('list:kbd');
    expect(controller.getState()).toEqual({ status: 'idle' });

    controller.handlePointerDown('list:touch', 'touch');
    controller.handleClick('list:touch', 1);
    expect(onPrimaryAction).toHaveBeenCalledWith('list:touch');
    expect(controller.getState()).toEqual({ status: 'idle' });

    // Touch double-click should not override tap navigation into rename
    controller.handleDoubleClick('list:touch');
    expect(onRenameIntent).not.toHaveBeenCalled();
  });

  it('triggers rename intent on F2 and cancels any pending primary timer', () => {
    const onPrimaryAction = vi.fn();
    const onRenameIntent = vi.fn();

    const controller = createClickRenameIntentController({
      onPrimaryAction,
      onRenameIntent,
    });

    controller.handlePointerDown('list:1', 'mouse');
    controller.handleClick('list:1', 1);
    const handled = controller.handleKeyDown('list:1', 'F2');

    expect(handled).toBe(true);
    expect(controller.getState()).toEqual({ status: 'rename', targetId: 'list:1' });
    expect(onRenameIntent).toHaveBeenCalledWith('list:1');

    vi.advanceTimersByTime(500);
    expect(onPrimaryAction).not.toHaveBeenCalled();
    expect(controller.handleKeyDown('list:1', 'Enter')).toBe(false);
  });

  it('cancels previous pending target when another target is clicked before delay expires', () => {
    const onPrimaryAction = vi.fn();
    const onRenameIntent = vi.fn();

    const controller = createClickRenameIntentController({
      onPrimaryAction,
      onRenameIntent,
    });

    controller.handlePointerDown('list:1', 'mouse');
    controller.handleClick('list:1', 1);
    vi.advanceTimersByTime(100);

    controller.handlePointerDown('list:2', 'mouse');
    controller.handleClick('list:2', 1);

    expect(controller.getState()).toEqual({ status: 'pending-primary', targetId: 'list:2' });
    vi.advanceTimersByTime(DEFAULT_CLICK_RENAME_INTENT_DELAY_MS);
    expect(onPrimaryAction).toHaveBeenCalledTimes(1);
    expect(onPrimaryAction).toHaveBeenCalledWith('list:2');
  });

  it('supports external enterRename, clearIntent, and dispose cleanup', () => {
    const onPrimaryAction = vi.fn();
    const onRenameIntent = vi.fn();

    const controller = createClickRenameIntentController({
      onPrimaryAction,
      onRenameIntent,
    });

    controller.enterRename('list:9');
    expect(controller.getState()).toEqual({ status: 'rename', targetId: 'list:9' });

    controller.clearIntent('list:other');
    expect(controller.getState()).toEqual({ status: 'rename', targetId: 'list:9' });

    controller.clearIntent('list:9');
    expect(controller.getState()).toEqual({ status: 'idle' });

    controller.handlePointerDown('list:9', 'mouse');
    controller.handleClick('list:9', 1);
    controller.dispose();
    vi.advanceTimersByTime(500);
    expect(onPrimaryAction).not.toHaveBeenCalled();
  });
});
