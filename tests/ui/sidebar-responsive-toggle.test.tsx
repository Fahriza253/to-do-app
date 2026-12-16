// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App.tsx';
import { createTestServices } from '../fakes/test-app-services.ts';

vi.mock('virtual:pwa-register', () => ({
  registerSW: () => async () => {},
}));

describe('ui/responsive sidebar drawer show and hide controls', () => {
  beforeEach(() => {
    window.location.hash = '#/tasks';
    localStorage.clear();
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => true,
      }),
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('toggles the sidebar open from the main header and closes via the sidebar close button', async () => {
    const { services } = createTestServices();
    render(<App services={services} />);
    await screen.findByRole('heading', { name: 'Tasks' });

    const nav = screen.getByRole('navigation');
    const toggleBtn = screen.getByRole('button', { name: 'Open navigation' });

    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');
    expect(toggleBtn.getAttribute('aria-controls')).toBe(nav.getAttribute('id'));
    expect(nav.getAttribute('data-open')).toBe('false');
    expect(nav.getAttribute('data-instant')).toBe('true');
    expect(nav.className).toContain('motion-drawer-left');
    expect(nav.className).toContain('lg:static');

    fireEvent.click(toggleBtn);
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('true');
    expect(nav.getAttribute('data-open')).toBe('true');
    expect(nav.getAttribute('data-instant')).toBe('false');
    expect(nav.className).toContain('fixed inset-0');
    expect(nav.className).toContain('md:w-[var(--size-sidebar)]');

    const closeBtn = within(nav).getByRole('button', { name: 'Close navigation' });
    fireEvent.click(closeBtn);

    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');
    expect(nav.getAttribute('data-open')).toBe('false');
    expect(nav.getAttribute('data-instant')).toBe('false');
    expect(document.activeElement).toBe(toggleBtn);
  });

  it('opens on Ctrl+K and closes on Escape without drawer transition while restoring focus to the toggle button', async () => {
    const { services } = createTestServices();
    render(<App services={services} />);
    await screen.findByRole('heading', { name: 'Tasks' });

    const nav = screen.getByRole('navigation');
    const toggleBtn = screen.getByRole('button', { name: 'Open navigation' });

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });

    expect(toggleBtn.getAttribute('aria-expanded')).toBe('true');
    expect(nav.getAttribute('data-open')).toBe('true');
    expect(nav.getAttribute('data-instant')).toBe('true');
    await waitFor(() => {
      const searchBox = within(nav).getByRole('searchbox', { name: 'Search' });
      expect(document.activeElement).toBe(searchBox);
    });

    fireEvent.keyDown(window, { key: 'Escape' });

    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');
    expect(nav.getAttribute('data-open')).toBe('false');
    expect(nav.getAttribute('data-instant')).toBe('true');
    expect(document.activeElement).toBe(toggleBtn);
  });
});
