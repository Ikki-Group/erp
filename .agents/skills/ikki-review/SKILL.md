---
name: ikki-review
description: "Use when asked to review a diff, branch, pull request or work in progress in the Ikki ERP repo. Reviews against this repo's own rules, not generic style."
---

# Ikki review

Review only. Do not edit code unless the owner asks. Report in Indonesian; quote code and rules in English.

## 1. Fix the range

Use the ref the owner gives. Otherwise review `origin/dev..HEAD` plus uncommitted and untracked files (`git diff HEAD`, `git ls-files --others --exclude-standard`). Stop and ask if the range is empty or the ref does not resolve.

## 2. Find the intent

In order: a path or issue the owner names; issue refs in commit messages (read the file under `.scratch/`, see `docs/agents/issue-tracker.md`); recent `WORKLOG.md` lines. If none exists, say "no spec found" and review standards and correctness only.

## 3. Load the rules for what changed

| Changed                       | Read                                                                          |
| ----------------------------- | ----------------------------------------------------------------------------- |
| `apps/server`                 | `docs/server/99-checklist.md`, plus the numbered doc for the area (`ikki-server` skill) |
| `apps/web`                    | `DESIGN.md`, `docs/web/10-checklist.md` (`ikki-web` skill)                    |
| `apps/e2e`                    | `docs/e2e/02-writing-tests.md`                                                |
| workflows, Dockerfile, fly.toml | `docs/release/01-pipeline.md`                                               |

## 4. Check, in this order

1. **Correctness.** Does the change do what the intent says? Edge cases: empty, zero, duplicate, concurrent, failed request, lost response.
2. **Authorization and data safety.** Location scope on records loaded by id, permission strings registered, secrets, destructive or non-re-runnable migrations, side effects inside transaction callbacks.
3. **Cross-stack.** Server contract changed: web DTOs and `config/endpoint.ts` updated, seeds and permissions updated.
4. **Standards.** Only rules the docs state and tools do not enforce. Do not report what oxlint, oxfmt, tsc or `bun run check:rules` already catches.
5. **Tests.** Changed behaviour has a test that would fail without the change. A test that recomputes the expected value with the code under test does not count.
6. **Housekeeping.** `WORKLOG.md` line, atomic commits, commit messages per `ikki-git`, no stray files.

## 5. Report

```
Verdict: <ok | changes needed>

Blocker  <file:line>  <what is wrong>  (rule: <doc>)  Fix: <one line>
Should   <file:line>  …
Nit      <file:line>  …

Not checked: <what you did not run or read, and why>
```

- Every finding names a file and line, and the rule or behaviour it breaks. No finding without evidence from the code.
- Blocker means wrong behaviour, a security or data risk, or a broken hard rule in `AGENTS.md`. Taste is a Nit.
- Say which gates you ran (`bun run verify`, `bun run test`, `bun run check`) and which you did not. Never claim a check you did not run.
