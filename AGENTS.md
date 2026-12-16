# Panduan

Panduan untuk Agents AI dalam repository Todo App

## Product specs

- Behavior and data model: `docs/PRODUCT.md`
- Visual design and components: `docs/DESIGN_SYSTEM.md`
- Repo-specific terms: `GLOSSARY.md`

## Agent skills

### Issue tracker

Issues and specs are tracked as local markdown files under `.scratch/<feature>/`. See `docs/meta/agents/issue-tracker.md`.

### Triage labels

Triage roles use `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, and `wontfix`. See `docs/meta/agents/triage-labels.md`.

### Domain docs

This is a single-context repository with a root `GLOSSARY.md` and `docs/meta/adr/`. See `docs/meta/agents/domain.md`.

### Changelog

Shipped, user-visible changes are recorded in root `CHANGELOG.md`. Before adding or editing entries, read `docs/meta/agents/changelog.md` and load the `technical-writing` and `writing-changelogs` skills.
