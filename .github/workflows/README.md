This folder contains GitHub Actions for CI and deploying the monorepo apps.

Workflows

- **`ci.yml`** — on pull requests and pushes to `dev`/`main`: installs with `bun install --frozen-lockfile`, runs root `bun run check` (lint, format, knip), then for `apps/server` runs the format check, `verify` (lint, typecheck, knip, circular deps), migrates + seeds a `postgres:17` service container (`test:db:reset`), runs the test suite and builds the binaries; for `apps/web` runs `verify` (lint, typecheck, vitest) and builds; and finally runs the Playwright suite against `postgres:17`.
- **`deploy-server.yml`** — deploys `apps/server` to Fly.io after `CI` succeeds for a push to `main` (or via manual dispatch), with `VITE_API_URL` taken from the repository variable of the same name (the build fails if unset). `fly.toml`'s `release_command` (`/app/migrate`) applies DB migrations before the new version starts.
- **`deploy-web.yml`** — builds `apps/web` and deploys it to Cloudflare Pages project `ikki-erp` after `CI` succeeds for a push to `main` (or via manual dispatch), with `VITE_API_URL` taken from the repository variable of the same name (the build fails if unset). Every successful `main` push redeploys the web app; `workflow_run` cannot filter by path. Pushes to other branches are skipped.

Required repository secrets

- **Cloudflare Pages:** `CLOUDFLARE_API_TOKEN` (Pages deployment rights) and `CLOUDFLARE_ACCOUNT_ID`. The project name is set in the workflow (`CLOUDFLARE_PROJECT_MAIN: ikki-erp`), not a secret.
- **Fly.io:** `FLY_API_TOKEN`.

See `docs/release/` for the full pipeline, release checklist and rollback.

Notes

- Adjust `directory` and `--config` paths in the workflows if your build output or Fly config live elsewhere.
