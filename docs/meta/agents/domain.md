# Domain docs

How to load this repo’s domain vocabulary and decisions before exploring or changing code.

**This repo** is single-context: root `GLOSSARY.md`, product behavior in `docs/PRODUCT.md`, visuals in `docs/DESIGN_SYSTEM.md`, system ADRs under `docs/meta/adr/`. There is no root `GLOSSARY-MAP.md`.

## Before exploring

1. Read `GLOSSARY.md` for terms you will name in issues, commits, tests, or APIs.
2. Skim `docs/PRODUCT.md` for requirements that apply to your change; use `docs/DESIGN_SYSTEM.md` when UI is involved.
3. List `docs/meta/adr/` and read ADRs that touch the area you will change.

If `GLOSSARY.md`, `docs/meta/adr/`, or a listed ADR file is missing, continue without calling it out or proposing new meta files. `/domain-modeling` (via `/grill-with-docs` or `/improve-codebase-architecture`) may add glossary or ADRs after terms or decisions are actually settled.

**Done** when glossary terms for your task are loaded and relevant ADRs are read (or confirmed absent).

## Multi-context repos

If root `GLOSSARY-MAP.md` exists, treat the repo as multi-context:

- Follow `GLOSSARY-MAP.md` to the right per-context `GLOSSARY.md` files.
- System ADRs stay in `docs/meta/adr/`; context ADRs live in `src/<context>/docs/adr/`.

```
/
├── GLOSSARY-MAP.md
├── docs/meta/adr/
└── src/<context>/
    ├── GLOSSARY.md
    └── docs/adr/
```

## Vocabulary

Name domain concepts using terms from `GLOSSARY.md` — titles, hypotheses, refactors, test names included. Prefer glossary wording over synonyms the glossary marks _Avoid_.

A concept you need but cannot find in the glossary means either reuse an existing term or note a gap for `/domain-modeling` after the work clarifies the term.

## ADR conflicts

When your proposal conflicts with a read ADR, say so explicitly instead of overriding silently:

> _Contradicts ADR-0007 (…); worth reopening because …_

**Done** when any ADR tension is either aligned with the ADR or called out in output.