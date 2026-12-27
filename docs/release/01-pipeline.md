# Pipeline

Source of truth: `.github/workflows/ci.yml`, `deploy-server.yml`, `deploy-web.yml`, `apps/server/fly.toml`, `apps/server/Dockerfile`.

## Flow

```
feature work on dev ──push──▶ CI on dev (no deploy)
dev ──pull request──▶ main ──push──▶ CI ──success──▶ deploy-server + deploy-web
```

- Work happens on `dev`. `main` only moves through a merged pull request from `dev` (history shows "Merge pull request … from Ikki-Group/dev").
- CI (`ci.yml`) runs on every pull request and every push to `dev` or `main`. Jobs: root `check`, `server` (format, verify, migrate + seed on Postgres 17, tests with a Redis 7 service, build), `web` (verify, build), `e2e` (Playwright, after server and web).
- `deploy-server.yml` and `deploy-web.yml` start from `workflow_run` of CI, only for a **push to `main`** whose CI concluded `success`, or from a manual `workflow_dispatch`. They check out the exact commit CI validated (`head_sha`).
- Every successful push to `main` redeploys both apps. `workflow_run` cannot filter by path.

## Server (Fly.io)

- App `ikki-erp-dev` (note the name), region `sin`. Config `apps/server/fly.toml`, Dockerfile `apps/server/Dockerfile`, build context is the repo root.
- `flyctl deploy --remote-only --config apps/server/fly.toml --dockerfile apps/server/Dockerfile`, with secret `FLY_API_TOKEN`.
- The image is a compiled Bun binary on distroless: `/app/server`, `/app/migrate`, `/app/migrations`. Port 4001.
- **`release_command = '/app/migrate'`** applies Drizzle migrations before new machines start. If it fails, the deploy fails and the old version keeps serving.
- Health: `/health` is liveness only (Fly check, every 15s). `/ready` pings the database and, when `REDIS_URL` is set, Redis (`app.ts`); either failing returns 503.
- Machines auto-stop and auto-start (`min_machines_running = 0`), so the first request after idle is slow. Concurrency limit 25 connections.

## Web (Cloudflare Pages)

- Project `ikki-erp`, deployed only when the branch is `main`. Build is `bunx --bun vite build` in `apps/web`, output `dist`, deployed with `wrangler pages deploy`. Secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
- The build reads repository variable `VITE_API_URL` (Settings, Secrets and variables, Actions, Variables). It is public config, not a secret, and must be the server's public https URL. The build step fails when it is empty; without it the bundle would default to `http://localhost:4001` (`src/config/constant.ts`).

## Environment and secrets

- Server env is validated in `apps/server/src/shared/config/env.ts`. In production `DATABASE_URL`, `REDIS_URL` and `CORS_ORIGINS` are required (`CORS_ORIGINS` must name the web origin; `*` only if set explicitly). `REDIS_URL` is required because the auth rate limiter and the L2 cache would otherwise diverge across Fly machines; outside production it is optional and the cache is L1 memory only. Full list: `apps/server/.env.example`.
- Rate-limit client IP: `Fly-Client-IP` always wins (Fly's proxy overwrites any client value). `RATE_LIMIT_TRUST_FORWARDED_FOR` (default `true` outside production, `false` in production) controls whether the first `X-Forwarded-For` hop is used next; without a trusted proxy that header is client-controlled. Leave it unset on Fly.
- Security headers, API: `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `X-Frame-Options: DENY` and a locked-down CSP on every response, errors included, plus HSTS in production (`server/plugins/security-headers.plugin.ts`; `/openapi` skips CSP and frame options).
- Security headers, web: Cloudflare Pages serves `dist/_headers`. The template is `apps/web/public/_headers` (HSTS, `nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy`, CSP). `_headers` is static, so the build renders it: the `ikki-security-headers` plugin in `apps/web/vite.config.ts` puts the origin of `VITE_API_URL` into `connect-src` and the sha256 of each inline `<script>` in `index.html` (the theme script) into `script-src` (`src/lib/security-headers.ts`), and fails the build if a placeholder is left. Editing the inline script changes its hash on the next build by itself. `style-src` allows `'unsafe-inline'` for React `style` attributes; `connect-src` also allows `https://cdn.jsdelivr.net` (emoji picker data). A new third-party origin (script, font, image, API) needs a CSP change in the template.
- Check web headers locally: `VITE_API_URL=http://localhost:4101 bun run build && bun run preview -- --port 4103` in `apps/web` (`vite preview` serves the rendered `/*` block), `curl -sI localhost:4103/`, then use the app with the browser console open: any CSP violation is logged there. The API must allow that origin (`CORS_ORIGINS`).
- The web build ships no source maps and strips the TanStack devtools (`removeDevtoolsOnBuild`).
- Runtime env on Fly is set on the Fly app (`flyctl secrets`), not from the repo. Changing it restarts machines.
- Local and test secrets are encrypted in `fnox.toml` (profiles `dev`, `test`, `production`; see `docs/secrets/`). Never print or commit plaintext.
- GitHub repository secrets in use: `FLY_API_TOKEN`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
- A new required server env var must be added in these places: Fly secrets, `fnox.toml` (`fnox set --profile dev|test NAME`), the job `env` of the CI `server` and `e2e` jobs if tests need it, and `apps/server/.env.example`.

## Changing the pipeline

- Keep deploy gated on CI success for `main`. Do not add a deploy path from `dev`.
- Keep `concurrency` groups on the deploy jobs so two deploys never overlap.
- Pin tool versions (Bun 1.4.2 appears in CI, deploy-web and the Dockerfile; change them together).
- `.github/workflows/README.md` is a summary; update it with any workflow change.
