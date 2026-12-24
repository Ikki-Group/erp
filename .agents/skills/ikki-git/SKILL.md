---
name: ikki-git
description: "Use when writing a commit message, committing, creating or switching branches, or pushing in the Ikki ERP repo."
---
# Ikki git

## Commits

- One commit per completed unit of work. Keep it atomic: one logical change per commit.
- Stage only the files you changed. Never sweep in others' changes. Check `git status` first.
- Format: `<type>(<scope>): <summary>`, e.g. `feat(web): ...`, `fix: ...`, `refactor: ...`, `docs: ...`, `test(e2e): ...`, `style: ...`. No emoji.
- Summary is short, lowercase, imperative, English. No trailing period.
- Add the `WORKLOG.md` line in the same commit as the work it describes.

## Branches

- Work on `dev`, the active branch, unless the owner names another.
- Do not create, delete, rename, rebase, or reset branches unless the owner asks.
- Never force-push. Never push to or merge into `main` without an explicit request; `main` triggers deploys.

## Push and deploy

- Push only when the owner asks in this conversation.

## Done when

The work is committed as atomic commits with the worklog line included, `git status` shows a clean tree for your files, and nothing was pushed unless asked.
