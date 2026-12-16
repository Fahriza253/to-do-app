// @vitest-environment jsdom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppServices } from '../../src/application/index.ts';
import { useWorkspaceSession } from '../../src/ui/workspace/use-workspace-session.ts';
import { createTestServices } from '../fakes/test-app-services.ts';

function Harness({ services }: { readonly services: AppServices }) {
  useWorkspaceSession(services);
  return null;
}

describe('ui/workspace/useWorkspaceSession', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('coalesces overlapping focus and visibilitychange events into one refreshTimeSensitive frame', async () => {
    const { services } = createTestServices();
    const frameSpy = vi.spyOn(services, 'getWorkspaceFrame');

    render(<Harness services={services} />);
    await act(async () => {
      await Promise.resolve();
      await new Promise((r) => setTimeout(r, 0));
    });

    // Startup refreshAll calls getWorkspaceFrame once (includeSidebarTree: true).
    expect(frameSpy).toHaveBeenCalledTimes(1);
    frameSpy.mockClear();

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    });

    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('focus'));
      await Promise.resolve();
      await new Promise((r) => setTimeout(r, 0));
    });

    expect(frameSpy).toHaveBeenCalledTimes(1);
    expect(frameSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        includeSidebarTree: false,
      }),
    );
  });
});
