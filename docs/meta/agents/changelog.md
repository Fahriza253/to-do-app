# Changelog

How agents record shipped, user-visible work in the repository release log.

**Owner file:** root `CHANGELOG.md` (Keep a Changelog 1.1.0, Semantic Versioning). Do not start a second changelog elsewhere.

**Prose skills:** Load `technical-writing` and `writing-changelogs` before you add or edit entries. They govern truth, tone, and entry shape.

## When to touch the changelog

| Situation | Action |
| --------- | ------ |
| Change affects what users or integrators can see or do | Add or extend an entry under `## [Unreleased]` in the same change (or immediately after merge intent is clear). |
| Typo, comment, CI, dev-only dependency, or internal refactor with no observable behavior | Do not add an entry. |
| User asks for release notes, a version tag, or a full release write-up | Follow [Release cut](#release-cut) below; still load the prose skills. |

**Done** when you classified the change (entry needed or excluded) and acted accordingly.

## Entry rules (repository defaults)

1. **Newest first.** Work only under `## [Unreleased]` until a [release cut](#release-cut).
2. **Categories** use Keep a Changelog headings: `Added`, `Changed`, `Deprecated`, `Fixed`, `Removed`, `Security`. Omit empty categories.
3. **Audience.** Prefer user-visible outcome over implementation detail. Name product terms from `GLOSSARY.md` when it helps readers; do not paste requirement IDs (`FR-*`, `BR-*`) into bullets unless the user asks for traceability there.
4. **Entry shape.** Each bullet leads with **bold user impact**, then mechanism if needed. Present tense, active voice. See `writing-changelogs`.
5. **Breaking changes.** If a release breaks callers or habits, put those bullets first under the right category (or in a short lead paragraph above categories). State who is affected and what to do. Link a migration doc only when one exists.
6. **History is append-only.** Do not rewrite, reorder, or delete bullets under a shipped version heading. Fix mistakes with a new dated version section or a follow-up `Fixed` entry under `[Unreleased]`, per project owner direction.
7. **Honesty.** Do not claim deployed, verified, or measured outcomes unless you checked them. Split "implemented in repo" from "released to users" when the user cares.

## Release cut

Perform only when the user explicitly asks to cut a version (tag, publish, or "ship X.Y.Z"):

1. Confirm the version number and date with the user if either is unclear.
2. Rename `## [Unreleased]` to `## [X.Y.Z] - YYYY-MM-DD` (ISO date).
3. Open a fresh empty `## [Unreleased]` above that section.
4. Set `package.json` `version` to the same `X.Y.Z` when this repository uses that field for releases.
5. Do not create git tags, push, or open release PRs unless the user separately approves those Git actions.

**Done** when `CHANGELOG.md` and `package.json` versions match the requested release and `[Unreleased]` is ready for the next changes.

## Traceability (optional depth)

For large releases, the user may ask for a mapping from each bullet to commits or pull requests. That mapping belongs in the task output or review notes, not as a substitute for readable bullets in `CHANGELOG.md`.