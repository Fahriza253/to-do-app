// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App.tsx';
import { createTestServices } from '../fakes/test-app-services.ts';

vi.mock('virtual:pwa-register', () => ({
  registerSW: () => async () => {},
}));

describe('ui/M3 flows (FR-GRP, FR-LST, FR-TSK, FR-STP, FR-NOT, AC-01, AC-02, AC-06, AC-14)', () => {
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

  it('AC-01 / FR-TSK-01 / FR-TSK-02: fresh install quick-adds task in Tasks view, clears input, and retains focus', async () => {
    const { services } = createTestServices();
    render(<App services={services} />);

    const heading = await screen.findByRole('heading', { name: 'Tasks' });
    expect(heading).toBeTruthy();
    expect(screen.getByText('No lists or groups yet')).toBeTruthy();

    const quickAdd = screen.getByLabelText('Add a task') as HTMLInputElement;
    expect(document.activeElement).toBe(quickAdd);

    // Whitespace-only input triggers inline error (C-11b)
    fireEvent.change(quickAdd, { target: { value: '   ' } });
    fireEvent.keyDown(quickAdd, { key: 'Enter' });
    expect(screen.getByRole('alert').textContent).toContain('Enter a title.');

    // Valid task creation clears input, displays task, and keeps focus
    fireEvent.change(quickAdd, { target: { value: 'Buy milk' } });
    fireEvent.keyDown(quickAdd, { key: 'Enter' });

    await waitFor(() => {
      expect(screen.getByText('Buy milk')).toBeTruthy();
    });
    expect(quickAdd.value).toBe('');
    expect(document.activeElement).toBe(quickAdd);
  });

  it('AC-02 / FR-LST-01 / FR-TSK-08 / BR-12: creates list "Home", moves task to Home and back to No list, hides deleted lists', async () => {
    const { services } = createTestServices();
    render(<App services={services} />);

    const quickAdd = (await screen.findByLabelText('Add a task')) as HTMLInputElement;
    fireEvent.change(quickAdd, { target: { value: 'Pay bills' } });
    fireEvent.keyDown(quickAdd, { key: 'Enter' });
    await waitFor(() => expect(screen.getByText('Pay bills')).toBeTruthy());

    // Create a second list then delete it to verify BR-12 excludes Trash targets from picker
    fireEvent.click(screen.getByRole('button', { name: 'New list' }));
    const renameDeletedInput = await screen.findByLabelText('Rename');
    fireEvent.change(renameDeletedInput, { target: { value: 'ArchivedList' } });
    fireEvent.keyDown(renameDeletedInput, { key: 'Enter' });
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'ArchivedList' })).toBeTruthy(),
    );

    const listOptionsBtn = screen.getAllByRole('button', { name: 'List options' })[0];
    if (!listOptionsBtn) throw new Error('Expected list options button');
    fireEvent.click(listOptionsBtn);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Tasks' })).toBeTruthy());

    // Create "Home" list and confirm inline rename
    fireEvent.click(screen.getByRole('button', { name: 'New list' }));
    const renameInput = await screen.findByLabelText('Rename');
    fireEvent.change(renameInput, { target: { value: 'Home' } });
    fireEvent.keyDown(renameInput, { key: 'Enter' });
    await waitFor(() =>
      expect(screen.getByRole('heading', { name: 'Home' })).toBeTruthy(),
    );

    // Return to Tasks, open task detail, and move task to "Home"
    fireEvent.click(screen.getByRole('button', { name: /^Tasks/ }));
    await waitFor(() => expect(screen.getByText('Pay bills')).toBeTruthy());
    fireEvent.click(screen.getByText('Pay bills'));

    const detailAside = await screen.findByRole('complementary', { name: 'Task details' });
    fireEvent.click(within(detailAside).getByRole('button', { name: 'Move to…' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByText('ArchivedList')).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Home' }));

    await waitFor(() => {
      expect(within(screen.getByRole('main')).queryByText('Pay bills')).toBeNull();
    });

    // Navigate to Home list and verify "Pay bills" is present
    fireEvent.click(screen.getByRole('button', { name: /Home/ }));
    await waitFor(() => {
      expect(within(screen.getByRole('main')).getByText('Pay bills')).toBeTruthy();
    });

    // Re-open task detail in Home and move back to "No list" (Tasks)
    fireEvent.click(within(screen.getByRole('main')).getByText('Pay bills'));
    const detailAside2 = await screen.findByRole('complementary', { name: 'Task details' });
    fireEvent.click(within(detailAside2).getByRole('button', { name: 'Move to…' }));
    const dialog2 = await screen.findByRole('dialog');
    fireEvent.click(within(dialog2).getByRole('button', { name: 'No list' }));

    await waitFor(() => {
      expect(within(screen.getByRole('main')).queryByText('Pay bills')).toBeNull();
    });

    fireEvent.click(screen.getByRole('button', { name: /^Tasks/ }));
    await waitFor(() => {
      expect(within(screen.getByRole('main')).getByText('Pay bills')).toBeTruthy();
    });
  });

  it('AC-06 / FR-STP-01..08: adds 50 steps, completes 20, shows 20/50 without auto-completing task, and supports promote + delete/undo', async () => {
    const { services } = createTestServices();
    render(<App services={services} />);

    const quickAdd = (await screen.findByLabelText('Add a task')) as HTMLInputElement;
    fireEvent.change(quickAdd, { target: { value: 'Launch checklist' } });
    fireEvent.keyDown(quickAdd, { key: 'Enter' });

    const taskText = await screen.findByText('Launch checklist');
    fireEvent.click(taskText);

    const addStepInput = (await screen.findByLabelText('Add step')) as HTMLInputElement;
    for (let i = 1; i <= 50; i += 1) {
      fireEvent.change(addStepInput, { target: { value: `Step ${i}` } });
      fireEvent.keyDown(addStepInput, { key: 'Enter' });
      await waitFor(() => expect(addStepInput.value).toBe(''));
    }

    expect(document.activeElement).toBe(addStepInput);

    for (let i = 1; i <= 20; i += 1) {
      const stepCheckbox = screen.getByRole('checkbox', {
        name: `Mark step “Step ${i}” as completed`,
      });
      fireEvent.click(stepCheckbox);
      await waitFor(() => {
        expect(
          screen.getByRole('checkbox', {
            name: `Mark step “Step ${i}” as incomplete`,
          }),
        ).toBeTruthy();
      });
    }

    expect(screen.getByText('20/50')).toBeTruthy();
    const rowCheckbox = within(screen.getByRole('main')).getByRole('checkbox', {
      name: 'Mark “Launch checklist” as completed',
    });
    expect(rowCheckbox.getAttribute('aria-checked')).toBe('false');

    // Promote Step 50 to standalone task
    fireEvent.click(screen.getByRole('button', { name: 'More actions for step “Step 50”' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Promote to task' }));
    await waitFor(() => {
      expect(within(screen.getByRole('main')).getByText('Step 50')).toBeTruthy();
    });

    // Delete Step 49 and undo
    fireEvent.click(screen.getByRole('button', { name: 'More actions for step “Step 49”' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete step' }));
    await waitFor(() => expect(screen.getByText('Step deleted')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(screen.getByText('Step 49')).toBeTruthy());
  }, 15000);

  it('AC-14 / FR-NOT-01..03: treats HTML/script payloads as inert plain text and safely links URLs in Notes', async () => {
    const { services } = createTestServices();
    render(<App services={services} />);

    const xssTitle = '<script>window.__xss=1</script>';
    const quickAdd = await screen.findByLabelText('Add a task');
    fireEvent.change(quickAdd, { target: { value: xssTitle } });
    fireEvent.keyDown(quickAdd, { key: 'Enter' });

    const rowTitle = await screen.findByText(xssTitle);
    fireEvent.click(rowTitle);

    const notePayload = 'Check <img src=x onerror=alert(1)> and https://example.com/docs today.';
    const noteBox = (await screen.findByLabelText('Note')) as HTMLTextAreaElement;
    fireEvent.change(noteBox, { target: { value: notePayload } });
    fireEvent.blur(noteBox);

    await waitFor(() => {
      const link = screen.getByRole('link', { name: 'https://example.com/docs' });
      expect(link.getAttribute('href')).toBe('https://example.com/docs');
      expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    });

    expect(document.querySelector('script')).toBeNull();
    expect(document.querySelector('img')).toBeNull();
    expect(screen.getByText(/<img src=x onerror=alert\(1\)>/)).toBeTruthy();

    // Verify >9,000 char counter appears
    const clickableNote = screen.getByRole('textbox', { name: 'Note' });
    fireEvent.click(clickableNote);
    const activeNoteArea = (await screen.findByLabelText('Note')) as HTMLTextAreaElement;
    const longNote = 'a'.repeat(9005);
    fireEvent.change(activeNoteArea, { target: { value: longNote } });
    expect(screen.getByText('9,005 / 10,000')).toBeTruthy();
  });

  it('FR-GRP-01..04 / FR-TSK-06..07 / C-06 / C-12: manages groups, collapsed Completed section, and Undo snackbar cascades', async () => {
    const { services } = createTestServices();
    render(<App services={services} />);

    // Create a group, add a list inside it, and collapse/expand
    await screen.findByRole('heading', { name: 'Tasks' });
    fireEvent.click(screen.getByRole('button', { name: 'New group' }));
    const groupRenameInput = await screen.findByLabelText('Rename');
    fireEvent.change(groupRenameInput, { target: { value: 'Work' } });
    fireEvent.keyDown(groupRenameInput, { key: 'Enter' });

    await waitFor(() => expect(screen.getByText('Work')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: 'Add list to Work' }));
    const childListInput = await screen.findByLabelText('Rename');
    fireEvent.change(childListInput, { target: { value: 'Roadmap' } });
    fireEvent.keyDown(childListInput, { key: 'Enter' });
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Roadmap' })).toBeTruthy());

    // Add two tasks in Roadmap; complete one -> verify collapsed "Completed" disclosure
    const quickAdd = screen.getByLabelText('Add a task');
    fireEvent.change(quickAdd, { target: { value: 'Ship M3' } });
    fireEvent.keyDown(quickAdd, { key: 'Enter' });
    await waitFor(() => expect(screen.getByText('Ship M3')).toBeTruthy());

    fireEvent.click(screen.getByRole('checkbox', { name: 'Mark “Ship M3” as completed' }));
    const completedBtn = await screen.findByRole('button', { name: /Completed/ });
    expect(completedBtn.getAttribute('aria-expanded')).toBe('false');
    expect(within(screen.getByRole('main')).queryByText('Ship M3')).toBeNull();

    fireEvent.click(completedBtn);
    expect(completedBtn.getAttribute('aria-expanded')).toBe('true');
    expect(within(screen.getByRole('main')).getByText('Ship M3')).toBeTruthy();

    // Group collapse persists in localStorage
    fireEvent.click(screen.getByRole('button', { name: 'Collapse Work' }));
    expect(screen.getByRole('button', { name: 'Expand Work' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Expand Work' }));

    // Delete group "Work" -> Undo snackbar shows cascade counts and Undo restores group, list, and task
    fireEvent.click(screen.getByRole('button', { name: 'Group options' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));

    await waitFor(() => {
      expect(screen.getByText('Group, 1 list, and 1 task deleted')).toBeTruthy();
    });
    expect(screen.queryByText('Work')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    await waitFor(() => {
      expect(screen.getByText('Work')).toBeTruthy();
      expect(screen.getByText('Roadmap')).toBeTruthy();
    });
  });
});
