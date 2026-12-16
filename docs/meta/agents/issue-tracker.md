# Issue tracker

Local markdown under `.scratch/`. Skills that **publish** or **fetch** tickets use this layout.

## Layout

| Artifact | Path |
| -------- | ---- |
| Feature home | `.scratch/<feature-slug>/` |
| Spec | `.scratch/<feature-slug>/spec.md` |
| Issue | `.scratch/<feature-slug>/issues/<NN>-<slug>.md` (`NN` from `01`, one file per ticket) |

Each issue file carries:

- `Status:` near the top — triage string from `triage-labels.md`
- `## Comments` at the bottom — append conversation there

## Publish

When a skill says to publish to the issue tracker:

1. Pick or create `.scratch/<feature-slug>/`.
2. Add or update the issue file at the path above.
3. Set `Status:` and any required body fields the skill names.

**Done** when the file exists on disk, paths match this layout, and `Status:` is set.

## Fetch

When a skill says to fetch a ticket:

1. Read the path the user or skill gave (feature slug + `issues/<NN>-<slug>.md`).
2. Treat the file body as the ticket; read `Status:` and `## Comments`.

**Done** when the referenced file has been read and its `Status:` is known.

## Wayfinder

Reach this section only when running `/wayfinder`. Wayfinder uses a **map** plus **child** issue files under one **effort** directory.

| Piece | Path / rule |
| ----- | ----------- |
| Map | `.scratch/<effort>/map.md` — Notes, Decisions-so-far, Fog |
| Child | `.scratch/<effort>/issues/NN-<slug>.md` — question in body; `Type:` (`research` \| `prototype` \| `grilling` \| `task`); `Status:` `claimed` \| `resolved` |
| Blocked by | `Blocked by: NN, NN` near top; unblocked when every listed child is `resolved` |

**Frontier** — scan `issues/` for tickets that are open, unblocked, and not `claimed`; lowest `NN` wins.

**Claim** — set `Status: claimed` and save before any work.

**Resolve** — append under `## Answer`, set `Status: resolved`, then append a short gist + link into the map’s Decisions-so-far in `map.md`.

**Done** on resolve when the child is `resolved`, `## Answer` is filled, and the map records the decision pointer.