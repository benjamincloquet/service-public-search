# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

## Before exploring, read these

- **`SPEC.md`**: what we build and why.
- **`GLOSSARY.md`** at the repo root, if it exists.

If `GLOSSARY.md` doesn't exist, **proceed silently**. Don't flag its absence; the `/domain-modeling` skill creates it lazily when terms get resolved.

## Decisions

There is no `docs/adr/`. Decisions are logged in the issue that made them. If a decision changes the spec, `SPEC.md` is edited in the same commit. Don't create ADR files.

## Layout

Single-context repo: one `GLOSSARY.md` at the root.

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `GLOSSARY.md`. Don't drift to synonyms the glossary explicitly avoids.

## Flag decision conflicts

If your output contradicts a decision logged in an issue or in `SPEC.md`, surface it explicitly rather than silently overriding.
