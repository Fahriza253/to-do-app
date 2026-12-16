# Todo app: product requirements (MVP)

| | |
| --- | --- |
| Version | 1.0 (MVP) |
| Status | Approved for implementation |
| Document language | English (the app UI is Indonesian and English) |
| Visual design | [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) |

## Who should read this

Product owners, designers, and developers building the MVP. The spec says what the app does, how data is stored and related, and how screens are laid out. Stable requirement IDs (for example `FR-TSK-03`, `BR-04`, `AC-07`) tie features to tests and implementation notes.

Colors, typography, and component styling are defined in **DESIGN_SYSTEM.md**. Here you get behavior, structure, and Microsoft To Do-style layout and interaction patterns. Implementations should still centralize styling in design tokens or CSS variables so themes can change without rewriting components.

## How to use this document

1. Requirement IDs stay fixed once published. Use them in tests, commits, and comments when you need a precise reference.
2. **MUST**, **SHOULD**, and **MAY** follow RFC 2119: required for MVP, expected unless you document an exception, optional.
3. If a requirement is unclear, choose the simplest interpretation that fits Section 2 (goals) and Section 10 (technical constraints), note it under Section 12, and confirm with the product owner when it affects user-visible behavior.
4. Section 12 lists defaults for open product questions. Those defaults stand until the product owner changes them.

---

## 1. Overview

### 1.1 What we are building

A fast, offline-first to-do app for everyday use. You can organize work in groups, lists, tasks, and steps, but none of that is required up front: open the app, type a task, press Enter.

```
Group            (optional container of lists)
 └─ List         (optional container of tasks)
     └─ Task     (the main to-do item)
         └─ Step (a to-do inside a task)
```

### 1.2 Who it is for

Anyone who wants a light personal task manager: students, professionals, households. No technical background required.

### 1.3 Platforms

| Phase | Platform                                                              |
| ----- | --------------------------------------------------------------------- |
| MVP   | **Web app (primary)**, installable as a PWA, fully functional offline |
| Next  | Mobile and desktop via **Tauri 2** (wrapping the same web codebase)   |

The MVP ships only the web app. The architecture must still allow a later Tauri wrapper around the same codebase (Section 10).

---

## 2. Goals and non-goals

### 2.1 Goals

- **G1. Zero friction:** open the app and add a task in one step. No setup wizard.
- **G2. Easy organization:** create, rename, move, and delete groups, lists, and tasks with drag and drop and a "Move to" menu.
- **G3. Offline-first:** every MVP feature works without a network. No backend.
- **G4. Readable, portable code:** strict TypeScript layering and a pure domain layer that could be translated to another language later.
- **G5. One codebase, many shells:** web and PWA now; room for Tauri desktop and mobile later.

### 2.2 Out of scope for the MVP (summary)

No accounts, cloud sync, sharing, recurring tasks, priorities, tags, attachments, rich notes, nested steps, calendars, widgets, imports from other apps, analytics, or server components. Section 11 has the full list.

---

## 3. Glossary

User-facing names for the MVP. UI copy in English and Indonesian should match these ideas (see [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) section 10.5 for suggested translations).

| Term | Definition |
| --- | --- |
| Group | Optional sidebar folder that holds lists. |
| List | Optional bucket for tasks. Can sit at the root or inside a group. |
| Task | The main to-do item. Can stand alone without a list. |
| Standalone task | A task with no list (`listId = null`). Shown in the **Tasks** smart view. |
| Step | A checklist item inside one task. Steps are not separate tasks and do not go to Trash on their own. |
| Smart view | A built-in screen (Tasks, Today, Upcoming, Trash), not something the user creates. It cannot be renamed or deleted. |
| Soft delete | Set `deletedAt` so the item moves to Trash and can be restored. |
| Purge | Remove data permanently. Cannot be undone. |
| Reminder | A "Remind me" alert at one exact moment in time. |
| Due date | The day (and optional time) the work is due. Separate from reminders. |
| Local date/time | Calendar and clock in the device's timezone. |

---

## 4. User stories

| ID | As a user, I want to... | So that... |
| --- | --- | --- |
| US-01 | add a task without choosing a list or group | I can capture a thought immediately |
| US-02 | create lists and groups when I need structure                  | I can organize related tasks           |
| US-03 | drag a task into a list, or use a "Move to" menu               | organizing is quick on any device      |
| US-04 | split a task into steps                                        | I can track progress inside a big task |
| US-05 | set a reminder with quick presets or a custom date             | I do not forget a task                 |
| US-06 | set a due date (with optional time)                            | I know what is overdue or coming up    |
| US-07 | write a note on a task                                         | I can keep details and context         |
| US-08 | see what is due today and what is upcoming                     | I can plan my day                      |
| US-09 | delete things without fear and restore them                    | mistakes are recoverable               |
| US-10 | use the app with no internet                                   | it works anywhere                      |
| US-11 | export and import my data                                      | I can back up or move my data          |
| US-12 | switch between Indonesian and English, and light and dark mode | the app fits my preference             |

---

## 5. Domain model

Groups, lists, tasks, and steps are plain data records. Rules live in pure functions (Section 10), not on the objects themselves.

### 5.1 Common Conventions

- **`id`**: string, client-generated, globally unique (ULID or UUID, generated through an injectable `IdGenerator`).
- **Timestamps** (`createdAt`, `updatedAt`, `deletedAt`, `completedAt`, `reminderAt`, `reminderFiredAt`): ISO 8601 strings in **UTC** (for example `2026-11-14T09:00:00.000Z`), or `null` when unset.
- **`position`**: number used for manual ordering within a container (see BR-11).
- **`deletedAt`**: `null` means active. A non-null value means the entity is in Trash.
- Every entity carries `createdAt` and `updatedAt` so cloud sync can be added later without migrating the model.

### 5.2 Entities

#### Group

| Field                    | Type           | Rules                                                             |
| ------------------------ | -------------- | ----------------------------------------------------------------- |
| `id`                     | string         | required                                                          |
| `name`                   | string         | 1 to 100 chars after trim                                         |
| `position`               | number         | order among groups and ungrouped lists in the sidebar (see BR-11) |
| `createdAt`, `updatedAt` | string         | required                                                          |
| `deletedAt`              | string \| null |                                                                   |
| `deletionBatchId`        | string \| null | see BR-03                                                         |

#### List

| Field                    | Type           | Rules                                                              |
| ------------------------ | -------------- | ------------------------------------------------------------------ |
| `id`                     | string         | required                                                           |
| `groupId`                | string \| null | `null` = list is not in any group                                  |
| `name`                   | string         | 1 to 100 chars after trim                                          |
| `position`               | number         | order within its group (or among root items when `groupId = null`) |
| `createdAt`, `updatedAt` | string         | required                                                           |
| `deletedAt`              | string \| null |                                                                    |
| `deletionBatchId`        | string \| null |                                                                    |

#### Task

| Field                    | Type           | Rules                                                                                          |
| ------------------------ | -------------- | ---------------------------------------------------------------------------------------------- |
| `id`                     | string         | required                                                                                       |
| `listId`                 | string \| null | `null` = standalone task                                                                       |
| `title`                  | string         | 1 to 500 chars after trim                                                                      |
| `isCompleted`            | boolean        | default `false`                                                                                |
| `completedAt`            | string \| null | set when completed, cleared when un-completed                                                  |
| `note`                   | string         | plain text, 0 to 10,000 chars, default `""`                                                    |
| `dueDate`                | string \| null | local date `YYYY-MM-DD`                                                                        |
| `dueTime`                | string \| null | local time `HH:mm`; only allowed when `dueDate` is set                                         |
| `reminderAt`             | string \| null | absolute instant (UTC)                                                                         |
| `reminderFiredAt`        | string \| null | when the reminder was delivered or acknowledged; reset to `null` whenever `reminderAt` changes |
| `position`               | number         | order within its list (or among standalone tasks)                                              |
| `createdAt`, `updatedAt` | string         | required                                                                                       |
| `deletedAt`              | string \| null |                                                                                                |
| `deletionBatchId`        | string \| null |                                                                                                |

> Due date and due time are "floating" local values (the same calendar day wherever you are). `reminderAt` is one absolute instant in UTC. Keep both representations; do not fold them into a single field.

#### Step

| Field                    | Type    | Rules                                     |
| ------------------------ | ------- | ----------------------------------------- |
| `id`                     | string  | required                                  |
| `taskId`                 | string  | required, must reference an existing task |
| `title`                  | string  | 1 to 500 chars after trim                 |
| `isCompleted`            | boolean | default `false`                           |
| `position`               | number  | order within the task                     |
| `createdAt`, `updatedAt` | string  | required                                  |

Steps have **no** `deletedAt`; they follow the lifecycle of their task (see BR-03).

#### Settings (single record)

| Field           | Type                                | Default                                 |
| --------------- | ----------------------------------- | --------------------------------------- |
| `locale`        | `"en"` \| `"id"`                    | device language if `id`, otherwise `en` |
| `theme`         | `"light"` \| `"dark"` \| `"system"` | `"system"`                              |
| `schemaVersion` | number                              | current schema version                  |

### 5.3 Relationships and Invariants

- `Group 1 ── 0..* List`, `List 1 ── 0..* Task`, `Task 1 ── 0..* Step`.
- A list MAY have no group. A task MAY have no list. A group MAY be empty. A list MAY be empty. A task MAY have no steps. The number of steps per task is unlimited.
- **INV-1:** an active entity MUST NOT reference a soft-deleted or non-existent parent (except through the detaching rule in BR-04).
- **INV-2:** a step always references an existing task.
- **INV-3:** `dueTime` is non-null only if `dueDate` is non-null.
- **INV-4:** names and titles are stored trimmed. Duplicate names are allowed.

---

## 6. Functional requirements

The tables below are the MVP feature checklist. IDs stay stable for traceability.

### 6.1 Groups (`FR-GRP`)

| ID        | Requirement                                                                                                                                                                                  | Priority |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| FR-GRP-01 | The user can create a group from the sidebar ("New group"). The group is created with the default name "New group" and enters inline rename mode immediately.                                | MUST     |
| FR-GRP-02 | The user can rename a group (inline).                                                                                                                                                        | MUST     |
| FR-GRP-03 | The user can delete a group. This soft-deletes the group and all its lists and their tasks (BR-03). A confirmation message states how many lists and tasks are affected and offers **Undo**. | MUST     |
| FR-GRP-04 | The user can expand and collapse a group in the sidebar. The expanded/collapsed state persists.                                                                                              | MUST     |
| FR-GRP-05 | The user can reorder groups (drag and drop, plus "Move up/Move down" for accessibility).                                                                                                     | MUST     |
| FR-GRP-06 | A group can be empty.                                                                                                                                                                        | MUST     |

### 6.2 Lists (`FR-LST`)

| ID        | Requirement                                                                                                               | Priority |
| --------- | ------------------------------------------------------------------------------------------------------------------------- | -------- |
| FR-LST-01 | The user can create a list from the sidebar ("New list"). Default name "New list", inline rename immediately.             | MUST     |
| FR-LST-02 | The user can create a list directly inside a group (for example a "+" action on the group row).                           | MUST     |
| FR-LST-03 | A list MAY exist without a group.                                                                                         | MUST     |
| FR-LST-04 | The user can rename a list (inline).                                                                                      | MUST     |
| FR-LST-05 | The user can delete a list. This soft-deletes the list and all its tasks (BR-03), with confirmation and **Undo**.         | MUST     |
| FR-LST-06 | The user can move a list into a group, between groups, or out of a group, using drag and drop **and** a "Move to" menu.   | MUST     |
| FR-LST-07 | The user can reorder lists within a group or at the root level.                                                           | MUST     |
| FR-LST-08 | Dragging a list onto another ungrouped list SHOULD create a new group containing both (same behavior as Microsoft To Do). | SHOULD   |
| FR-LST-09 | A list shows a count of its incomplete tasks in the sidebar.                                                              | SHOULD   |

### 6.3 Tasks (`FR-TSK`)

| ID        | Requirement                                                                                                                                                                                                                           | Priority |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| FR-TSK-01 | The user can create a task with only a title, from a persistent "Add a task" input at the top (or bottom) of any task view. Pressing Enter creates the task and keeps focus in the input for rapid entry.                             | MUST     |
| FR-TSK-02 | A task can be created without any group or list (standalone). No setup step is ever required before creating a task.                                                                                                                  | MUST     |
| FR-TSK-03 | Where a new task is placed depends on the current view (BR-13).                                                                                                                                                                       | MUST     |
| FR-TSK-04 | The user can edit a task's title, note, due date, reminder, and steps in a detail panel. All edits auto-save (no explicit Save button).                                                                                               | MUST     |
| FR-TSK-05 | The user can mark a task complete or incomplete via a checkbox, from both the list row and the detail panel.                                                                                                                          | MUST     |
| FR-TSK-06 | Completed tasks are shown in a collapsible "Completed" section at the bottom of each task view, collapsed by default.                                                                                                                 | MUST     |
| FR-TSK-07 | The user can delete a task (soft delete) with **Undo**.                                                                                                                                                                               | MUST     |
| FR-TSK-08 | The user can move a task to a list, between lists, or to "no list" (standalone), via drag and drop (onto a list in the sidebar) **and** a "Move to" menu.                                                                             | MUST     |
| FR-TSK-09 | The user can reorder tasks within a list or within the standalone view (drag and drop, plus keyboard alternative).                                                                                                                    | MUST     |
| FR-TSK-10 | Each task row shows: checkbox, title, and compact indicators when set: step progress (for example "2/5"), due date (styled differently when overdue), reminder icon, note icon, and the list name when the view spans multiple lists. | MUST     |
| FR-TSK-11 | The user can edit a task's title directly in the list row (click or tap to open the detail panel; title editable in the panel).                                                                                                       | MUST     |

### 6.4 Steps (`FR-STP`)

| ID        | Requirement                                                                                                                                       | Priority |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| FR-STP-01 | The user can add any number of steps to a task. An "Add step" input in the detail panel creates a step on Enter and keeps focus for rapid entry.  | MUST     |
| FR-STP-02 | The user can complete and un-complete a step with a checkbox.                                                                                     | MUST     |
| FR-STP-03 | The user can edit a step's title inline.                                                                                                          | MUST     |
| FR-STP-04 | The user can delete a step. Steps are removed immediately with a short-lived **Undo** (in-session only; steps do not go to Trash).                | MUST     |
| FR-STP-05 | The user can reorder steps (drag and drop, plus keyboard alternative).                                                                            | MUST     |
| FR-STP-06 | The user can promote a step to a standalone task via a step menu ("Promote to task"). The new task is placed in the same list as the parent task. | MAY      |
| FR-STP-07 | Completing all steps does **not** complete the task automatically.                                                                                | MUST     |
| FR-STP-08 | Completing a task does **not** change the state of its steps.                                                                                     | MUST     |

### 6.5 Remind Me (`FR-REM`)

| ID        | Requirement                                                                                                                                                                                                                                              | Priority |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| FR-REM-01 | The task detail panel has a "Remind me" control offering: **Later today**, **Tomorrow**, **Next week**, **Pick a date & time**.                                                                                                                          | MUST     |
| FR-REM-02 | Preset times are computed per BR-07.                                                                                                                                                                                                                     | MUST     |
| FR-REM-03 | "Pick a date & time" opens a date picker and a time picker. Past date-times are rejected with an inline message (BR-08).                                                                                                                                 | MUST     |
| FR-REM-04 | The user can change or remove a reminder. A task has at most one reminder.                                                                                                                                                                               | MUST     |
| FR-REM-05 | When a reminder is due, the app shows a **local notification** (no server involved). The notification contains the task title and, when the platform supports it, an action to open the task.                                                            | MUST     |
| FR-REM-06 | Reminders not delivered while the app was closed or unable to run (platform limits, see NFR-REM) MUST appear in a "Missed reminders" banner the next time the app opens (BR-15).                                                                         | MUST     |
| FR-REM-07 | Notification permission is requested **contextually** (the first time the user sets a reminder), not on first launch. If permission is denied, the reminder is still saved, an inline explanation is shown, and the in-app fallback (FR-REM-06) applies. | MUST     |
| FR-REM-08 | Completing, deleting, or purging a task cancels its pending notification (BR-06).                                                                                                                                                                        | MUST     |

### 6.6 Due Date (`FR-DUE`)

| ID        | Requirement                                                                                                                   | Priority |
| --------- | ----------------------------------------------------------------------------------------------------------------------------- | -------- |
| FR-DUE-01 | The task detail panel has an "Add due date" control with quick options (Today, Tomorrow, Next week) and a custom date picker. | MUST     |
| FR-DUE-02 | An optional due **time** can be added after a date is chosen.                                                                 | MUST     |
| FR-DUE-03 | The user can change or remove the due date (removing the date also removes the time).                                         | MUST     |
| FR-DUE-04 | Overdue tasks (BR-10) are visually distinguished in every view that lists them.                                               | MUST     |
| FR-DUE-05 | Due date is independent from the reminder: setting one never changes the other.                                               | MUST     |

### 6.7 Notes (`FR-NOT`)

| ID        | Requirement                                                                                                              | Priority |
| --------- | ------------------------------------------------------------------------------------------------------------------------ | -------- |
| FR-NOT-01 | The task detail panel has a multi-line plain-text note field.                                                            | MUST     |
| FR-NOT-02 | The note auto-saves (debounced) and on blur.                                                                             | MUST     |
| FR-NOT-03 | Notes are rendered as plain text. HTML and Markdown are never interpreted (prevents injection). URLs MAY be auto-linked. | MUST     |

### 6.8 Smart Views (`FR-VEW`)

| ID        | Requirement                                                                                                                                      | Priority |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------- |
| FR-VEW-01 | **Tasks** view: all active **standalone** tasks (`listId = null`). Displayed at the top of the sidebar. See Open Question OQ-01 about the label. | MUST     |
| FR-VEW-02 | **Today** view: all incomplete active tasks with `dueDate <= today`, in two sections: "Overdue" (before today) and "Today".                      | MUST     |
| FR-VEW-03 | **Upcoming** view: all incomplete active tasks with `dueDate > today`, grouped by date (Tomorrow, then dated groups, sorted ascending).          | MUST     |
| FR-VEW-04 | **Trash** view: see 6.9.                                                                                                                         | MUST     |
| FR-VEW-05 | Each smart view shows a count of relevant tasks in the sidebar.                                                                                  | SHOULD   |
| FR-VEW-06 | Tasks in Today and Upcoming show their list name (or none if standalone).                                                                        | MUST     |

### 6.9 Trash and Restore (`FR-TRS`)

| ID        | Requirement                                                                                                                                                                                   | Priority |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| FR-TRS-01 | Deleting a group, list, or task is a soft delete (BR-03).                                                                                                                                     | MUST     |
| FR-TRS-02 | The Trash view lists soft-deleted groups, lists, and tasks, each with its deletion date. Items deleted together in one cascade are displayed as one entry (the parent) with a children count. | MUST     |
| FR-TRS-03 | The user can restore an item from Trash (BR-04).                                                                                                                                              | MUST     |
| FR-TRS-04 | The user can permanently delete a single item ("Delete forever", with confirmation) or empty the whole Trash (with confirmation).                                                             | MUST     |
| FR-TRS-05 | Items in Trash are automatically purged 30 days after deletion (BR-05).                                                                                                                       | MUST     |
| FR-TRS-06 | Items in Trash are excluded from all other views, counts, search, and reminders.                                                                                                              | MUST     |

### 6.10 Search (`FR-SRC`)

| ID        | Requirement                                                                                                                                                    | Priority |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| FR-SRC-01 | A global search box matches task titles, step titles, and notes (case-insensitive, diacritics-insensitive). Results include completed tasks and exclude Trash. | SHOULD   |
| FR-SRC-02 | Selecting a result opens the task detail.                                                                                                                      | SHOULD   |

### 6.11 Data Export and Import (`FR-DAT`)

| ID        | Requirement                                                                                                                                                                       | Priority |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| FR-DAT-01 | **Export:** the user can download all data as one JSON file (Appendix A) named `todo-backup-YYYY-MM-DD.json`.                                                                     | MUST     |
| FR-DAT-02 | **Import:** the user can select a JSON file. The app validates it fully **before** applying anything.                                                                             | MUST     |
| FR-DAT-03 | Import offers two modes: **Merge** (default) and **Replace everything**. Replace requires an explicit confirmation and suggests exporting first.                                  | MUST     |
| FR-DAT-04 | Merge rules: entities are matched by `id`. When both exist, the one with the later `updatedAt` wins. Entities only in the file are added. Entities only in the app are untouched. | MUST     |
| FR-DAT-05 | Import is **atomic**: if validation fails (bad schema, broken references, wrong types), nothing is changed and the user sees a readable list of problems.                         | MUST     |
| FR-DAT-06 | Files with an older `schemaVersion` are migrated on import. Files with a newer `schemaVersion` than the app supports are rejected with a clear message.                           | MUST     |

### 6.12 Localization and Appearance (`FR-LOC`)

| ID        | Requirement                                                                                                                                                       | Priority |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| FR-LOC-01 | The UI supports **Indonesian (`id`)** and **English (`en`)**.                                                                                                     | MUST     |
| FR-LOC-02 | All user-visible strings live in translation dictionaries addressed by key. No hard-coded UI strings in components.                                               | MUST     |
| FR-LOC-03 | The language can be changed at runtime in Settings and persists. Default follows the device language (Indonesian if the device is Indonesian, otherwise English). | MUST     |
| FR-LOC-04 | Dates, times, numbers, and plurals use the locale-aware `Intl` APIs. The first day of the week follows the locale ("Next week" is always Monday, see BR-07).      | MUST     |
| FR-LOC-05 | The user can choose theme: Light, Dark, or System. Default is System.                                                                                             | MUST     |
| FR-LOC-06 | Adding a third language must require only a new translation dictionary (no component changes).                                                                   | SHOULD   |

---

## 7. Business rules

Cross-cutting behavior referenced by feature requirements. IDs stay stable for tests and code.

### 7.1 Structure and naming

| ID | Rule |
| --- | --- |
| BR-01 Containment | `Task.listId` and `List.groupId` may be null. `Step.taskId` is required. Tasks and lists do not require a parent. |
| BR-02 Validation | Trim names and titles. Reject empty strings after trim. Length limits are in section 5.2. Duplicate names are allowed. |

### 7.2 Delete, restore, and purge

| ID | Rule |
| --- | --- |
| BR-03 Soft-delete cascade | Each delete gets one `deletionBatchId`. Deleting a group soft-deletes the group, its active lists, and their active tasks with the same timestamp and batch. Deleting a list soft-deletes the list and its active tasks. Deleting a task soft-deletes only the task; steps stay on the task and hide with it. Items already in Trash keep their earlier `deletedAt` and batch. |
| BR-04 Restore | Restore clears `deletedAt` and `deletionBatchId` for every entity in the same batch. If the parent is still in Trash from a different delete, detach to root (`listId = null` for tasks, `groupId = null` for lists) and tell the user. Restored items append to the end of their container. |
| BR-05 Purge | Delete forever, Empty Trash, and the 30-day auto-purge remove data permanently, including children (steps under tasks, tasks under lists, lists under groups). Auto-purge runs at app start and every 24 hours while the app is open. |

### 7.3 Completion, due dates, and reminders

| ID | Rule |
| --- | --- |
| BR-06 Completion | Complete sets `isCompleted = true` and `completedAt = now`; undo clears both. Completed tasks must not fire reminders; cancel the scheduled notification. Keep `reminderAt`. If the user un-completes and `reminderAt` is already past, treat the reminder as fired (no second delivery). |
| BR-07 Reminder presets (local time) | Later today: now + 3 hours, rounded up to the next 5 minutes; hide the preset if that time falls on the next calendar day. Tomorrow: next day at 09:00. Next week: next Monday at 09:00 (if today is Monday, use Monday in 7 days). Pick a date and time: any future instant the user chooses. |
| BR-08 Reminder validity | `reminderAt` must be in the future when saved. |
| BR-09 Independence | Due date, reminder, and completion do not change each other, except BR-06 when completing cancels an active reminder. |
| BR-10 Overdue | An active incomplete task is overdue if `dueDate` is before today, or if it is due today with a `dueTime` before now. Due today with no time is not overdue until the local day ends. Use the device timezone for "today" and "now". |
| BR-15 Missed reminders | On app start and when the app regains focus, list active incomplete tasks where `reminderAt <= now` and `reminderFiredAt` is null in a Missed reminders banner. Dismissing the banner or opening the task sets `reminderFiredAt = now`. A successful notification sets it at show time. Changing `reminderAt` resets `reminderFiredAt` to null. |

### 7.4 Order, moves, steps, and sorting

| ID | Rule |
| --- | --- |
| BR-11 Ordering | Manual order uses numeric `position`. Insert between neighbors at the midpoint; append with `lastPosition + 1024`. If the gap drops below `1e-6`, renormalize the container to steps of 1024. Groups and ungrouped lists share one position space in the sidebar. |
| BR-12 Moving | Cannot move into a deleted container. Unless a drop index is given, append to the end of the target. Tasks may move to no list; lists may move to no group. |
| BR-13 Quick-add context | From a list: new task goes in that list. From **Tasks**: standalone. From **Today**: standalone with `dueDate = today`. From **Upcoming**: standalone with `dueDate = tomorrow`. Quick add is off in Search and Trash. |
| BR-14 Steps | Unlimited steps per task; order is manual. |
| BR-16 Timestamps | Every change updates `updatedAt`. Completion changes update `completedAt`. |
| BR-17 Sort order in views | Lists and **Tasks**: by `position`. **Today**: Overdue block, then Today block; inside each, sort by `dueDate`, then `dueTime` (no time last), then `position`. **Upcoming**: by `dueDate`, `dueTime`, `position`. |

---

## 8. UI structure and flows

> Layout and interaction follow Microsoft To Do. Visual styling is in [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

### 8.1 Layout

**Desktop and tablet landscape (three panes):**

```
┌───────────────┬──────────────────────────┬──────────────────┐
│ Sidebar       │ Task pane                │ Task detail      │
│               │                          │                  │
│ [Search]      │ Title of view / list     │ Title + checkbox │
│ Tasks         │ [+ Add a task]           │ Steps            │
│ Today         │ Task rows                │  + Add step      │
│ Upcoming      │ ▸ Completed (n)          │ Remind me        │
│ ───────────   │                          │ Add due date     │
│ ▾ Group A     │                          │ Note             │
│    List 1     │                          │ Move to / Delete │
│    List 2     │                          │                  │
│ ▸ Group B     │                          │                  │
│ List 3        │                          │                  │
│ [+ New list]  │                          │                  │
│ [New group]   │                          │                  │
│ Trash         │                          │                  │
│ Settings      │                          │                  │
└───────────────┴──────────────────────────┴──────────────────┘
```

**Mobile and narrow widths:** stacked navigation (sidebar → task pane → task detail as full-screen sheets), with a visible back action. The "Add a task" input is reachable with one tap.

### 8.2 Everyday flows

1. **First launch:** land on **Tasks** with "Add a task" focused and a short empty state. No wizard or sample data.
2. **Capture:** type a title, press Enter. The task shows up immediately; focus stays in the input.
3. **Organize:** drag a task onto a sidebar list, or use **Move to** (searchable groups and lists, plus **No list**).
4. **Structure:** **New list** / **New group** open inline rename. Drag lists between groups or use **Move to**.
5. **Plan:** in task detail, set **Remind me** and/or **Due date** (presets first, custom picker second).
6. **Delete:** destructive actions offer **Undo** for about eight seconds. Trash keeps items for 30 days after that.
7. **Backup:** Settings → Export data / Import data.

### 8.3 Empty States and Feedback

Every view has a distinct, helpful empty state. Errors and validation messages are inline and localized. No blocking modal dialogs except for the destructive confirmations listed in this document.

### 8.4 Keyboard Shortcuts (SHOULD)

`Enter` adds the item in the focused input. `Esc` closes the detail panel or cancels inline edit. `Delete` deletes the selected task. `Ctrl/Cmd+K` focuses search. Arrow keys navigate the task list. All drag-and-drop operations MUST have a keyboard-accessible alternative (the "Move to" menu and "Move up/down" actions).

### 8.5 Accessibility

WCAG 2.1 AA target: semantic HTML and ARIA roles for tree (sidebar), list, and dialog patterns; visible focus; labels on all controls; sufficient contrast in both themes; no information conveyed by color alone (for example overdue also uses an icon or text); respects `prefers-reduced-motion`.

---

## 9. Non-functional requirements

Quality bars for performance, privacy, persistence, and platform support.

| ID               | Requirement                                                                                                                                                                                                                                                                                                                                                                                               |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **NFR-OFF-01**   | **Offline:** every feature in this document works with no network. The MVP makes **zero** network requests for application functionality.                                                                                                                                                                                                                                                                 |
| **NFR-OFF-02**   | The app is a PWA: installable, with a web manifest and a service worker that precaches all assets so a cold start works offline.                                                                                                                                                                                                                                                                          |
| **NFR-OFF-03**   | App updates are applied safely: the new service worker is activated without losing in-memory edits, and the user is prompted to reload when an update is ready.                                                                                                                                                                                                                                           |
| **NFR-DATA-01**  | Data is persisted locally in **IndexedDB**. The app SHOULD request persistent storage (`navigator.storage.persist()`) to reduce eviction risk.                                                                                                                                                                                                                                                            |
| **NFR-DATA-02**  | **Durability:** a completed action is persisted before the UI reports success. A crash or tab close MUST NOT lose acknowledged data.                                                                                                                                                                                                                                                                      |
| **NFR-DATA-03**  | **Multi-tab consistency:** changes in one tab appear in other open tabs (for example via `BroadcastChannel`). Concurrent edits resolve last-write-wins per entity.                                                                                                                                                                                                                                        |
| **NFR-DATA-04**  | **Schema versioning and migrations:** the stored schema has a version. Upgrades run ordered, tested migrations on startup.                                                                                                                                                                                                                                                                                |
| **NFR-REM**      | **Reminder reliability (honest limits):** the web platform cannot guarantee a notification at an exact time while the app is fully closed. The MVP delivers notifications while the app (tab, PWA window, or its service worker) is alive, and relies on the "Missed reminders" banner otherwise. On Tauri (next phase) reminders use native OS scheduled notifications through the same port (see 10.3). |
| **NFR-PERF-01**  | Smooth with **5,000 tasks** and **500 steps in one task**: list interactions respond in under 100 ms. Use list virtualization only if needed to meet this.                                                                                                                                                                                                                                                |
| **NFR-PERF-02**  | Initial load under 2 seconds on a mid-range mobile device (cached/warm), with a small initial bundle (target under 250 KB gzipped for the app shell).                                                                                                                                                                                                                                                     |
| **NFR-PRIV-01**  | All data stays on the device. No accounts, no telemetry, no third-party scripts.                                                                                                                                                                                                                                                                                                                          |
| **NFR-SEC-01**   | All user text is rendered as text, never as HTML. A strict Content Security Policy is configured.                                                                                                                                                                                                                                                                                                         |
| **NFR-COMP-01**  | Browser support: the latest two versions of Chrome, Edge, Firefox, and Safari (iOS and macOS Safari 16.4+ for PWA install and notifications).                                                                                                                                                                                                                                                             |
| **NFR-A11Y-01**  | See 8.5.                                                                                                                                                                                                                                                                                                                                                                                                  |
| **NFR-I18N-01**  | See FR-LOC.                                                                                                                                                                                                                                                                                                                                                                                               |
| **NFR-MAINT-01** | See Section 10.                                                                                                                                                                                                                                                                                                                                                                                           |

---

## 10. Technical constraints and architecture

### 10.1 Mandatory Constraints

| ID    | Constraint                                                                                                                                                                                                                                                                                           |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TC-01 | **TypeScript** in `strict` mode (`strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`). `any` is forbidden.                                                                                                                                                                  |
| TC-02 | **Web app is the primary platform.** The Tauri phase reuses the same web codebase.                                                                                                                                                                                                                   |
| TC-03 | **Offline-first, no backend.**                                                                                                                                                                                                                                                                       |
| TC-04 | **Easy to understand:** small files, explicit names, shallow call stacks, comments that explain _why_ and reference requirement IDs.                                                                                                                                                                 |
| TC-05 | **Easy to port to other languages:** see 10.4.                                                                                                                                                                                                                                                       |
| TC-06 | **UI framework:** not mandated here. Pick a mainstream framework, keep the UI layer thin, and record the choice in writing for the team. Recommended: **React + Vite** (broad ecosystem, Tauri-friendly). The framework must not leak into the domain or application layers. |

### 10.2 Layered Architecture (dependencies point inward only)

```
ui  ──►  application  ──►  domain
 │            │
 └──► infrastructure ──► application (implements ports)
```

| Layer              | Responsibility                                                                                                                                                                                                 | May import                | Must NOT import                                             |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- | ----------------------------------------------------------- |
| **domain**         | Entity types, validation, business rules (BR-xx) as **pure functions**. No I/O, no clock, no randomness, no framework.                                                                                         | nothing external          | everything else                                             |
| **application**    | Use cases (one function per user action, for example `createTask`, `deleteGroup`, `restoreFromTrash`), and **port interfaces** (`Repository`, `Clock`, `IdGenerator`, `NotificationScheduler`, `FileGateway`). | domain                    | ui, infrastructure, framework                               |
| **infrastructure** | Adapters implementing ports: IndexedDB repository, system clock, ULID generator, Web notification scheduler, browser file download and upload.                                                                 | application, domain       | ui                                                          |
| **ui**             | Components, state binding, routing, i18n runtime, theming. Calls use cases only.                                                                                                                               | application, domain types | infrastructure internals (wired once in a composition root) |

A single **composition root** (one application entry module) wires adapters to ports. Use cases receive their ports as parameters (plain dependency injection, no DI container, no decorators).

### 10.3 Ports (Platform Abstraction)

The MVP provides **web adapters**. The Tauri phase adds adapters **without changing** domain, application, or UI code.

| Port                    | Responsibility                                                         | Web adapter (MVP)                                         | Tauri adapter (next phase)                   |
| ----------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------- | -------------------------------------------- |
| `Repository`            | Persist and query all entities, with transactions                      | IndexedDB                                                 | IndexedDB (webview), or SQLite later         |
| `Clock`                 | `now()` and timezone                                                   | `Date` and `Intl`                                         | same                                         |
| `IdGenerator`           | Create ids                                                             | ULID/UUID                                                 | same                                         |
| `NotificationScheduler` | `schedule(taskId, at, title)`, `cancel(taskId)`, `requestPermission()` | Notification API and service worker, with in-app fallback | Tauri notification plugin (native scheduled) |
| `FileGateway`           | Save an export file, pick an import file                               | Blob download, `<input type="file">`                      | Tauri dialog and fs plugins                  |

### 10.4 Portability Rules (domain and application layers)

To make a port to another language (Kotlin, Swift, Dart, Go, Rust, and so on) a mostly mechanical translation:

1. **Data as plain records.** Use `interface`/`type` with only primitives, arrays, and nested records. No classes with inheritance, no getters and setters, no decorators.
2. **Behavior as pure functions** of the shape `(state, input, context) → result`. No hidden global state, no singletons.
3. **No advanced type-level TypeScript** in domain and application code: no conditional types, mapped or template-literal types, `infer`, namespaces, or enums with computed members. Simple string-literal unions and discriminated unions are allowed.
4. **Errors are values.** Use cases return a `Result<T, E>` discriminated union with typed error codes (for example `{ ok: false, error: "NAME_EMPTY" }`) instead of throwing for expected failures.
5. **Time, randomness, and I/O only through ports.** Domain functions receive `now` as an argument.
6. **No dependence on JavaScript quirks:** avoid relying on object key ordering, implicit coercion, `Date` arithmetic across DST without a helper, and mutating shared references. Prefer immutable updates (`readonly` fields).
7. **Dates:** persist instants as ISO 8601 UTC strings and floating local dates as `YYYY-MM-DD` and `HH:mm`. Isolate all date math in one small `domain/datetime` module, with unit tests covering DST and month and year boundaries.
8. **Small modules:** one concept per file, target under 200 lines per file, with a clear public export surface per module.
9. **Tests are the portable specification.** Domain and application tests use only in-memory fakes of the ports, and test names include requirement IDs (for example `it("BR-03: deleting a group soft-deletes its lists and tasks")`) so they can be translated alongside the code.

### 10.5 Suggested code layout

Keep four top-level areas under the application source tree:

| Area | Holds |
| --- | --- |
| **domain** | Entity types, validation, business rules (BR-xx) as pure functions. No I/O or framework imports. |
| **application** | Use cases (one per user action), port interfaces (`Repository`, `Clock`, `IdGenerator`, `NotificationScheduler`, `FileGateway`), and read models for smart views and search. |
| **infrastructure** | Adapters for IndexedDB, notifications, files, clock, and IDs. Implements application ports. |
| **ui** | Components, routing, locale runtime, theming. Calls use cases only; wiring happens in the composition root. |

Tests mirror **domain** and **application** with in-memory port fakes. Tauri-specific packaging is out of MVP scope but should fit beside the web app later.

### 10.6 Quality Gates

- `tsc --noEmit` passes with zero errors, and lint (ESLint with `no-explicit-any`) and formatter (Prettier) pass.
- Unit tests cover **every BR rule** and every use case (in-memory fakes). Test coverage target for `domain` and `application` is at least 90% lines.
- End-to-end tests (for example Playwright) cover acceptance criteria AC-01 to AC-12, including offline mode.
- An ESLint rule (or dependency-cruiser config) enforces the layer boundaries in 10.2.
- Project onboarding docs explain how to install, run, test, and build in under ten commands.

### 10.7 Suggested Implementation Order

| Milestone                     | Scope                                                                                                             |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| **M1: Core**                  | Domain entities, rules (BR-01 to BR-17), use cases, in-memory ports, full unit tests.                             |
| **M2: Persistence and shell** | IndexedDB repository, composition root, app shell, routing, i18n runtime, theming, PWA and service worker.        |
| **M3: Organize**              | Sidebar (groups and lists), task pane, quick add, task detail, steps, notes, move, reorder.                       |
| **M4: Time**                  | Due dates, reminders (web adapter), Today and Upcoming views, overdue styling, missed-reminders banner.           |
| **M5: Safety and polish**     | Trash and restore, auto-purge, export and import, search, accessibility pass, performance pass, end-to-end tests. |

---

## 11. Out of Scope for the MVP

User accounts and authentication, cloud sync and conflict resolution beyond last-write-wins, sharing and collaboration, recurring tasks and repeat reminders, priorities or "important" flag, tags and labels, attachments and images, rich-text or Markdown notes, nested or multi-level steps, calendar integrations, home-screen widgets, voice input, import from other task apps, analytics, brand identity beyond what [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) defines for MVP chrome, and the Tauri packaging itself (architecture-ready only).

---

## 12. Assumptions and open questions

When the spec is silent, use these defaults until the product owner says otherwise.

| ID    | Item                                                  | Default used                                                                                                   |
| ----- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| OQ-01 | Label of the smart view for standalone tasks          | "Tasks" (it is a computed view, not a list, and cannot be renamed or deleted)                                  |
| OQ-02 | Trash retention                                       | 30 days, fixed (not user-configurable in MVP)                                                                  |
| OQ-03 | Steps are not sent to Trash                           | Hard-deleted with in-session Undo only (FR-STP-04); they are restored or purged together with their task       |
| OQ-04 | Reminder preset times                                 | Later today = +3 h, Tomorrow = 09:00, Next week = Monday 09:00 (BR-07). These are constants in one config file |
| OQ-05 | Import default mode                                   | Merge, with the later `updatedAt` winning                                                                      |
| OQ-06 | Notes format                                          | Plain text only                                                                                                |
| OQ-07 | A view listing all incomplete tasks across every list | Not included in MVP                                                                                            |
| OQ-08 | Future sync strategy                                  | Not designed now. `id`, `updatedAt`, and `deletedAt` are present on all entities to keep the model sync-ready  |
| OQ-09 | UI framework                                          | Implementer's choice, with React + Vite recommended (TC-06)                                                    |

---

## 13. Acceptance criteria

Each scenario uses **Given / When / Then** and must have an automated test.

| ID        | Scenario                                                                                                                                                                                                                                                                |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **AC-01** | **Given** a fresh install with no data, **when** the user types "Buy milk" and presses Enter, **then** a standalone task "Buy milk" appears in the **Tasks** view, no group or list exists, and the input remains focused.                                              |
| **AC-02** | **Given** a task and a list "Home", **when** the user drags the task onto "Home" (or uses "Move to" → Home), **then** the task disappears from **Tasks** and appears in "Home" at the end. Moving it to "No list" returns it to **Tasks**.                              |
| **AC-03** | **Given** a group "Work" containing lists "A" and "B" with 3 tasks in total, **when** the user deletes "Work", **then** the group, both lists, and all 3 tasks leave every view and appear in Trash as one entry with 2 lists and 3 tasks, and an Undo option is shown. |
| **AC-04** | **Given** the deletion in AC-03, **when** the user restores "Work" from Trash, **then** the group, both lists, and all 3 tasks return with their original structure.                                                                                                    |
| **AC-05** | **Given** list "A" was deleted individually first and then its group "Work" was deleted, **when** the user restores "A" only, **then** "A" returns at the root level (no group) and the user is informed.                                                               |
| **AC-06** | **Given** a task, **when** the user adds 50 steps and completes 20, **then** the row shows "20/50", and the task itself remains incomplete.                                                                                                                             |
| **AC-07** | **Given** it is 14:10 local time, **when** the user opens Remind me, **then** the options are Later today (17:10, rounded up to 17:10), Tomorrow (09:00 next day), Next week (next Monday 09:00), and Pick a date & time. At 22:30, "Later today" is not shown.         |
| **AC-08** | **Given** a task with a reminder in the past (app was closed at that time), **when** the app opens, **then** the task appears in the "Missed reminders" banner, and after dismissal it does not reappear.                                                               |
| **AC-09** | **Given** a task with a reminder, **when** the user completes the task, **then** no notification fires, and the scheduler's `cancel` was called for that task.                                                                                                          |
| **AC-10** | **Given** a task due yesterday, a task due today with time 08:00 (now 14:00), and a task due today with no time, **then** Today shows the first two under "Overdue" and the third under "Today", and the third is not styled as overdue.                                |
| **AC-11** | **Given** the device is offline (network disabled, cold start), **when** the user creates, edits, moves, deletes, and restores items, sets reminders, and uses search, **then** all operations succeed and data persists after a full reload.                           |
| **AC-12** | **Given** existing data, **when** the user exports and then imports the file in "Replace everything" mode on a clean install, **then** all entities (including Trash) are reproduced exactly. An invalid file leaves data unchanged and shows a readable error list.    |
| **AC-13** | **Given** the language is switched from English to Indonesian, **then** every visible string, date format, and plural form updates immediately and persists after reload.                                                                                               |
| **AC-14** | **Given** a task title containing `<script>alert(1)</script>` or HTML in a note, **then** it is displayed as literal text and nothing executes.                                                                                                                         |
| **AC-15** | **Given** two tabs open, **when** a task is created in one, **then** it appears in the other without a manual reload.                                                                                                                                                   |

---

## Appendix A: Export File Format (`schemaVersion: 1`)

```json
{
  "schemaVersion": 1,
  "exportedAt": "2026-11-14T08:00:00.000Z",
  "settings": { "locale": "en", "theme": "system" },
  "groups": [
    {
      "id": "01J...",
      "name": "Work",
      "position": 1024,
      "createdAt": "2026-11-01T08:00:00.000Z",
      "updatedAt": "2026-11-01T08:00:00.000Z",
      "deletedAt": null,
      "deletionBatchId": null
    }
  ],
  "lists": [
    {
      "id": "01J...",
      "groupId": "01J...",
      "name": "Project A",
      "position": 1024,
      "createdAt": "2026-11-01T08:05:00.000Z",
      "updatedAt": "2026-11-01T08:05:00.000Z",
      "deletedAt": null,
      "deletionBatchId": null
    }
  ],
  "tasks": [
    {
      "id": "01J...",
      "listId": null,
      "title": "Buy milk",
      "isCompleted": false,
      "completedAt": null,
      "note": "2 liters, low fat",
      "dueDate": "2026-11-15",
      "dueTime": "18:00",
      "reminderAt": "2026-11-15T09:00:00.000Z",
      "reminderFiredAt": null,
      "position": 1024,
      "createdAt": "2026-11-14T07:00:00.000Z",
      "updatedAt": "2026-11-14T07:30:00.000Z",
      "deletedAt": null,
      "deletionBatchId": null
    }
  ],
  "steps": [
    {
      "id": "01J...",
      "taskId": "01J...",
      "title": "Check the fridge first",
      "isCompleted": false,
      "position": 1024,
      "createdAt": "2026-11-14T07:10:00.000Z",
      "updatedAt": "2026-11-14T07:10:00.000Z"
    }
  ]
}
```

**Validation rules on import:** every `id` is a non-empty string and unique per entity type. Every non-null `listId`, `groupId`, and `taskId` references an entity that exists in the same file (or, for merge mode, already in the app). Field types and limits match Section 5.2. `dueTime` is non-null only with `dueDate`.
