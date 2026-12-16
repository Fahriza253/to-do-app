# Todo app

A personal task manager in the browser. After the first load it runs without a network connection. You can install it from the browser if you want a home-screen icon. Open the app, add a task, press Enter. Groups, lists, and steps are there when you want structure. Due dates and reminders included. Tasks and settings live in IndexedDB on the device.

The stack is React 19, Vite 8, and strict TypeScript. Business rules sit in a framework-free `domain` layer. The UI calls use cases; adapters in `infrastructure` implement the ports those use cases depend on.

## Quick start

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). To build and preview the production bundle:

```bash
npm run build
npm run preview
```

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server on port 3000 |
| `npm test` | Unit tests for `domain` and `application` (Vitest) |
| `npm run lint` | Type-check with `tsc --noEmit` |
| `npm run check:boundaries` | Layer import rules and `no-explicit-any` |
| `npm run build` | Production build with offline assets |
| `npm run preview` | Serve that build locally |
| `npm run test:watch` | Vitest in watch mode |

## Specs and vocabulary

| Doc | Use it when you need |
| --- | --- |
| [CHANGELOG.md](CHANGELOG.md) | What shipped in each release |
| [docs/PRODUCT.md](docs/PRODUCT.md) | Behavior, data model, `BR-*` rules, `AC-*` acceptance tests |
| [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md) | Tokens, components, accessibility, UI copy |
| [GLOSSARY.md](GLOSSARY.md) | Shared terms in code and docs |

Architecture decision records and agent notes are under `docs/meta/`.

## Project layout

| Path | Responsibility |
| --- | --- |
| `src/domain/` | Entities, date/time helpers, pure business rules |
| `src/application/` | Use cases, queries, port interfaces |
| `src/infrastructure/` | IndexedDB, notifications, files, clock, IDs |
| `src/ui/` | App shell, routes, i18n (`en` / `id`), themes, install/update UI |
| `src/composition-root.ts` | Wires adapters to ports at startup |

Imports flow inward: `ui` toward `application` toward `domain`. `infrastructure` implements the ports declared in `application`.