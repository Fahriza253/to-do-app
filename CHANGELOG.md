# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.0] - 2026-12-19

### Added

- **See why the app cannot load your tasks when storage is blocked** — If the browser denies access to the local database, show a full-screen message in English or Indonesian with guidance and a **Retry** action instead of a blank screen.

### Changed

- **Match the UI to your browser language on first load** — Until saved settings arrive from local storage, use Indonesian when the browser language starts with `id`, and English otherwise, instead of always defaulting to English.

## [0.1.0] - 2026-12-16

First public release of the offline-first web todo app (MVP).

### Added

- Personal task manager that runs in the browser and stores groups, lists, tasks, steps, and settings in IndexedDB on the device; no account or cloud sync.
- Quick add from any task view: create a task with a title only, including standalone tasks with no list or group.
- Sidebar organization with groups and lists: create, inline rename, reorder (drag and drop and move up or down), move between groups, and delete with confirmation and undo.
- Task list and detail: complete or reopen tasks, reorder and move tasks (drag and drop and move-to menu), plain-text notes with auto-save, and a collapsible completed section per view.
- Steps inside a task: add, complete, rename, reorder, delete with in-session undo, and optional promote step to task.
- Due dates with quick presets and optional time; overdue tasks are visually distinct in every view that shows them.
- Reminders with presets or a custom date and time, browser local notifications when permitted, contextual permission request, and a missed-reminders banner when delivery was not possible.
- Smart views: **Tasks** (standalone), **Today**, **Upcoming**, and **Trash**, with counts in the sidebar where applicable.
- Trash: soft delete for groups, lists, and tasks; restore; delete forever; empty trash; automatic purge after 30 days.
- Global search over task titles, step titles, and notes (case- and diacritic-insensitive), including completed tasks and excluding trash.
- Backup and restore: export all data to a dated JSON file; import with full validation, merge (newer `updatedAt` wins per id), or replace everything after explicit confirmation; older backup schema versions migrate on import.
- UI in English and Indonesian, runtime language switch in Settings, locale-aware dates and times, and light, dark, or system theme.
- Installable progressive web app: offline use after first load, precached assets, install affordance where the browser supports it, and a prompt to reload when an app update is ready.