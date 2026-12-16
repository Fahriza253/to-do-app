---
version: 1.0 (MVP)
name: Todo app design system
status: Approved for implementation
companion: PRODUCT.md
language: English (app UI is Indonesian and English)
---

# Todo app: design system (MVP)

| | |
| --- | --- |
| Version | 1.0 (MVP) |
| Status | Approved for implementation |
| Product behavior | [PRODUCT.md](PRODUCT.md) |
| App UI languages | Indonesian and English |

## Who should read this

Designers and front-end developers implementing the MVP look and feel. [PRODUCT.md](PRODUCT.md) defines features and behavior; this document defines color, type, spacing, motion, components, and copy patterns.

## How to use this document

1. **Tokens are the source of styling.** Build UI with the CSS variables in Section 14 (or the Tailwind v4 mapping in Section 13.3). Hard-coded hex, ad hoc spacing, and one-off animation durations in components count as defects.
2. **Light and dark together.** Every color token has light and dark values. Check both before shipping a component.
3. **Behavior vs appearance.** Specs cite requirement IDs from PRODUCT.md (for example `FR-TSK-10`). If PRODUCT.md and this document disagree on behavior, PRODUCT.md wins. On visuals, this document wins.
4. **Gaps.** If something is missing, choose the simplest option that fits Section 1, add it to Section 16, and confirm with the product owner when it affects users.
5. **MUST / SHOULD / MAY** follow RFC 2119, same as PRODUCT.md.
6. **Contrast.** Appendix A lists verified WCAG 2.1 pairs. Re-check contrast before changing a color token.

---

## 1. Principles and reference sources

### 1.1 Design intent

A calm, fast, offline-first personal task manager with Microsoft To Do-style layout and interactions, plus a warm, restrained palette: cream and near-black neutrals, one purple accent, and soft pastel tints for decoration only.

### 1.2 Principles

| # | Principle | Meaning in practice |
| --- | --- | --- |
| P1 | Quiet by default | Neutral surfaces, flat panels, hairline borders. Shadows only on floating UI (menus, dialogs, snackbars). |
| P2 | One accent, used sparingly | Purple marks actions and selection: primary button, checked checkboxes, selected rows, focus rings, the "today" chip. At most one filled primary button per view. |
| P3 | Content first | The task title dominates the row. Metadata stays small and secondary. |
| P4 | Never color alone | Overdue, completed, selected, and error states add an icon, label, or shape change, not color alone (PRODUCT.md section 8.5). |
| P5 | Motion with purpose | Animations run 100 to 200 ms in response to an action, or stay off. No decorative or looping motion. |
| P6 | Works everywhere | Touch and keyboard, light and dark, Indonesian copy (often 20 to 30 percent longer than English), 200% zoom, offline. |

### 1.3 How we mixed the reference products

| Aspect | Source | Applied as |
|---|---|---|
| Accent color | Notion | Purple `#5645d4` (pressed `#4534b3`) as the only brand accent |
| Warm neutrals | Anthropic + Notion | Cream canvas `#faf9f5`, near-black ink `#141413`, Notion warm grays for secondary text and hairlines |
| Pastel tints | Notion | Decorative only (icon tiles, empty states, banners). No per-list colors in the MVP (see PRODUCT.md) |
| Semantic colors | Notion | Fills use Notion values. Text variants are **darker/lighter** so they pass AA (see 3.4) |
| Radius | Notion | 8px controls, 12px panels and popovers, pill only for chips with no button role |
| Shadows | Notion + Anthropic | Notion's deep shadow for dialogs only. Everything else is flat or whisper-soft (Anthropic) |
| Motion | Anthropic | Easing `cubic-bezier(0.16, 1, 0.3, 1)`, durations 100 ms and 200 ms (the 800 ms tier is dropped) |
| Type sizes | Notion | 14px body, 12px caption, 18 to 28px headings. Anthropic's 12px body is rejected (too small for dense task rows) |
| Accessibility floor | Anthropic | 44px touch targets, visible focus ring, reduced motion, AAA-level text contrast where free |
| Anti-template rules | Internal design review | One icon family, no emoji, no uppercase labels, no gradient decoration, no hand-drawn icons |

### 1.4 What we left out

Hero bands, mesh or sticky-note decoration, pricing blocks, 58px and 80px display type, 12px body text, 800 ms animations, pill-shaped buttons, all-caps micro labels, gradient washes, glassmorphism, and proprietary fonts (Anthropic Sans, Notion Sans).

---

## 2. Token overview

The YAML block below is the compact token list for tooling and quick lookup. Sections 3–7 explain how to use it; section 14 is the canonical CSS.

```yaml
colors:
  # Format: token: [light, dark]
  bg-canvas:        ["#faf9f5", "#141413"]   # task pane, page
  bg-sidebar:       ["#f6f5f4", "#1a1a18"]
  bg-surface:       ["#ffffff", "#1f1f1d"]   # rows, detail panel, inputs
  bg-elevated:      ["#ffffff", "#262624"]   # menus, dialogs, snackbar (dark)
  bg-hover:         ["#f0eeec", "#2a2a27"]
  bg-pressed:       ["#e5e3df", "#33332f"]
  bg-scrim:         ["rgba(20,20,19,0.40)", "rgba(0,0,0,0.60)"]
  text-primary:     ["#141413", "#faf9f5"]
  text-secondary:   ["#5d5b54", "#bbb8b1"]
  text-tertiary:    ["#6b6962", "#a4a097"]
  text-disabled:    ["#a4a097", "#6b6862"]
  text-on-primary:  ["#ffffff", "#ffffff"]
  text-link:        ["#0069c4", "#74b9ff"]
  text-link-pressed:["#005bab", "#a5d3ff"]
  border-hairline:  ["#e5e3df", "#2e2d2a"]   # decorative dividers only
  border-soft:      ["#ede9e4", "#262522"]   # row dividers inside panels
  border-control:   ["#8a867e", "#7a7771"]   # inputs, checkbox ring (>= 3:1)
  primary:          ["#5645d4", "#6755e0"]   # fill
  primary-hover:    ["#4e3ec9", "#5e4cda"]
  primary-pressed:  ["#4534b3", "#5645d4"]
  primary-text:     ["#5645d4", "#9a8cf5"]   # text/icon/ring in accent color
  primary-subtle:   ["#e6e0f5", "#312e47"]   # selected backgrounds
  focus-ring:       ["#5645d4", "#9a8cf5"]
  danger-fill:      ["#e03131", "#e03131"]
  danger-fill-hover:["#c92a2a", "#c92a2a"]
  danger-text:      ["#c92a2a", "#ff8787"]
  danger-subtle:    ["#fdecec", "#3a1f22"]
  warning-text:     ["#b34700", "#ffa94d"]
  warning-subtle:   ["#ffe8d4", "#3a2a17"]
  success-text:     ["#12792a", "#69db7c"]
  success-subtle:   ["#d9f3e1", "#1e3e23"]
  banner-bg:        ["#fef7d6", "#4e472b"]
  snackbar-bg:      ["#141413", "#262624"]
  snackbar-text:    ["#faf9f5", "#faf9f5"]
  snackbar-action:  ["#b4a8ff", "#9a8cf5"]
  tint-peach:       ["#ffe8d4", "#492c17"]
  tint-rose:        ["#fde0ec", "#502e43"]
  tint-mint:        ["#d9f3e1", "#1e3e23"]
  tint-lavender:    ["#e6e0f5", "#33264c"]
  tint-sky:         ["#dcecfa", "#183247"]
  tint-yellow:      ["#fef7d6", "#4e472b"]
  tint-cream:       ["#f8f5e8", "#353431"]
  tint-gray:        ["#f0eeec", "#343432"]

typography:
  font-sans: "Geist, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, Helvetica Neue, Arial, sans-serif"
  font-mono: "Geist Mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
  title-view: { size: 28px, weight: 600, line-height: 1.25, letter-spacing: -0.01em }
  title-md:   { size: 18px, weight: 600, line-height: 1.4 }
  body:       { size: 14px, weight: 400, line-height: 1.5 }
  body-medium:{ size: 14px, weight: 500, line-height: 1.5 }
  button:     { size: 14px, weight: 500, line-height: 1.3 }
  caption:    { size: 12px, weight: 400, line-height: 1.4 }
  caption-medium: { size: 12px, weight: 500, line-height: 1.4 }
  input-touch:{ size: 16px, weight: 400, line-height: 1.4 }   # applies at < 768px
  mono:       { size: 13px, weight: 400, line-height: 1.5 }

spacing:  { 0.5: 2px, 1: 4px, 2: 8px, 3: 12px, 4: 16px, 5: 20px, 6: 24px, 8: 32px, 10: 40px, 12: 48px, 16: 64px }
rounded:  { sm: 6px, md: 8px, lg: 12px, xl: 16px, full: 9999px }
sizes:    { control: 40px, input: 44px, row: 48px, touch-target: 44px, sidebar: 280px, detail: 360px, content-max: 760px }
motion:   { duration-fast: 100ms, duration-base: 200ms, easing: "cubic-bezier(0.16, 1, 0.3, 1)" }
breakpoints: { md: 768px, lg: 1024px }
```

---

## 3. Color

### 3.1 Surfaces (layering)

| Region | Token | Why |
| --- | --- | --- |
| Sidebar | `bg-sidebar` | Slightly recessed; separates navigation from work area |
| Task pane | `bg-canvas` | Warm cream (light) or near-black (dark), the main "paper" |
| Task rows, inputs | `bg-surface` | Lifts content off the canvas without shadows |
| Task detail | `bg-surface` + left `border-hairline` | Reads as its own column or sheet |
| Menus, popovers, dialogs | `bg-elevated` + `border-hairline` + shadow | The only floating layer |
| Dialog/sheet backdrop | `bg-scrim` | Dims content behind modals |

### 3.2 Roles

| Role | Tokens | Rules |
| --- | --- | --- |
| Text | `text-primary`, `text-secondary`, `text-tertiary` | Primary for titles and body; secondary for support text; tertiary for placeholders, metadata, and struck completed titles. `text-disabled` only on disabled controls and never as the only signal of meaning. |
| Accent | `primary`, `primary-text`, `primary-subtle` | Purple for actions and selection. Not for long body copy or large backgrounds. |
| Links | `text-link` | Auto-linked URLs in notes only (`FR-NOT-03`). Do not use link blue for buttons; keep actions purple. |
| Borders | `border-hairline`, `border-soft`, `border-control` | Hairline and soft divide panels. `border-control` marks anything that must read as an interactive control (3:1 minimum). |
| Status | `danger-*`, `warning-*`, `success-*` | Use `*-text` on surfaces. `danger-fill` only on confirm buttons in dialogs. |
| Decoration | `tint-*` | Icon tiles and banners. Text on a tint uses `text-primary`. |

### 3.3 Task and UI states

| State | Treatment |
|---|---|
| Selected row or nav item | `primary-subtle` background, plus a 2px inline-start bar in `primary-text` on rows |
| Completed task | Filled primary checkbox, title in `text-tertiary` with line-through |
| Due today | Chip: `primary-text` on `primary-subtle`, calendar icon |
| Overdue (BR-10) | Chip: `danger-text` on `danger-subtle`, `WarningCircle` icon, accessible name includes "Overdue" |
| Reminder set | `Bell` icon in `text-secondary`. If missed (BR-15), listed in the banner (C-13) |
| Missed reminders banner | `banner-bg` with `BellRinging` in `warning-text` |
| Drop target | `primary-subtle` fill + 2px `focus-ring` outline (inside targets) or 2px `focus-ring` line (between items) |
| Focus | 2px `focus-ring`, offset 2px (see 12.2) |

### 3.4 Adjustments from reference palettes

| Reference value | Problem | Token used instead |
|---|---|---|
| Notion `steel #787671` as tertiary text | 4.31:1 on the cream canvas (fails AA) | `text-tertiary #6b6962` (5.22:1) |
| Notion `hairline-strong #c8c4be` as input border | 1.65:1 (fails the 3:1 rule for control boundaries) | `border-control #8a867e` (3.44:1 on canvas) |
| Notion `link-blue #0075de` | 4.33:1 on the cream canvas | `text-link #0069c4` (5.22:1) |
| Notion `semantic-error/warning/success` as text | 4.14 / 3.46 / 2.69 : 1 on light surfaces | Darker `*-text` variants (all at least 4.65:1) |
| Notion `primary #5645d4` in dark mode | 2.81:1 on dark canvas as a ring or text | Dark uses `primary #6755e0` for fills and `primary-text #9a8cf5` for text, icons, rings |
| Anthropic body 12px | Too small for dense, touch-first rows | 14px body, 12px for captions only |

### 3.5 Dark mode

Dark tokens are derived in this spec: warm near-black surfaces, lighter purple for rings and accent text, and tints blended at about 22% over the dark base. Depth comes from lighter surfaces and borders, not heavy shadows. Visual polish may still change in prototype (DS-OQ-04); contrast pairs in Appendix A already pass.

---

## 4. Typography

### 4.1 Typeface

| Role | Family | Notes |
|---|---|---|
| UI | **Geist** (variable, weights 400 to 600) | Open license (OFL). Chosen because Anthropic Sans and Notion Sans are proprietary, and to avoid the generic Inter default |
| Technical text | **Geist Mono** | Rare: import error lines, file names, keyboard hints |

**Offline rules (`NFR-OFF-01`, `NFR-OFF-02`):** fonts are **self-hosted** (WOFF2, Latin and Latin Extended subsets), declared with `font-display: swap`, preloaded for the UI face, and precached with other app assets. Do not load fonts from a CDN. Swapping the family later must require only changing `--font-sans` and the font files.

### 4.2 Scale

| Token | Size / line height | Weight | Used for |
|---|---|---|---|
| `title-view` | 28 / 1.25 | 600 | View and list name in the task pane header |
| `title-md` | 18 / 1.4 | 600 | Task title in the detail panel, dialog titles, empty-state titles |
| `body` | 14 / 1.5 | 400 | Task titles in rows, notes, steps, menu items, descriptions |
| `body-medium` | 14 / 1.5 | 500 | Sidebar names, section headers inside the detail panel, buttons' label base |
| `button` | 14 / 1.3 | 500 | All button labels |
| `caption` | 12 / 1.4 | 400 | Metadata on rows, helper and error text, timestamps |
| `caption-medium` | 12 / 1.4 | 500 | Chips, counts, sidebar section labels |
| `input-touch` | 16 / 1.4 | 400 | Every text input and textarea below 768px (prevents iOS zoom-on-focus) |
| `mono` | 13 / 1.5 | 400 | See 4.1 |

### 4.3 Rules

- **Sentence case everywhere.** No ALL CAPS labels, no tracked-out eyebrows. Sidebar section labels (for example "Lists") use `caption-medium` in `text-tertiary`.
- Use `font-variant-numeric: tabular-nums` for counts, step progress ("20/50"), dates, and times.
- Body line length in notes is capped at 72 characters (`max-width: 72ch`).
- Task titles in rows are single-line with an ellipsis. The full title is visible in the detail panel. Do not shrink the font to fit.
- Use typographic apostrophes and quotes in strings (’ “ ”), and straight quotes only in code.
- Never rely on weight alone to convey state. Pair it with an icon or text.

---

## 5. Spacing, Layout, and Breakpoints

### 5.1 Spacing

4px base grid. Use only the `--space-*` scale. `--space-0-5` (2px) is for hairline gaps between an icon and its adjacent text only.

### 5.2 Density

**Comfortable** (single density in the MVP): task row height 48px, buttons 40px, inputs 44px, menu items 40px (44px on coarse pointers). There is no compact mode.

### 5.3 Breakpoints and Panes

| Range | Layout | Notes |
|---|---|---|
| **< 768px** (mobile) | Stacked navigation: sidebar → task pane → task detail as full-screen sheets with a visible back action | The "Add a task" input is a **sticky bottom composer** (one tap away, FR-TSK-01) above the safe-area inset |
| **768 to 1023px** (tablet) | Two panes: task pane + collapsible sidebar (overlay drawer, 280px). Task detail opens as an **overlay side sheet** (360px) over the task pane | Sidebar toggle in the task pane header |
| **>= 1024px** (desktop, tablet landscape) | Three panes: sidebar 280px (resizable 240 to 360px), task pane (fluid), detail panel 360px (320 to 440px) | Matches PRODUCT.md section 8.1. Task pane content is capped at `content-max` 760px and left-aligned with 24px padding |

Pane widths are starting values to be validated in the first prototype (DS-OQ-08).

### 5.4 Safe Areas

Declare `viewport-fit=cover` and pad fixed top and bottom elements with `env(safe-area-inset-*)` (sticky composer, snackbar, bottom sheets).

### 5.5 Touch Targets

- Interactive elements MUST have at least a **44 by 44 CSS px** hit area on coarse pointers (`@media (pointer: coarse)`). On fine pointers the visual control may be smaller (for example the 20px checkbox) but the hit area is at least 32px.
- Extend hit areas with padding or a `::before` pseudo-element, never by enlarging the visual.

---

## 6. Shape and Elevation

| Token | Value | Used for |
|---|---|---|
| `rounded-sm` | 6px | Chips, tags, `kbd`, segmented-control items |
| `rounded-md` | 8px | Buttons, inputs, task rows, menu items, sidebar items |
| `rounded-lg` | 12px | Panels, popovers, menus, dialogs, banners, empty-state tiles |
| `rounded-xl` | 16px | Top corners of bottom sheets |
| `rounded-full` | 9999px | Checkboxes (circle), count dots, avatars-like shapes. **Not** buttons |

| Elevation | Treatment |
|---|---|
| Flat panels (sidebar, task pane, detail) | No shadow. Separated by 1px `border-hairline` |
| Rows | No shadow. `bg-surface` + 1px `border-hairline` |
| Menus, popovers, snackbar | `shadow-popover` + 1px `border-hairline` |
| Dialogs, bottom sheets | `shadow-dialog` + `bg-scrim` behind |
| Dragged row | `shadow-popover` while dragging |

Shadows (light): popover `0 8px 24px -4px rgba(15,15,15,0.12)`, dialog `0 24px 48px -8px rgba(15,15,15,0.20)`. In dark mode use the same offsets with `rgba(0,0,0,0.5)` and rely on the border for edge definition.

---

## 7. Motion

| Token | Value |
|---|---|
| `duration-fast` | 100ms |
| `duration-base` | 200ms |
| `ease-out` | `cubic-bezier(0.16, 1, 0.3, 1)` |

### 7.1 Catalogue (everything not listed does not animate)

| Interaction | Animation | Duration |
|---|---|---|
| Checkbox check | Fill + check mark fade-in | fast |
| Task completes | Row dims, then collapses out of the list into "Completed" | base |
| Detail panel opens (desktop) | Opacity + 8px slide from the inline-end | base |
| Sheet opens (mobile, tablet) | Slide up (bottom sheet) or in (side sheet) | base |
| Menu or popover opens | Opacity + scale 0.98 to 1 | fast |
| Snackbar appears | Slide up 8px + fade in. Fades out on dismiss | base in, fast out |
| Dialog opens | Opacity (scrim and panel) | fast |
| Drag lifts a row | Shadow appears | fast |
| Group expands or collapses | Height and caret rotation | base |

### 7.2 Rules

- Animate only `opacity` and `transform` (plus `height` for expand/collapse). Never animate layout of long lists (NFR-PERF-01).
- No animation on first load, no looping animation, no parallax, no animation on scroll.
- **`prefers-reduced-motion: reduce`:** remove all transforms and height transitions. Opacity changes may remain only if 100ms or shorter, otherwise apply instantly. See the CSS in Section 14.

---

## 8. Iconography

Use Phosphor (`@phosphor-icons/react`), weight `regular`, for the whole app. One family, no emoji, no custom SVG icons.

| Size | Use |
| --- | --- |
| 16px | Chips, inline metadata |
| 20px | Buttons, rows, sidebar (default) |
| 24px | Large touch icon buttons |
| 32px | Empty-state tiles |

Icons inherit `currentColor`. Informational icons beside text use `text-secondary`; icon-only buttons use `text-secondary` and `text-primary` on hover. Every icon-only control needs an `aria-label` and a tooltip (C-18). Decorative icons beside labels use `aria-hidden="true"`.

| Concept | Phosphor icon |
|---|---|
| Tasks (smart view) | `House` |
| Today | `Sun` |
| Upcoming | `CalendarBlank` |
| Trash | `Trash` |
| Group (expand) | `CaretRight` / `CaretDown` |
| List | `List` |
| Add (task, list, group, step) | `Plus` |
| Steps | `ListChecks` |
| Reminder | `Bell` |
| Missed reminders | `BellRinging` |
| Notifications off | `BellSlash` |
| Due date | `CalendarBlank` |
| Overdue | `WarningCircle` |
| Note | `Note` |
| Move to | `FolderOpen` |
| Delete | `Trash` |
| Restore | `ArrowCounterClockwise` |
| Undo | `ArrowUUpLeft` |
| Search | `MagnifyingGlass` |
| Settings | `GearSix` |
| Drag handle | `DotsSixVertical` |
| More actions | `DotsThree` |
| Close | `X` |
| Check (completed) | `Check` |
| Export / Import | `DownloadSimple` / `UploadSimple` |
| Language | `Translate` |
| Theme: light / dark / system | `Sun` / `Moon` / `Desktop` |

---

## 9. Components

Each spec lists tokens, states, and requirement IDs from PRODUCT.md. Build every component for light and dark, keyboard use, and coarse pointers.

| ID | Purpose |
| --- | --- |
| C-01 | App shell and pane layout |
| C-02 | Sidebar navigation tree |
| C-03 | Task pane header |
| C-04 | Quick-add task field |
| C-05 | Task list row |
| C-06 | Completed tasks disclosure |
| C-07 | Task detail panel |
| C-08 | Buttons |
| C-09 | Text fields and search |
| C-10 | Menus, popovers, sheets |
| C-11 / C-11b | Chips and inline messages |
| C-12 | Undo snackbar |
| C-13 | Missed reminders banner |
| C-14 | Confirmation dialogs |
| C-15 | Trash row |
| C-16 | Settings |
| C-17 | Empty states |
| C-18 | Tooltips |

### C-01 App shell (PRODUCT.md section 8.1)

At 1024px and up, show three panes (section 5.3). Separate panes with 1px `border-hairline`; each pane scrolls on its own. The shell sets `color-scheme` and `background: var(--color-bg-canvas)`.

### C-02 Sidebar (`FR-GRP`, `FR-LST`, `FR-VEW`)

**Container:** `bg-sidebar`, padding `space-3`, width 280px. Top to bottom: search (C-09), smart views (Tasks, Today, Upcoming), a `border-hairline` divider, the group/list tree, "New list" and "New group" buttons (ghost, 40px), then Trash and Settings pinned to the bottom.

**Nav item (smart view, list, group):**

| Property | Value |
|---|---|
| Height | 40px (44px coarse) |
| Padding | `space-2` `space-3`, radius `rounded-md` |
| Layout | Icon 20px, label `body-medium`, count at the end |
| Count | `caption-medium`, tabular, `text-tertiary`, no background (FR-LST-09, FR-VEW-05) |
| Default | Text `text-primary`, icon `text-secondary` |
| Hover | `bg-hover` |
| Selected | `primary-subtle` background, icon and count in `primary-text`, text `text-primary` |
| Focus | Focus ring (12.2) |

**Smart-view icon tiles** (optional 28px tile behind the icon, decoration only):

| View | Tile (light / dark tint) | Icon color |
|---|---|---|
| Tasks | `tint-lavender` | `primary-text` |
| Today | `tint-yellow` | `#523410` light, `#f5d75e` dark |
| Upcoming | `tint-sky` | `text-link` |
| Trash | `tint-gray` | `text-secondary` |

**Group row:** a caret button (`aria-expanded`, 44px hit area) + `body-medium` name. The "+" (new list in group, FR-LST-02) and "More" buttons appear on hover and focus, and are **always visible on coarse pointers**. Child lists are indented 28px.

**List row:** icon `List`, name, count. Lists with no group sit at the root, aligned with groups (BR-11 shared position space).

**Inline rename (FR-GRP-01, FR-LST-01):** the label is replaced by an input of identical height, border 2px `focus-ring`, text selected. Enter confirms, Esc cancels. Empty or whitespace shows an inline error (C-11b) and keeps the previous name.

**Drag and drop (FR-LST-06, FR-LST-08, FR-TSK-08):**

| State | Visual |
|---|---|
| Dragging | Item lifts with `shadow-popover`, source slot shows a 1px dashed `border-control` outline |
| Drop inside (onto a group, or a list receiving a task) | `primary-subtle` fill + 2px `focus-ring` outline |
| Drop between | 2px `focus-ring` line with a 6px round cap at the start |
| Drop not allowed (BR-12) | Cursor `not-allowed`, no highlight |

Keyboard and touch alternatives (required): the row's More menu has "Move to…", "Move up", and "Move down". Moves are announced through an `aria-live="polite"` region ("Moved to Work").

**Semantics:** `role="tree"`, `role="treeitem"` with `aria-level`, `aria-expanded`, `aria-selected`. Arrow keys navigate, Right/Left expand and collapse.

### C-03 Task pane header

Show the view or list name in `title-view` as the page `<h1>`. When a list is open, add More (rename, delete). Padding `space-6` horizontal, `space-5` vertical. Below 1024px, lead with back or sidebar toggle. Smart views have no menu.

### C-04 Quick-add input (`FR-TSK-01`, `FR-TSK-02`, `BR-13`)

| Property | Value |
|---|---|
| Height | 48px, radius `rounded-md` |
| Style | `bg-surface`, 1px `border-control`, leading `Plus` icon 20px in `text-secondary` |
| Placeholder | "Add a task" in `text-tertiary` |
| Focus | Border becomes 2px `focus-ring` |
| Behavior | Enter creates the task, clears the input, **keeps focus**. No spinner (writes are local) |
| Desktop | Top of the task pane, under the header |
| Mobile | Sticky bottom composer: `bg-surface`, top 1px `border-hairline`, safe-area padding, font `input-touch` |
| Disabled contexts (Search, Trash) | Not rendered (BR-13) |

### C-05 Task row (`FR-TSK-05`, `FR-TSK-09`, `FR-TSK-10`, `FR-DUE-04`)

Layout: drag handle, checkbox, title with metadata line, More menu.

| Property | Value |
|---|---|
| Container | Min height 48px, padding `space-2` `space-3`, `bg-surface`, 1px `border-hairline`, radius `rounded-md`, 4px gap between rows |
| Title | `body`, `text-primary`, one line, ellipsis |
| Meta line | `caption`, `text-secondary`, 12px gap between items, wraps if needed. Order: step progress, due chip, reminder icon, note icon, list name |
| Drag handle | `DotsSixVertical` 20px, `text-tertiary`, visible on hover and focus (fine pointers). Touch uses long-press to drag |
| More button | `DotsThree`, visible on hover, focus, and coarse pointers |
| List name | Chip with `tint-gray` background, `text-secondary`. Shown only when the view spans multiple lists (FR-VEW-06). Not shown for standalone tasks |

**Meta items:**

| Item | Appearance |
|---|---|
| Step progress | `ListChecks` 16px + "2/5" (tabular). Hidden when there are no steps |
| Due chip | Neutral (future): `CalendarBlank` 16px + date in `text-secondary`, no background. Today: `primary-text` on `primary-subtle`. Overdue: `WarningCircle` + date in `danger-text` on `danger-subtle`. Chip height 24px, padding `2px 8px`, radius `rounded-sm` |
| Reminder | `Bell` 16px, `text-secondary`, with accessible name "Reminder set for …" |
| Note | `Note` 16px, `text-secondary` |

**Checkbox (circle):** 20px visual, 1.5px `border-control`. Checked: `primary` fill, white `Check` icon (bold, 12px). Hover on unchecked shows a faint check (40 percent opacity). Hit area per 5.5. `role="checkbox"`, `aria-checked`, label is the task title.

**States:**

| State | Visual |
|---|---|
| Hover | `bg-hover` |
| Selected (detail open) | `primary-subtle` + 2px inline-start bar in `primary-text` |
| Focus-visible | Focus ring (12.2) |
| Completed | Checked checkbox, title `text-tertiary` + line-through, meta items at `text-tertiary` |
| Dragging | `shadow-popover` |

Click or tap on the row (not the checkbox, handle, or More) opens the detail panel (FR-TSK-11). Enter opens it when the row is focused. Space toggles completion when the checkbox is focused.

### C-06 Completed section (`FR-TSK-06`)

Full-width disclosure at the bottom of the list: caret, "Completed" in `body-medium`, count in `caption-medium` (`text-tertiary`). Collapsed by default (`aria-expanded`). Rows inside use the completed state from C-05.

### C-07 Task detail panel (`FR-TSK-04`, steps, reminders, due dates, notes)

`bg-surface`, left `border-hairline`, padding `space-5`, scrolls independently. On < 1024px it is an overlay sheet with a close (`X`) button and a visible back action on mobile.

**Order, top to bottom:**

1. **Header:** checkbox (C-05) + title as a borderless auto-height textarea in `title-md`. On hover the field shows `bg-hover`. On focus it shows a 2px `focus-ring` border. Edits auto-save.
2. **Steps:** a list of step rows (min 44px: checkbox 20px, title `body`, inline-editable on click, More menu with Delete, Promote to task (MAY), Move up, Move down, plus a drag handle). Completed steps use line-through and `text-tertiary`. Below the list, the **Add step** row: `Plus` icon + input "Add step" (Enter adds and keeps focus).
3. **Action rows** (each 48px, full width, 1px `border-soft` divider, icon 20px + label `body`, value on the next line or at the end in `caption`):
   - **Remind me:** unset label "Remind me". Set: the label becomes the formatted time in `primary-text` and a trailing `X` clears it.
   - **Add due date:** same pattern. A time chip appears after a date is set (FR-DUE-02).
4. **Note** (FR-NOT-01): label "Note" (`body-medium`) then a multi-line textarea, min height 120px, `body`, `bg-surface`, 1px `border-control`, radius `rounded-md`. A character counter (`caption`, `text-tertiary`) appears only above 9,000 characters (limit 10,000). URLs auto-link in `text-link` and are always underlined. Notes are plain text only (FR-NOT-03).
5. **Footer bar** (pinned): "Created Nov 14" in `caption` `text-tertiary`, and two ghost buttons: **Move to** (`FolderOpen`) and **Delete** (`Trash`, text and icon in `danger-text`).

### C-08 Buttons

| Variant | Background | Text and border | Use |
| --- | --- | --- | --- |
| Primary | `primary`, hover `primary-hover`, pressed `primary-pressed` | `text-on-primary` | One main action per view or dialog (P2) |
| Secondary | transparent | `text-primary`, 1px `border-control`, hover `bg-hover` | Cancel, import, export |
| Ghost | transparent | `text-secondary`, hover `bg-hover` and `text-primary` | Toolbars, sidebar "New list" |
| Danger outline | transparent | `danger-text`, 1px `border-control`, hover `danger-subtle` | Delete, Empty trash |
| Danger filled | `danger-fill`, hover `danger-fill-hover` | white | Dialog confirm only (`FR-TRS-04`, `FR-DAT-03`) |
| Icon button | transparent | `text-secondary`, 40×40 visual, `rounded-md`, 44px hit on coarse pointers | Close, More, carets |
| Disabled | `border-hairline` (light) or `#2e2d2a` (dark) | `text-disabled` | Not mouse-focusable; `aria-disabled` when keyboard focus needs explanation |

Shared: 40px height, padding `10px 18px`, `rounded-md`, `button` typography, 20px icons with `space-2` gap. Rectangular only (no pills). Labels do not wrap.

### C-09 Inputs and search (`FR-SRC`)

| Property | Value |
|---|---|
| Text input and textarea | Height 44px (textarea min 120px), padding `space-3` `space-4`, `bg-surface`, 1px `border-control`, radius `rounded-md`, `body` (`input-touch` below 768px) |
| Placeholder | `text-tertiary` |
| Focus | Border 2px `focus-ring` (no extra outline) |
| Invalid | Border 2px `danger-text`, inline message below (C-11b). `aria-invalid="true"`, message linked with `aria-describedby` |
| Disabled | `bg-hover`, `text-disabled` |
| Search | Same as text input, leading `MagnifyingGlass`, at the top of the sidebar. A `kbd` hint "Ctrl K" or "⌘K" (mono 12px, `bg-hover`, `rounded-sm`) appears only on fine pointers when not focused (FR-SRC-01) |
| Search results | Rows use C-05 plus a `caption` showing which part matched (title, step, or note). Completed results show the Completed state |

**Date and time pickers (FR-REM-03, FR-DUE-01, FR-DUE-02):** shown in a popover (desktop) or bottom sheet (< 768px). Calendar grid of 7 columns with 40px day cells (44px coarse), week start from the locale (`FR-LOC-04` in PRODUCT.md), weekday labels `caption-medium`. Today: 1px `border-control` ring. Selected: `primary` fill with white text. Outside-month days: `text-tertiary`. Past dates for a reminder are disabled and explained inline (BR-08). The time field is a two-part `HH:mm` input following the locale's 12 or 24 hour format. Native `<input type="date|time">` MAY be used on coarse pointers if styled to match the tokens.

### C-10 Menus, popovers, and sheets

| Property | Value |
|---|---|
| Container | `bg-elevated`, 1px `border-hairline`, `shadow-popover`, radius `rounded-lg`, padding `space-1` |
| Item | Height 40px (44px coarse), padding `space-2` `space-3`, radius `rounded-md`, icon 20px + label `body`, optional value at the end in `caption` `text-secondary` |
| Hover / keyboard focus | `bg-hover`, focus ring inset |
| Destructive item | Text and icon in `danger-text` |
| Divider | 1px `border-soft`, margin `space-1` 0 |
| Behavior | Esc closes and returns focus to the trigger. Arrow keys move. Type-ahead is a SHOULD |
| Bottom sheet (< 768px) | Radius `rounded-xl` on top corners, a 36 by 4px `border-control` handle (decorative), max height 80vh, `bg-scrim` behind |

**Remind me menu (FR-REM-01, BR-07):** items **Later today** (value "17:10"), **Tomorrow** (value "Sat 09:00"), **Next week** (value "Mon 09:00"), then a divider and **Pick a date & time**. "Later today" is **omitted** when BR-07 says so, not disabled. When a reminder exists, add **Remove reminder** (destructive item) at the end.

**Move to picker (FR-TSK-08, FR-LST-06):** a popover (desktop) or sheet (mobile) with a search input at the top, then a tree: **No list** (or **No group** for lists) first, then groups with indented lists. Deleted containers never appear (BR-12). The current location shows a `Check`.

### C-11 Chips and counts

Chips: 24px tall, padding `2px 8px`, `rounded-sm`, `caption-medium`, optional 16px icon. Counts in the sidebar are plain tabular text (C-02), not pills. Chips always pair color with an icon or label.

### C-11b Inline messages

A row with a 16px icon and `caption` text, placed directly below the related control (not in a modal; see PRODUCT.md section 8.3).

| Variant | Icon | Text color | Background |
|---|---|---|---|
| Error | `WarningCircle` | `danger-text` | none (or `danger-subtle` when a block) |
| Warning | `Warning` | `warning-text` | `warning-subtle` when a block |
| Info (for example notifications off, FR-REM-07) | `BellSlash` | `text-secondary` | `tint-sky` when a block |

Block variants use padding `space-2` `space-3` and radius `rounded-md`. Error messages say what is wrong and how to fix it (see 10.3).

### C-12 Snackbar (undo after delete)

| Property | Value |
|---|---|
| Position | Bottom-center, 24px above the viewport (safe-area aware). On mobile it sits 8px above the bottom composer |
| Size | Min width 320px, max 480px, min height 48px, padding `space-3` `space-4`, radius `rounded-md` |
| Colors | `snackbar-bg`, `snackbar-text`. Dark mode adds a 1px `border-hairline`. Action uses `snackbar-action`, `button` type, 44px target, with an `ArrowUUpLeft` icon for Undo |
| Duration | Auto-dismiss after **8 seconds** (PRODUCT.md section 8.2). Timer pauses on hover and focus |
| Behavior | One visible at a time: a newer delete replaces the older one (the older item remains restorable from Trash). `role="status"`, `aria-live="polite"`. Esc or an `X` dismisses |
| Persistent variant | "Update ready" with a **Reload** action (NFR-OFF-03) stays until the user acts |

### C-13 Missed reminders banner (`FR-REM-06`, `BR-15`)

Show under the task pane header on app start and when the app regains focus while any reminders were missed.

- Container: `banner-bg`, 1px `border-hairline`, radius `rounded-lg`, padding `space-3` `space-4`, margin-bottom `space-4`. `role="region"`, `aria-label="Missed reminders"`.
- Header: `BellRinging` 20px in `warning-text`, text "N missed reminders" in `body-medium`, and a secondary small button "Dismiss all".
- Body: one line per task: title (button, opens the task) and the original reminder time in `caption`. Each line has a dismiss `X` button (sets `reminderFiredAt`, BR-15).
- Never auto-dismisses. No animation.

### C-14 Dialog (destructive and import confirmations)

| Property | Value |
|---|---|
| Container | Centered, width min(420px, 100% minus 32px), `bg-elevated`, radius `rounded-lg`, padding `space-6`, `shadow-dialog`, `bg-scrim` behind |
| Content | Title `title-md`, body `body` in `text-secondary`, 16px gap |
| Actions | Right-aligned: Secondary "Cancel" then Primary or Danger-filled confirm. Below 768px they stack, full width, confirm first |
| Focus | Trapped. Initial focus on **Cancel** for destructive dialogs. Esc cancels. Focus returns to the trigger |
| Allowed uses | Only destructive and import confirmations named in PRODUCT.md (no other blocking dialogs; see section 8.3) |
| Import errors (FR-DAT-05) | Body shows a scrollable list (max height 240px) in `mono`, each line with a `WarningCircle`. Single action: "Close" |

### C-15 Trash row (`FR-TRS-02` to `FR-TRS-04`)

Same rhythm as C-05, without checkbox or drag handle: type icon (`FolderSimple` for a group, `List` for a list, `CheckCircle` for a task), name in `body`, and a `caption` meta line: "Deleted Nov 14" plus, for cascades, "2 lists, 3 tasks". Trailing actions: **Restore** (secondary, small) and **Delete forever** (danger outline). On narrow widths both move into the More menu. A view toolbar has **Empty trash** (danger outline). Items deleted in one cascade appear as one entry (the parent).

### C-16 Settings (language, theme, data)

Single column, max width 560px, sections separated by `border-soft`, each with a `title-md` heading.

- **Language:** segmented control with "English" and "Bahasa Indonesia" (each label in its own language).
- **Appearance:** segmented control "Light", "Dark", "System", each with its icon.
- **Data:** secondary buttons "Export data" (`DownloadSimple`) and "Import data" (`UploadSimple`) with a `caption` hint. Import then asks for Merge (default) or Replace everything inside a dialog (C-14).

**Segmented control:** container `bg-hover`, padding 2px, radius `rounded-md`, height 40px. Items radius `rounded-sm`. Selected item `bg-surface` + 1px `border-hairline` + `text-primary`. Unselected `text-secondary`. `role="radiogroup"`, arrow keys move selection.

### C-17 Empty states (PRODUCT.md section 8.3)

Centered block, max width 320px: a 64px tile (`rounded-lg`, a `tint-*` background) with a 32px icon, a `title-md` title, a `body` description in `text-secondary`, and an optional secondary button. Copy is in 10.4. Never use illustrations or emoji.

### C-18 Tooltip

Icon-only controls only. Show after 500ms hover or immediately on keyboard focus. Style: `snackbar-bg`, `snackbar-text`, `caption`, `rounded-sm`, padding `4px 8px`. Do not hide essential information in tooltips alone.

---

## 10. UI writing

### 10.1 Voice

Plain and direct. Sentence case, active voice. Use the words users use ("Trash", not "soft-deleted entities"). Errors say what went wrong and what to do next, without apologizing. Empty states suggest the next step. No emoji, exclamation marks, or filler.

### 10.2 Consistency

An action keeps one name across the flow: the "Delete" button produces "Task deleted" (not "Removed"), and "Restore" produces "Restored". Use the same terms as the glossary in PRODUCT.md section 3.

### 10.3 Message Patterns

| Situation | Copy (English) |
|---|---|
| Task deleted | "Task deleted" + **Undo** |
| List deleted | "List and 3 tasks deleted" + **Undo** (FR-LST-05) |
| Group deleted | "Group, 2 lists, and 3 tasks deleted" + **Undo** (FR-GRP-03) |
| Step deleted | "Step deleted" + **Undo** |
| Restore detached (BR-04) | "Restored to the top level because its group is still in Trash." |
| Empty name | "Enter a name." |
| Reminder in the past (BR-08) | "Choose a time in the future." |
| Notifications off (FR-REM-07) | "Notifications are off. Your reminder is saved and will show up here when you open the app." |
| Import invalid (FR-DAT-05) | Title "Can't import this file", then the list of problems. Footer: "Nothing was changed." |
| Import newer version (FR-DAT-06) | "This file was made with a newer version of the app. Update the app and try again." |
| Delete forever | Title "Delete forever?", body "This can't be undone." Actions "Cancel" and "Delete forever" |
| Replace everything | Title "Replace all data?", body "This replaces everything in the app with the contents of the file. Export your data first if you want a backup." Actions "Cancel" and "Replace everything" |

### 10.4 Empty-State Copy

| View | Title (EN) | Description (EN) | Title (ID) | Description (ID) |
|---|---|---|---|---|
| Tasks | "No tasks yet" | "Type in the box above and press Enter to add one." | "Belum ada tugas" | "Ketik di kotak di atas lalu tekan Enter untuk menambahkan." |
| Today | "Nothing due today" | "Tasks with today's date show up here." | "Tidak ada yang jatuh tempo hari ini" | "Tugas yang jatuh tempo hari ini akan muncul di sini." |
| Upcoming | "No upcoming tasks" | "Set a due date on a task to see it here." | "Belum ada tugas mendatang" | "Atur tanggal jatuh tempo pada tugas agar muncul di sini." |
| Trash | "Trash is empty" | "Deleted groups, lists, and tasks stay here for 30 days." | "Sampah kosong" | "Grup, daftar, dan tugas yang dihapus disimpan di sini selama 30 hari." |
| Empty list | "This list is empty" | "Add your first task above." | "Daftar ini kosong" | "Tambahkan tugas pertama Anda di atas." |
| Search, no match | "No matches for “{query}”" | "Try different words or check the spelling." | "Tidak ada hasil untuk “{query}”" | "Coba kata lain atau periksa ejaannya." |

### 10.5 Terminology (EN / ID)

| EN | ID |
|---|---|
| Group | Grup |
| List | Daftar |
| Task | Tugas |
| Step | Langkah |
| Remind me | Ingatkan saya |
| Due date | Tanggal jatuh tempo |
| Note | Catatan |
| Trash | Sampah |
| Move to | Pindahkan ke |
| Undo | Urungkan |
| Restore | Pulihkan |

This glossary is a starting point for English and Indonesian translation dictionaries (`FR-LOC-02`). Ship user-visible strings from dictionaries, not hard-coded in components.

### 10.6 Dates and Numbers

Use `Intl.DateTimeFormat`, `Intl.RelativeTimeFormat`, and `Intl.PluralRules` (FR-LOC-04). Relative labels for the nearest days ("Today", "Tomorrow", "Yesterday"), then a short weekday and date ("Mon, Nov 16"). Time follows the locale's 12 or 24 hour convention. Never build date strings by concatenation.

---

## 11. Responsive and Platform Behavior

- **Web first, Tauri-ready.** Components MUST NOT depend on browser-only chrome. Styling relies on tokens and standard CSS so the same UI renders in a Tauri webview (desktop and mobile). Use `env(safe-area-inset-*)` for notches and home indicators.
- **Pointers:** design for `pointer: fine` and `pointer: coarse` separately (hover-only affordances MUST have a persistent equivalent on coarse pointers).
- **Text scale:** layouts MUST survive 200 percent zoom and longer Indonesian strings. No fixed-width labels, no clipped buttons (let controls grow in width, never wrap button labels), truncate only task titles in rows.
- **PWA chrome:** `theme-color` meta and manifest `theme_color` / `background_color` use the canvas colors (`#faf9f5` light, `#141413` dark). App icons follow standard PWA sizes (192, 512, plus a maskable 512) and are otherwise out of scope (DS-OQ-07).

---

## 12. Accessibility (WCAG 2.1 AA; PRODUCT.md section 8.5)

### 12.1 Contrast

All text pairs in the token set meet 4.5:1 and all control boundaries, rings, and focus indicators meet 3:1 (Appendix A). New color pairs MUST be verified before use.

### 12.2 Focus

```css
:focus-visible {
  outline: 2px solid var(--color-focus-ring);
  outline-offset: 2px;
}
```

- Never remove the outline without an equal replacement.
- Text inputs use the 2px border change instead (C-09), which is the visible indicator.
- Rows and menu items inside clipped containers use `outline-offset: -2px` so the ring is not cut off.

### 12.3 Other Rules

| Area | Rule |
|---|---|
| Color independence | Overdue = icon + text. Completed = strike-through + checkbox. Selected = bar + tint (P4) |
| Targets | 44 by 44 CSS px on coarse pointers (5.5) |
| Names | Every control has a visible label or `aria-label`. Inputs have associated labels |
| Landmarks | `nav` for the sidebar, `main` for the task pane, `aside` (labelled) for the detail panel |
| Live regions | Snackbar and move announcements use `aria-live="polite"`. The missed reminders banner is a labelled region |
| Keyboard | Everything operable without a mouse. Drag and drop always has "Move to" and "Move up/down" (PRODUCT.md section 8.4) |
| Reduced motion | See 7.2 |
| Forced colors | In `@media (forced-colors: active)` borders use `CanvasText` and the checked checkbox uses `Highlight` |
| Increased contrast | In `@media (prefers-contrast: more)` map `border-hairline` and `border-soft` to the `border-control` value |
| Drag only | Never make drag the only way to do something |

---

## 13. Implementation Guidance

### 13.1 Rules

- All styling flows from tokens. Components use `var(--color-*)`, `var(--space-*)`, `var(--radius-*)`, and so on. No hex values, no magic numbers.
- One global stylesheet declares tokens (Section 14). Components never redefine tokens.
- Theme selection: `data-theme="light|dark"` on `<html>` overrides the system preference. Without it, `prefers-color-scheme` applies. Set `color-scheme` accordingly so form controls and scrollbars match.
- Prefer native elements (`button`, `input`, `dialog`, `details`) and add ARIA only where native semantics are missing.

### 13.2 Recommended Libraries (SHOULD)

| Need | Choice | Reason |
|---|---|---|
| Icons | `@phosphor-icons/react` | Single family (Section 8) |
| Accessible primitives (menu, popover, dialog, tooltip, radio group) | Radix Primitives (unstyled), styled only with these tokens | Keyboard and ARIA behavior done, no visual opinion |
| Drag and drop | A library with keyboard and touch sensors (for example dnd-kit) | Required keyboard alternative |

This is a recommendation. Layering rules in PRODUCT.md (`TC-06`) still apply: none of these libraries may leak into the domain or application layers.

### 13.3 Tailwind v4 Mapping (only if Tailwind is adopted)

Expose the CSS variables as theme values and never put hex values in the Tailwind config:

```css
@import "tailwindcss";

@theme inline {
  --color-canvas: var(--color-bg-canvas);
  --color-surface: var(--color-bg-surface);
  --color-ink: var(--color-text-primary);
  --color-accent: var(--color-primary);
  --radius-md: var(--radius-md);
  --font-sans: var(--font-sans);
}
```

### 13.4 Font Declaration

```css
@font-face {
  font-family: "Geist";
  src: url("/fonts/Geist-Variable.woff2") format("woff2");
  font-weight: 100 900;
  font-style: normal;
  font-display: swap;
}
@font-face {
  font-family: "Geist Mono";
  src: url("/fonts/GeistMono-Variable.woff2") format("woff2");
  font-weight: 100 900;
  font-style: normal;
  font-display: swap;
}
```

---

## 14. CSS Variables (canonical implementation)

This block mirrors Section 2. If they ever differ, fix the mismatch in the same change.

```css
:root {
  color-scheme: light;

  /* Surfaces */
  --color-bg-canvas: #faf9f5;
  --color-bg-sidebar: #f6f5f4;
  --color-bg-surface: #ffffff;
  --color-bg-elevated: #ffffff;
  --color-bg-hover: #f0eeec;
  --color-bg-pressed: #e5e3df;
  --color-bg-scrim: rgba(20, 20, 19, 0.4);

  /* Text */
  --color-text-primary: #141413;
  --color-text-secondary: #5d5b54;
  --color-text-tertiary: #6b6962;
  --color-text-disabled: #a4a097;
  --color-text-on-primary: #ffffff;
  --color-text-link: #0069c4;
  --color-text-link-pressed: #005bab;

  /* Borders */
  --color-border-hairline: #e5e3df;
  --color-border-soft: #ede9e4;
  --color-border-control: #8a867e;

  /* Accent */
  --color-primary: #5645d4;
  --color-primary-hover: #4e3ec9;
  --color-primary-pressed: #4534b3;
  --color-primary-text: #5645d4;
  --color-primary-subtle: #e6e0f5;
  --color-focus-ring: #5645d4;

  /* Status */
  --color-danger-fill: #e03131;
  --color-danger-fill-hover: #c92a2a;
  --color-danger-text: #c92a2a;
  --color-danger-subtle: #fdecec;
  --color-warning-text: #b34700;
  --color-warning-subtle: #ffe8d4;
  --color-success-text: #12792a;
  --color-success-subtle: #d9f3e1;

  /* Components */
  --color-banner-bg: #fef7d6;
  --color-snackbar-bg: #141413;
  --color-snackbar-text: #faf9f5;
  --color-snackbar-action: #b4a8ff;

  /* Decorative tints */
  --color-tint-peach: #ffe8d4;
  --color-tint-rose: #fde0ec;
  --color-tint-mint: #d9f3e1;
  --color-tint-lavender: #e6e0f5;
  --color-tint-sky: #dcecfa;
  --color-tint-yellow: #fef7d6;
  --color-tint-cream: #f8f5e8;
  --color-tint-gray: #f0eeec;

  /* Elevation */
  --shadow-popover: 0 8px 24px -4px rgba(15, 15, 15, 0.12);
  --shadow-dialog: 0 24px 48px -8px rgba(15, 15, 15, 0.2);

  /* Typography */
  --font-sans: "Geist", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --font-mono: "Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  --text-title-view: 600 28px/1.25 var(--font-sans);
  --text-title-md: 600 18px/1.4 var(--font-sans);
  --text-body: 400 14px/1.5 var(--font-sans);
  --text-body-medium: 500 14px/1.5 var(--font-sans);
  --text-button: 500 14px/1.3 var(--font-sans);
  --text-caption: 400 12px/1.4 var(--font-sans);
  --text-caption-medium: 500 12px/1.4 var(--font-sans);
  --text-input-touch: 400 16px/1.4 var(--font-sans);
  --text-mono: 400 13px/1.5 var(--font-mono);

  /* Spacing */
  --space-0-5: 2px;
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 20px;
  --space-6: 24px;
  --space-8: 32px;
  --space-10: 40px;
  --space-12: 48px;
  --space-16: 64px;

  /* Shape */
  --radius-sm: 6px;
  --radius-md: 8px;
  --radius-lg: 12px;
  --radius-xl: 16px;
  --radius-full: 9999px;

  /* Sizes */
  --size-control: 40px;
  --size-input: 44px;
  --size-row: 48px;
  --size-touch-target: 44px;
  --size-sidebar: 280px;
  --size-detail: 360px;
  --size-content-max: 760px;

  /* Motion */
  --duration-fast: 100ms;
  --duration-base: 200ms;
  --ease-out: cubic-bezier(0.16, 1, 0.3, 1);
}

/* Dark: follows the system unless the user chose Light */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) { /* dark tokens, see below */
    color-scheme: dark;
    --color-bg-canvas: #141413;
    --color-bg-sidebar: #1a1a18;
    --color-bg-surface: #1f1f1d;
    --color-bg-elevated: #262624;
    --color-bg-hover: #2a2a27;
    --color-bg-pressed: #33332f;
    --color-bg-scrim: rgba(0, 0, 0, 0.6);
    --color-text-primary: #faf9f5;
    --color-text-secondary: #bbb8b1;
    --color-text-tertiary: #a4a097;
    --color-text-disabled: #6b6862;
    --color-text-link: #74b9ff;
    --color-text-link-pressed: #a5d3ff;
    --color-border-hairline: #2e2d2a;
    --color-border-soft: #262522;
    --color-border-control: #7a7771;
    --color-primary: #6755e0;
    --color-primary-hover: #5e4cda;
    --color-primary-pressed: #5645d4;
    --color-primary-text: #9a8cf5;
    --color-primary-subtle: #312e47;
    --color-focus-ring: #9a8cf5;
    --color-danger-text: #ff8787;
    --color-danger-subtle: #3a1f22;
    --color-warning-text: #ffa94d;
    --color-warning-subtle: #3a2a17;
    --color-success-text: #69db7c;
    --color-success-subtle: #1e3e23;
    --color-banner-bg: #4e472b;
    --color-snackbar-bg: #262624;
    --color-snackbar-action: #9a8cf5;
    --color-tint-peach: #492c17;
    --color-tint-rose: #502e43;
    --color-tint-mint: #1e3e23;
    --color-tint-lavender: #33264c;
    --color-tint-sky: #183247;
    --color-tint-yellow: #4e472b;
    --color-tint-cream: #353431;
    --color-tint-gray: #343432;
    --shadow-popover: 0 8px 24px -4px rgba(0, 0, 0, 0.5);
    --shadow-dialog: 0 24px 48px -8px rgba(0, 0, 0, 0.5);
  }
}

/* Dark: user explicitly chose Dark (same values as above, keep both blocks in sync) */
:root[data-theme="dark"] {
  color-scheme: dark;
  --color-bg-canvas: #141413;
  --color-bg-sidebar: #1a1a18;
  --color-bg-surface: #1f1f1d;
  --color-bg-elevated: #262624;
  --color-bg-hover: #2a2a27;
  --color-bg-pressed: #33332f;
  --color-bg-scrim: rgba(0, 0, 0, 0.6);
  --color-text-primary: #faf9f5;
  --color-text-secondary: #bbb8b1;
  --color-text-tertiary: #a4a097;
  --color-text-disabled: #6b6862;
  --color-text-link: #74b9ff;
  --color-text-link-pressed: #a5d3ff;
  --color-border-hairline: #2e2d2a;
  --color-border-soft: #262522;
  --color-border-control: #7a7771;
  --color-primary: #6755e0;
  --color-primary-hover: #5e4cda;
  --color-primary-pressed: #5645d4;
  --color-primary-text: #9a8cf5;
  --color-primary-subtle: #312e47;
  --color-focus-ring: #9a8cf5;
  --color-danger-text: #ff8787;
  --color-danger-subtle: #3a1f22;
  --color-warning-text: #ffa94d;
  --color-warning-subtle: #3a2a17;
  --color-success-text: #69db7c;
  --color-success-subtle: #1e3e23;
  --color-banner-bg: #4e472b;
  --color-snackbar-bg: #262624;
  --color-snackbar-action: #9a8cf5;
  --color-tint-peach: #492c17;
  --color-tint-rose: #502e43;
  --color-tint-mint: #1e3e23;
  --color-tint-lavender: #33264c;
  --color-tint-sky: #183247;
  --color-tint-yellow: #4e472b;
  --color-tint-cream: #353431;
  --color-tint-gray: #343432;
  --shadow-popover: 0 8px 24px -4px rgba(0, 0, 0, 0.5);
  --shadow-dialog: 0 24px 48px -8px rgba(0, 0, 0, 0.5);
}

/* Base */
html { background: var(--color-bg-canvas); color: var(--color-text-primary); font: var(--text-body); }
:focus-visible { outline: 2px solid var(--color-focus-ring); outline-offset: 2px; }
@media (max-width: 767px) { input, textarea { font: var(--text-input-touch); } }

/* Reduced motion */
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}

/* Increased contrast */
@media (prefers-contrast: more) {
  :root { --color-border-hairline: var(--color-border-control); --color-border-soft: var(--color-border-control); }
}
```

---

## 15. Do and don't

| Do | Don't |
|---|---|
| Use purple for the one primary action, checked state, selection, focus, and the "today" chip | Use purple for body text, large backgrounds, or more than one filled button per view |
| Keep links (blue) and actions (purple) visually distinct | Use `text-link` for buttons, or purple for URLs in notes |
| Use `border-control` for anything the user must recognize as a control | Use `border-hairline` as an input border |
| Use flat panels with hairlines, and shadows for floating layers only | Add shadows to rows, panels, or sidebar items |
| Keep rectangles (8px) for buttons and inputs | Use pill-shaped buttons |
| Pair every status color with an icon or text | Show overdue or error by color alone |
| Use the Phosphor family at one weight | Mix icon libraries, hand-draw icons, or use emoji |
| Write sentence case, active voice | Use ALL CAPS labels, exclamation marks, or "→" in button text |
| Put copy in dictionaries (FR-LOC-02) | Hard-code strings in components |
| Verify contrast before introducing a color | Reuse Notion semantic fills as text color |
| Animate only in response to a user action | Add decorative, looping, or on-load animation |

---

## 16. Assumptions and open questions

Use these defaults when the spec is silent unless the product owner overrides them.

| ID | Item | Default used |
|---|---|---|
| DS-OQ-01 | Typeface | Geist and Geist Mono, self-hosted. Swappable by changing `--font-sans` and the font files only |
| DS-OQ-02 | Checkbox shape | Circle (matches the Microsoft To Do pattern described in PRODUCT.md) |
| DS-OQ-03 | Deviations from the reference palettes | Tertiary text, control border, link blue, semantic text colors, and dark primary were adjusted to pass AA (see 3.4) |
| DS-OQ-04 | Dark palette | Derived by this document, pending visual review in a real prototype |
| DS-OQ-05 | Body size | 14px (Notion) rather than 12px (Anthropic) |
| DS-OQ-06 | Component libraries | Radix Primitives and Phosphor are recommended, not mandatory (13.2) |
| DS-OQ-07 | Brand identity (name, logo, PWA icons) | Out of scope for this document. Only standard PWA icon sizes are specified |
| DS-OQ-08 | Pane widths and breakpoint behavior | Starting values (280 / 360 / 760px, breakpoints 768 and 1024). To be validated in the first prototype |
| DS-OQ-09 | List-name chip in Today and Upcoming | Neutral `tint-gray` chip (PRODUCT.md does not define per-list colors) |
| DS-OQ-10 | Per-list colors or icons | Not in the MVP. If added later, update PRODUCT.md first, then map to `tint-*` tokens |
| DS-OQ-11 | Mobile composer position | Sticky bottom on mobile, top on desktop (PRODUCT.md FR-TSK-01 allows either) |

---

## Appendix A: Verified Contrast Matrix

Thresholds: text 4.5:1, control boundaries, rings, and graphical objects 3:1. Ratios were calculated with the WCAG 2.1 relative luminance formula. All rows pass.

### Light

| Pair | Ratio |
|---|---|
| `text-primary` on canvas / surface / sidebar | 17.50 / 18.43 / 16.93 |
| `text-secondary` on canvas / surface / sidebar | 6.45 / 6.80 / 6.24 |
| `text-tertiary` on canvas / surface / sidebar / hover | 5.22 / 5.49 / 5.05 / 4.75 |
| `text-on-primary` on `primary` / `primary-pressed` | 6.57 / 8.77 |
| `primary-text` on canvas / surface / `primary-subtle` | 6.23 / 6.57 / 5.11 |
| `text-primary` on `primary-subtle` | 14.35 |
| `text-link` on canvas / surface | 5.22 / 5.50 |
| `danger-text` on canvas / sidebar / `danger-subtle` | 5.18 / 5.01 / 4.78 |
| `warning-text` on surface / `warning-subtle` | 5.50 / 4.65 |
| `success-text` on surface / `success-subtle` | 5.53 / 4.71 |
| `text-primary` on `banner-bg` | 17.11 |
| `snackbar-text` / `snackbar-action` on `snackbar-bg` | 17.50 / 8.77 |
| `border-control` on canvas / surface / sidebar | 3.44 / 3.63 / 3.33 |
| `focus-ring` on canvas / sidebar | 6.23 / 6.03 |

### Dark

| Pair | Ratio |
|---|---|
| `text-primary` on canvas / sidebar / surface / elevated / hover | 17.50 / 16.54 / 15.67 / 14.39 / 13.66 |
| `text-secondary` on canvas / sidebar / surface / elevated / hover | 9.31 / 8.80 / 8.34 / 7.66 / 7.27 |
| `text-tertiary` on canvas / sidebar / surface / elevated / hover | 7.07 / 6.68 / 6.33 / 5.81 / 5.52 |
| `text-on-primary` on `primary` / `primary-pressed` | 5.31 / 6.57 |
| `primary-text` on canvas / surface / elevated / `primary-subtle` | 6.53 / 5.85 / 5.37 / 4.62 |
| `text-primary` on `primary-subtle` | 12.36 |
| `text-link` on canvas / surface | 8.89 / 7.96 |
| `danger-text` on surface / `danger-subtle` | 7.13 / 6.48 |
| `warning-text` on surface / `warning-subtle` | 8.67 / 7.24 |
| `success-text` on surface / `success-subtle` | 9.45 / 6.80 |
| `text-primary` on `banner-bg` | 8.82 |
| `snackbar-text` / `snackbar-action` on `snackbar-bg` | 14.39 / 5.37 |
| `border-control` on canvas / sidebar / surface / elevated | 4.13 / 3.90 / 3.70 / 3.40 |
| `focus-ring` on canvas / elevated | 6.53 / 5.37 |
