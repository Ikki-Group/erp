# Running E2E

## Run everything

```
bun run test:e2e                 # from the repo root
bun run test:e2e login           # extra args go to Playwright (file filter, --grep, --headed)
bun run test:e2e:headed          # same script, visible browser
bun run test:e2e:ui              # same script, Playwright UI mode
bun run test:e2e:debug           # same script, inspector
```

`scripts/test-e2e.sh` does it all. You do **not** start the dev servers yourself.

1. Resets and seeds the **test** database (`NODE_ENV=test`, `scripts/db-scripts-helper.ts all`). `DATABASE_URL` comes from the fnox `test` profile (`docs/secrets/`). The database name must contain `test`, or the guard silently skips the reset (`docs/server/06-database.md`).
2. Starts the server on **4101** and the web app on **4102**, isolated from dev (4001 and 4002).
3. Waits for `/health` and the web root, then runs Playwright with `BASE_URL=http://localhost:4102`.
4. Stops both processes on exit.

Locally the `test` profile points at a remote test database, and the run wipes it. In CI it is a Postgres 17 service container (`ci.yml`, job `e2e`, which runs after the server and web jobs).

## Use a local test database
Set `TEST_DATABASE_URL` and every `--profile test` command (`test:e2e`, server `test`, `test:db:reset`) uses it as `DATABASE_URL` instead of the fnox value. The name must contain `test`.
```
createdb -h localhost ikki_mywork_test
export TEST_DATABASE_URL=postgres://$USER@localhost:5432/ikki_mywork_test
bun run test:e2e
dropdb -h localhost ikki_mywork_test   # when done
```
CI is unchanged: its e2e job sets `DATABASE_URL` for a Postgres 17 service and runs without fnox.
Rate limiting is off in this setup (`AUTH_RATE_LIMIT_ENABLED=false`, and `NODE_ENV=test` disables it by default), so repeated logins do not get throttled.

## Run against the dev stack

`bun --filter e2e <script>` (for example `test`, `test:headed`, `test:trace`) calls Playwright directly. It skips the script, so it uses the config default `http://localhost:4002` and expects `bun run dev:server` and `bun run dev:web` to be running. That is your **dev database**: the tests create real rows there and assume the seed users exist. Use it only when you accept that. Prefer the root `test:e2e*` scripts.

## Config (`apps/e2e/playwright.config.ts`)

- `fullyParallel: true`, so tests run in parallel and share one database. Specs must not collide (`02-writing-tests.md`).
- CI: 1 worker, 2 retries, `forbidOnly`. Locally: default workers, no retries.
- `trace: 'on-first-retry'`, `screenshot: 'only-on-failure'`.
- Reports: `apps/e2e/playwright-report/html` (open with `bun run test:e2e:report`) and `report.json`. CI uploads the folder as an artifact on failure.

## Debugging a failure

1. Re-run just that spec with a visible browser: `bun run test:e2e inventory-receiving --headed`.
2. Open the HTML report, or a trace: `bun --filter e2e test:trace <trace.zip>`.
3. Check the failure against the app by hand with skill `ikki-browser` before changing the test. A test that fails because the UI really broke must not be "fixed" by loosening the assertion.
4. A failure that only happens in parallel usually means shared data (a fixed code, a global count, or a shared singleton like an active shift). See `02-writing-tests.md`.

## CI notes

- The `e2e` job sets `NODE_ENV` and `DATABASE_URL` in its job `env`, and `scripts/with-secrets.sh` runs without fnox there. If you add a required server env var, add it to that `env`.
- Install the browser once locally with `bunx playwright install chromium` (from `apps/e2e`).
