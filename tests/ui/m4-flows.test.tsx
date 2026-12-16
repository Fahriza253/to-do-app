// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App.tsx';
import type { List, Task } from '../../src/domain/index.ts';
import { createTestServices } from '../fakes/test-app-services.ts';

vi.mock('virtual:pwa-register', () => ({
  registerSW: () => async () => {},
}));

function makeList(overrides: Partial<List> & { id: string; name: string }): List {
  const now = '2026-11-14T08:00:00.000Z';
  return {
    groupId: null,
    position: 1000,
    deletedAt: null,
    deletionBatchId: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeTask(overrides: Partial<Task> & { id: string; title: string }): Task {
  const now = '2026-11-14T08:00:00.000Z';
  return {
    listId: null,
    note: '',
    isCompleted: false,
    completedAt: null,
    dueDate: null,
    dueTime: null,
    reminderAt: null,
    reminderFiredAt: null,
    position: 1000,
    deletedAt: null,
    deletionBatchId: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('ui/M4 Time flows (FR-REM, FR-DUE, FR-VEW-02/03/06, BR-06..10/13/15/17, AC-07..10)', () => {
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

  it('AC-07 / FR-REM-01..03 / BR-07..08: shows "Later today" at 14:10, rejects past custom time inline, and omits "Later today" at 22:30', async () => {
    const task = makeTask({
      id: 't1',
      title: 'Call dentist',
    });

    const first = createTestServices(
      { tasks: [task] },
      { initialIso: '2026-11-14T14:10:00.000Z', timeZone: 'UTC' },
    );

    render(<App services={first.services} />);
    fireEvent.click(await screen.findByText('Call dentist'));

    const detail = await screen.findByRole('complementary', { name: 'Task details' });
    fireEvent.click(within(detail).getByRole('button', { name: 'Remind me' }));

    const menu = await screen.findByRole('menu', { name: 'Remind me' });
    expect(within(menu).getByRole('menuitem', { name: /Later today/ })).toBeTruthy();
    expect(within(menu).getByRole('menuitem', { name: /Tomorrow/ })).toBeTruthy();
    expect(within(menu).getByRole('menuitem', { name: /Next week/ })).toBeTruthy();
    expect(within(menu).getByRole('menuitem', { name: 'Pick a date & time' })).toBeTruthy();

    // Open custom picker and submit a past time -> BR-08 inline error, nothing saved
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Pick a date & time' }));
    const picker = await screen.findByRole('dialog', { name: 'Pick a date & time' });
    const timeInput = within(picker).getByLabelText('Time') as HTMLInputElement;
    fireEvent.change(timeInput, { target: { value: '12:00' } });
    fireEvent.click(within(picker).getByRole('button', { name: 'Save' }));

    await waitFor(() => {
      expect(within(picker).getByRole('alert').textContent).toContain(
        'Choose a time in the future.',
      );
    });
    const afterInvalid = await first.repository.getSnapshot();
    expect(afterInvalid.tasks[0]?.reminderAt).toBeNull();

    // Close picker and re-test at 22:30 -> Later today is omitted
    cleanup();
    const lateNight = createTestServices(
      { tasks: [task] },
      { initialIso: '2026-11-14T22:30:00.000Z', timeZone: 'UTC' },
    );
    render(<App services={lateNight.services} />);
    fireEvent.click(await screen.findByText('Call dentist'));
    const lateDetail = await screen.findByRole('complementary', { name: 'Task details' });
    fireEvent.click(within(lateDetail).getByRole('button', { name: 'Remind me' }));
    const lateMenu = await screen.findByRole('menu', { name: 'Remind me' });
    expect(within(lateMenu).queryByRole('menuitem', { name: /Later today/ })).toBeNull();
    expect(within(lateMenu).getByRole('menuitem', { name: /Tomorrow/ })).toBeTruthy();
  });

  it('AC-08 / FR-REM-06 / BR-15: shows Missed reminders banner on open/focus and clears on dismiss or task open', async () => {
    const tMissed1 = makeTask({
      id: 't1',
      title: 'Take vitamins',
      position: 1000,
      reminderAt: '2026-11-14T09:00:00.000Z',
      reminderFiredAt: null,
    });
    const tMissed2 = makeTask({
      id: 't2',
      title: 'Send invoice',
      position: 2000,
      reminderAt: '2026-11-14T10:00:00.000Z',
      reminderFiredAt: null,
    });

    const { services, repository } = createTestServices(
      {
        tasks: [tMissed1, tMissed2],
      },
      { initialIso: '2026-11-14T14:10:00.000Z', timeZone: 'UTC' },
    );

    render(<App services={services} />);

    const banner = await screen.findByRole('region', { name: 'Missed reminders' });
    expect(within(banner).getByText('2 missed reminders')).toBeTruthy();
    expect(within(banner).getByText('Take vitamins')).toBeTruthy();
    expect(within(banner).getByText('Send invoice')).toBeTruthy();

    // Dismissing one task leaves the other and updates reminderFiredAt
    fireEvent.click(
      within(banner).getByRole('button', { name: 'Dismiss reminder for “Take vitamins”' }),
    );
    await waitFor(() => {
      expect(within(banner).getByText('1 missed reminder')).toBeTruthy();
    });

    // Opening the remaining missed task clears the banner and opens detail
    fireEvent.click(
      within(banner).getByRole('button', { name: 'Open task “Send invoice”' }),
    );
    await waitFor(() => {
      expect(screen.queryByRole('region', { name: 'Missed reminders' })).toBeNull();
      expect(screen.getByRole('complementary', { name: 'Task details' })).toBeTruthy();
    });

    const snap = await repository.getSnapshot();
    expect(snap.tasks.every((t) => t.reminderFiredAt !== null)).toBe(true);
  });

  it('AC-09 / FR-REM-05 / FR-REM-07 / FR-REM-08: requests permission once, handles denied notice, schedules when granted, opens on notification click, and cancels on complete', async () => {
    const task = makeTask({
      id: 't1',
      title: 'Water plants',
    });

    // 1. Denied permission flow (FR-REM-07): reminder saves and shows C-11b notice
    const deniedCtx = createTestServices(
      { tasks: [task] },
      { initialIso: '2026-11-14T14:10:00.000Z', timeZone: 'UTC' },
    );
    deniedCtx.notificationScheduler.permission = 'default';
    deniedCtx.notificationScheduler.nextPermissionAfterRequest = 'denied';

    render(<App services={deniedCtx.services} />);
    fireEvent.click(await screen.findByText('Water plants'));
    const deniedDetail = await screen.findByRole('complementary', { name: 'Task details' });
    fireEvent.click(within(deniedDetail).getByRole('button', { name: 'Remind me' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Later today/ }));

    await waitFor(async () => {
      expect(deniedCtx.notificationScheduler.requestCalls).toBe(1);
      expect(deniedCtx.notificationScheduler.scheduled.has('t1')).toBe(false);
      expect(
        within(deniedDetail).getByText(/Notifications are off\. Your reminder is saved/),
      ).toBeTruthy();
      const snap = await deniedCtx.repository.getSnapshot();
      expect(snap.tasks[0]?.reminderAt).toBe('2026-11-14T17:10:00.000Z');
    });

    // 2. Granted permission flow (AC-09, FR-REM-05, FR-REM-08): schedules, opens on click, cancels on completion
    cleanup();
    const grantedCtx = createTestServices(
      { tasks: [task] },
      { initialIso: '2026-11-14T14:10:00.000Z', timeZone: 'UTC' },
    );
    grantedCtx.notificationScheduler.permission = 'default';
    grantedCtx.notificationScheduler.nextPermissionAfterRequest = 'granted';

    render(<App services={grantedCtx.services} />);
    fireEvent.click(await screen.findByText('Water plants'));
    const detail = await screen.findByRole('complementary', { name: 'Task details' });
    fireEvent.click(within(detail).getByRole('button', { name: 'Remind me' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Later today/ }));

    await waitFor(() => {
      expect(grantedCtx.notificationScheduler.requestCalls).toBe(1);
      expect(grantedCtx.notificationScheduler.scheduled.has('t1')).toBe(true);
    });

    // Closing detail and simulating notification click re-opens task (FR-REM-05)
    fireEvent.click(within(detail).getByRole('button', { name: 'Close' }));
    await waitFor(() => {
      expect(screen.queryByRole('complementary', { name: 'Task details' })).toBeNull();
    });
    grantedCtx.triggerOpenTask('t1');
    await screen.findByRole('complementary', { name: 'Task details' });

    // Completing task cancels pending scheduled notification (AC-09)
    const checkbox = within(screen.getByRole('main')).getByRole('checkbox', {
      name: 'Mark “Water plants” as completed',
    });
    fireEvent.click(checkbox);
    await waitFor(() => {
      expect(grantedCtx.notificationScheduler.scheduled.has('t1')).toBe(false);
      expect(grantedCtx.notificationScheduler.cancelledIds).toContain('t1');
    });
  });

  it('AC-10 / FR-VEW-02,03,06 / FR-DUE-01..05 / BR-09,10,13,17: Today & Upcoming sections, overdue distinction, list attribution, quick add context, and due/reminder independence', async () => {
    const workList = makeList({
      id: 'list-work',
      name: 'Work',
    });
    const tYesterday = makeTask({
      id: 't-yest',
      listId: workList.id,
      title: 'Overdue yesterday',
      position: 1000,
      dueDate: '2026-11-13',
      dueTime: null,
    });
    const tMorningOverdue = makeTask({
      id: 't-0800',
      listId: null,
      title: 'Overdue 08:00',
      position: 2000,
      dueDate: '2026-11-14',
      dueTime: '08:00',
    });
    const tTodayNoTime = makeTask({
      id: 't-today',
      listId: workList.id,
      title: 'Due today anytime',
      position: 3000,
      dueDate: '2026-11-14',
      dueTime: null,
    });
    const tTomorrow = makeTask({
      id: 't-tmw',
      listId: workList.id,
      title: 'Prepare deck',
      position: 4000,
      dueDate: '2026-11-15',
      dueTime: '09:30',
    });

    const { services, repository } = createTestServices(
      {
        lists: [workList],
        tasks: [tYesterday, tMorningOverdue, tTodayNoTime, tTomorrow],
      },
      { initialIso: '2026-11-14T14:00:00.000Z', timeZone: 'UTC' },
    );

    render(<App services={services} />);

    // Navigate to Today view (AC-10)
    fireEvent.click(await screen.findByRole('button', { name: /^Today/ }));
    await screen.findByRole('heading', { name: 'Today', level: 1 });

    const overdueSection = screen.getByRole('region', { name: 'Overdue' });
    const todaySection = screen.getByRole('region', { name: 'Today' });

    expect(within(overdueSection).getByText('Overdue yesterday')).toBeTruthy();
    expect(within(overdueSection).getByText('Overdue 08:00')).toBeTruthy();
    expect(within(overdueSection).getByText('Work')).toBeTruthy();

    expect(within(todaySection).getByText('Due today anytime')).toBeTruthy();
    expect(within(todaySection).queryByText('Overdue 08:00')).toBeNull();
    expect(within(todaySection).getByText('Work')).toBeTruthy();

    // BR-13: Quick add in Today sets dueDate = today
    const quickAddToday = screen.getByLabelText('Add a task') as HTMLInputElement;
    fireEvent.change(quickAddToday, { target: { value: 'Quick today item' } });
    fireEvent.keyDown(quickAddToday, { key: 'Enter' });
    await waitFor(() => {
      expect(within(todaySection).getByText('Quick today item')).toBeTruthy();
    });

    // Navigate to Upcoming view (FR-VEW-03, FR-VEW-06)
    fireEvent.click(screen.getByRole('button', { name: /^Upcoming/ }));
    await screen.findByRole('heading', { name: 'Upcoming', level: 1 });
    const tomorrowGroup = screen.getByRole('region', { name: 'Tomorrow' });
    expect(within(tomorrowGroup).getByText('Prepare deck')).toBeTruthy();
    expect(within(tomorrowGroup).getByText('Work')).toBeTruthy();

    // BR-13: Quick add in Upcoming sets dueDate = tomorrow
    const quickAddUpcoming = screen.getByLabelText('Add a task') as HTMLInputElement;
    fireEvent.change(quickAddUpcoming, { target: { value: 'Quick tomorrow item' } });
    fireEvent.keyDown(quickAddUpcoming, { key: 'Enter' });
    await waitFor(() => {
      expect(within(tomorrowGroup).getByText('Quick tomorrow item')).toBeTruthy();
    });

    // BR-09 & FR-DUE-05: Set reminder on "Prepare deck", then remove due date -> reminder stays intact
    fireEvent.click(within(tomorrowGroup).getByText('Prepare deck'));
    const detail = await screen.findByRole('complementary', { name: 'Task details' });
    fireEvent.click(within(detail).getByRole('button', { name: 'Remind me' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Tomorrow/ }));

    await waitFor(() => {
      expect(within(detail).getByRole('button', { name: 'Remove reminder' })).toBeTruthy();
    });

    fireEvent.click(within(detail).getByRole('button', { name: 'Remove due date' }));
    await waitFor(async () => {
      const snap = await repository.getSnapshot();
      const updated = snap.tasks.find((t) => t.id === 't-tmw');
      expect(updated?.dueDate).toBeNull();
      expect(updated?.dueTime).toBeNull();
      expect(updated?.reminderAt).not.toBeNull();
    });
  });
});
