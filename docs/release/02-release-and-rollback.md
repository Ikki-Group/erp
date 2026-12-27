# Release and rollback

Only when the owner asks for a release in this conversation. Do each step yourself only where it is local and read-only; ask before anything that pushes, merges, or touches Fly or Cloudflare.

## Before merging `dev` into `main`

1. Working tree clean; `git status` shows nothing unexpected.
2. CI is green on the latest `dev` commit (check the run, do not assume).
3. Server: `bun run verify` and `bun run test` passed locally or in CI. Web: `bun run verify`. Root: `bun run check`. E2E green in CI (151 tests).
4. Read the migrations in the range (`git diff --stat origin/main..dev -- apps/server/src/db/migrations`). For each: is it safe to apply while the old version still serves traffic? Does it drop or rewrite a column the old code reads? Migrations are forward-only; there is no down migration.
5. New required server env var? It must already exist on Fly (`01-pipeline.md`).
6. Web changes that call new endpoints: the server deploy and web deploy start together but finish at different times. Prefer a backward-compatible server first, or accept a short window.
7. Say what is in the release: `git log --oneline origin/main..dev`.

## Merge

Open a pull request `dev` to `main` and merge it once CI passes. Do not push directly to `main` and never force-push. The merge push triggers both deploys.

## Verify after deploy

- GitHub Actions: `Deploy server to Fly.io` and `Deploy web to Cloudflare Pages` succeeded for the merge commit.
- Server: `GET /health` returns `ok`, `GET /ready` returns `ready`. The Fly release shows the new version.
- Web: open the deployed app, log in, and load one list page. Confirm it calls the real API, not localhost (the URL comes from repository variable `VITE_API_URL`, see `01-pipeline.md`).
- Web headers: `curl -sI <web url>/` shows `Content-Security-Policy` with the API origin in `connect-src`, plus HSTS, `X-Frame-Options` and `X-Content-Type-Options`. In the app, the browser console shows no CSP violations (`01-pipeline.md`). Server: `curl -sI <api url>/health` shows the API security headers.
- Record the release in `WORKLOG.md` with the merge commit.

## If it goes wrong

Decide first what failed.

| Symptom                                           | Meaning and action                                                                                          |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Deploy fails at `release_command` (migration)     | The old version is still serving. Fix the migration on `dev`, merge again. Do not edit an applied migration. |
| Server deploys but `/ready` fails or errors spike | Roll back the server image (below). Check whether the new migration is compatible with the old code first.  |
| Web broken, server fine                           | Roll back the Pages deployment in the Cloudflare dashboard, or revert on `dev` and re-merge.                |
| Data wrong after a migration                      | Stop. Do not run more migrations or resets. Ask the owner; this needs a database restore decision.          |

**Server rollback.** List releases with `flyctl releases -a ikki-erp-dev --image`, then redeploy a previous image with `flyctl deploy -a ikki-erp-dev --image <image>`. Redeploying an old image runs `release_command` again with that image's migrations only; it does **not** undo migrations already applied. Roll forward with a fixing commit when the old code cannot run against the new schema.

**Revert instead of rollback.** To undo a merged change, revert the commit on `dev`, then merge through a new pull request. This is slower but keeps `main` auditable.

These commands were not run while writing this doc; verify the flags against `flyctl --help` before use.

## Never

- Push to `main`, merge, or deploy without the owner asking.
- Force-push, or run `flyctl` or `wrangler` against production on your own.
- Run reset or seed scripts against the deployed database. The destructive scripts are guarded for dev and test databases only (`docs/server/06-database.md`).
- Print or commit plaintext secrets.
