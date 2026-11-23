# service-public-search

Read `SPEC.md` first: it holds what we build and why. Keep it to one page.

## Layout
One repo, one folder per part (e.g. `app/` TypeScript, `ingest/` Python, `db/migrations/` plain SQL, `fixtures/`, `eval/`), with a single `compose.yaml` at the root.
- The Postgres schema lives only in `db/migrations/*.sql`. Neither language owns it; the fixture tests load the same files.
- Fixture and eval questions are committed. A re-runnable script builds the fixture.

## Commands
A root `Makefile` is the one place for commands (`make ingest-sample`, `make eval`, `make test`, ...). Add a target whenever a new way of running things appears. Python uses `uv`.

## Tasks
- Tasks are GitHub Issues (repo `benjamincloquet/service-public-search`, private), managed with `gh`.
- One parent issue per milestone; tasks are child issues of about 1-3 hours, each with a clear "done when".
- Decisions are logged in the issue that made them. If a decision changes the spec, edit `SPEC.md` in the same commit. No ADR folder.
- Milestone 0 is a TEI smoke test with a recorded go/no-go. Do it before anything else.

## Comments
Keep them concise, no slop.
- Add a comment only for context the code does not already give (a non-obvious why).
- Never mention issues, past changes or future plans. Only the current state of the code matters; history belongs in git and the issue.

## Workflow
- Commit straight to `main`. End the commit message with `Closes #n` when it finishes an issue.
- Work one task at a time and stop for review after each. Do not run ahead to the next task.
- Run the relevant tests before closing an issue.
- The user is learning retrieval, filtering and evaluation: explain choices, don't just implement.

## Agent skills

### Issue tracker

GitHub Issues on `benjamincloquet/service-public-search`, via `gh`. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` at the root; no ADR folder. See `docs/agents/domain.md`.
