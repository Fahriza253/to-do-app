// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../../src/App.tsx";
import type { List, Task } from "../../src/domain/index.ts";
import { createTestServices } from "../fakes/test-app-services.ts";

vi.mock("virtual:pwa-register", () => ({
  registerSW: () => async () => {},
}));

function makeList(
  overrides: Partial<List> & { id: string; name: string },
): List {
  const now = "2026-11-14T08:00:00.000Z";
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

function makeTask(
  overrides: Partial<Task> & { id: string; title: string },
): Task {
  const now = "2026-11-14T08:00:00.000Z";
  return {
    listId: null,
    note: "",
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

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

describe("ui/Async AppServices race guards & deleted-list redirect", () => {
  beforeEach(() => {
    window.location.hash = "#/tasks";
    localStorage.clear();
    Object.defineProperty(window, "matchMedia", {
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

  it("surfaces IndexedDB access denial and recovers after an explicit retry", async () => {
    const { services } = createTestServices();
    const originalGetWorkspaceFrame = services.getWorkspaceFrame.bind(services);
    const getWorkspaceFrame = vi
      .spyOn(services, "getWorkspaceFrame")
      .mockRejectedValueOnce(
        new DOMException(
          "The user denied permission to access the database.",
          "UnknownError",
        ),
      );

    render(<App services={services} />);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/database/i);
    expect(getWorkspaceFrame).toHaveBeenCalledTimes(1);

    fireEvent.focus(window);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(getWorkspaceFrame).toHaveBeenCalledTimes(1);

    getWorkspaceFrame.mockImplementation(originalGetWorkspaceFrame);
    fireEvent.click(screen.getByRole("button", { name: /retry/i }));
    await screen.findByRole("navigation");
    expect(getWorkspaceFrame).toHaveBeenCalledTimes(2);
  });

  it("redirects to Tasks only when the active list view resolves with list === null, and ignores stale out-of-order list & detail responses", async () => {
    const listA = makeList({ id: "l-a", name: "Alpha", position: 1000 });
    const listB = makeList({ id: "l-b", name: "Beta", position: 2000 });
    const tA = makeTask({
      id: "t-a",
      listId: "l-a",
      title: "Alpha task",
      position: 1000,
    });
    const tB1 = makeTask({
      id: "t-b1",
      listId: "l-b",
      title: "Beta one",
      position: 1000,
    });
    const tB2 = makeTask({
      id: "t-b2",
      listId: "l-b",
      title: "Beta two",
      position: 2000,
    });

    const { services } = createTestServices({
      lists: [listA, listB],
      tasks: [tA, tB1, tB2],
    });

    const origGetListView = services.getListView.bind(services);
    const listAGate =
      deferred<Awaited<ReturnType<typeof services.getListView>>>();
    let holdListA = false;

    const getListViewSpy = vi
      .spyOn(services, "getListView")
      .mockImplementation(async (listId) => {
        const res = await origGetListView(listId);
        if (listId === "l-a" && holdListA) {
          await listAGate.promise;
        }
        return res;
      });

    render(<App services={services} />);
    const sidebar = await screen.findByRole("navigation");

    // Hold Alpha response, click Alpha, then immediately switch to Beta before Alpha resolves
    holdListA = true;
    fireEvent.click(within(sidebar).getByText("Alpha"));
    fireEvent.click(within(sidebar).getByText("Beta"));

    // Beta resolves first and stays active without misfiring fallback redirect
    await screen.findByRole("heading", { name: "Beta", level: 1 });
    expect(window.location.hash).toBe("#/list/l-b");
    expect(screen.getByText("Beta one")).toBeTruthy();

    // Even when stale Alpha resolves late, Beta remains displayed
    listAGate.resolve(await origGetListView("l-a"));
    await waitFor(() => expect(getListViewSpy).toHaveBeenCalledTimes(2));
    expect(
      screen.getByRole("heading", { name: "Beta", level: 1 }).textContent,
    ).toBe("Beta");
    expect(screen.queryByText("Alpha task")).toBeNull();

    // Out-of-order TaskDetail responses: click Beta one (held), then Beta two -> Beta two wins
    const origGetDetail = services.getTaskDetail.bind(services);
    const detailB1Gate = deferred<void>();
    vi.spyOn(services, "getTaskDetail").mockImplementation(async (taskId) => {
      const res = await origGetDetail(taskId);
      if (taskId === "t-b1") {
        await detailB1Gate.promise;
      }
      return res;
    });

    fireEvent.click(screen.getByText("Beta one"));
    fireEvent.click(screen.getByText("Beta two"));

    const detail = await screen.findByRole("complementary", {
      name: "Task details",
    });
    expect(within(detail).getByDisplayValue("Beta two")).toBeTruthy();

    detailB1Gate.resolve();
    await new Promise((r) => setTimeout(r, 10));
    expect(
      within(
        screen.getByRole("complementary", { name: "Task details" }),
      ).getByDisplayValue("Beta two"),
    ).toBeTruthy();

    // Navigating directly to a missing list redirects cleanly to Tasks
    window.location.hash = "#/list/nonexistent";
    fireEvent(window, new HashChangeEvent("hashchange"));
    await screen.findByRole("heading", { name: "Tasks", level: 1 });
    expect(window.location.hash).toBe("#/tasks");
  });
});
