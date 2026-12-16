// @vitest-environment jsdom
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App.tsx';
import { DEFAULT_CLICK_RENAME_INTENT_DELAY_MS } from '../../src/ui/interaction/use-click-rename-intent.ts';
import { createTestServices } from '../fakes/test-app-services.ts';

vi.mock('virtual:pwa-register', () => ({
  registerSW: () => async () => {},
}));

describe('ui/sidebar double-click inline rename with intent identification', () => {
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
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('double-clicking an ungrouped list cancels pending navigation and renames inline', async () => {
    const { services } = createTestServices();
    await services.createList({ name: 'Errands' });

    render(<App services={services} />);
    await screen.findByRole('heading', { name: 'Tasks' });

    const sidebar = screen.getByRole('navigation');
    const listButton = within(sidebar).getByRole('button', { name: /Errands/ });

    fireEvent.pointerDown(listButton, { pointerType: 'mouse' });
    fireEvent.click(listButton, { detail: 1 });
    expect(listButton.getAttribute('data-activation-intent')).toBe('pending-primary');
    expect(screen.getByRole('heading', { name: 'Tasks' })).toBeTruthy();

    fireEvent.pointerDown(listButton, { pointerType: 'mouse' });
    fireEvent.click(listButton, { detail: 2 });
    fireEvent.dblClick(listButton);

    const renameInput = await screen.findByLabelText('Rename');
    expect((renameInput as HTMLInputElement).value).toBe('Errands');
    expect(screen.getByRole('heading', { name: 'Tasks' })).toBeTruthy();

    fireEvent.change(renameInput, { target: { value: 'Daily Errands' } });
    fireEvent.keyDown(renameInput, { key: 'Enter' });

    await waitFor(() => {
      expect(within(sidebar).getByText('Daily Errands')).toBeTruthy();
    });
    expect(screen.getByRole('heading', { name: 'Tasks' })).toBeTruthy();
  });

  it('double-clicking a group enters inline rename without collapsing the group', async () => {
    const { services } = createTestServices();
    const groupRes = await services.createGroup({ name: 'Work' });
    expect(groupRes.ok).toBe(true);
    if (!groupRes.ok) return;
    await services.createList({ name: 'Roadmap', groupId: groupRes.value.id });

    render(<App services={services} />);
    const sidebar = await screen.findByRole('navigation');
    const groupButton = await within(sidebar).findByRole('button', { name: 'Collapse Work' });
    expect(groupButton.getAttribute('aria-expanded')).toBe('true');

    fireEvent.pointerDown(groupButton, { pointerType: 'mouse' });
    fireEvent.click(groupButton, { detail: 1 });
    fireEvent.pointerDown(groupButton, { pointerType: 'mouse' });
    fireEvent.click(groupButton, { detail: 2 });
    fireEvent.dblClick(groupButton);

    const renameInput = await screen.findByLabelText('Rename');
    expect((renameInput as HTMLInputElement).value).toBe('Work');
    expect(within(sidebar).getByText('Roadmap')).toBeTruthy();

    fireEvent.change(renameInput, { target: { value: 'Company' } });
    fireEvent.keyDown(renameInput, { key: 'Enter' });

    const updatedGroupBtn = await within(sidebar).findByRole('button', {
      name: 'Collapse Company',
    });
    expect(updatedGroupBtn.getAttribute('aria-expanded')).toBe('true');
  });

  it('double-clicking a grouped child list opens inline rename and Escape cancels', async () => {
    const { services } = createTestServices();
    const groupRes = await services.createGroup({ name: 'Projects' });
    expect(groupRes.ok).toBe(true);
    if (!groupRes.ok) return;
    await services.createList({ name: 'Alpha', groupId: groupRes.value.id });

    render(<App services={services} />);
    const sidebar = await screen.findByRole('navigation');
    const childBtn = await within(sidebar).findByRole('button', { name: /Alpha/ });

    fireEvent.dblClick(childBtn);
    const renameInput = await screen.findByLabelText('Rename');
    fireEvent.change(renameInput, { target: { value: 'Beta' } });
    fireEvent.keyDown(renameInput, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByLabelText('Rename')).toBeNull();
    });
    expect(within(sidebar).getByText('Alpha')).toBeTruthy();
  });

  it('resolves single mouse click to primary navigation after intent window and supports F2 rename', async () => {
    const { services } = createTestServices();
    await services.createList({ name: 'Reading' });

    render(<App services={services} />);
    await screen.findByRole('heading', { name: 'Tasks' });

    const sidebar = screen.getByRole('navigation');
    const listButton = within(sidebar).getByRole('button', { name: /Reading/ });

    vi.useFakeTimers();
    fireEvent.pointerDown(listButton, { pointerType: 'mouse' });
    fireEvent.click(listButton, { detail: 1 });
    expect(listButton.getAttribute('data-activation-intent')).toBe('pending-primary');
    expect(screen.getByRole('heading', { name: 'Tasks' })).toBeTruthy();

    await act(async () => {
      vi.advanceTimersByTime(DEFAULT_CLICK_RENAME_INTENT_DELAY_MS);
    });
    vi.useRealTimers();

    await screen.findByRole('heading', { name: 'Reading' });

    // F2 triggers inline rename on focused sidebar list button
    const activeListButton = within(sidebar).getByRole('button', { name: /Reading/ });
    fireEvent.keyDown(activeListButton, { key: 'F2' });
    const renameInput = await screen.findByLabelText('Rename');
    expect((renameInput as HTMLInputElement).value).toBe('Reading');
  });
});
