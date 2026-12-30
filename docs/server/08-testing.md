# Testing

Runner: `bun test`. Files live in `src/tests/`: `integration/` (HTTP through `app.handle()`, real DB) and `unit/` (pure logic: value objects, calculators, module composition).

## Run

```
bun run test:db:reset          # reset + migrate + seed the test DB (NODE_ENV=test, db name contains "test")
bun run test                   # NODE_ENV=test bun test --bail --timeout 30000
bun test src/tests/integration/location.test.ts   # one file
```

`cache-redis.test.ts` (L2, the bus between two cache instances, the Redis session store) skips without `REDIS_URL`. CI's server job runs a `redis:7` service and sets `REDIS_URL`, so the whole suite runs with Redis there. Locally, use a throwaway container: `docker run -d --rm --name ikki-test-redis -p 56379:6379 redis:7`, run `REDIS_URL=redis://localhost:56379 bun run test`, then `docker stop ikki-test-redis`.

The preload (`src/tests/setup.ts`) refuses to run unless `NODE_ENV=test` and `DATABASE_URL` contains `test`. Integration tests need a migrated and seeded DB; run `test:db:reset` after any schema or seed change.

## Integration tests run concurrently

`bunfig.toml` sets `concurrentTestGlob = "**/integration/*.test.ts"`, so integration files run in parallel against one shared database. Therefore:

- Build fixtures with unique codes: `uniqueSuffix()` from `helpers/fixtures.ts`.
- Assert only on rows the test created. Never assert global counts, list lengths over the whole table, or "the only row".
- Use a search filter (`q: suffix`) to find your own rows in lists.
- Do not mutate seed rows other tests depend on (seed users, seed location, seed material).
- Tests must not depend on execution order across files.

## Helpers (`src/tests/helpers/`)

| Helper         | Use                                                                                          |
| -------------- | -------------------------------------------------------------------------------------------- |
| `request.ts`   | `GET`, `POST`, `PUT`, `DELETE`, `json`. Options: `token`, `locationId` (sets `x-location-id`), `query`, `body`. |
| `auth.ts`      | `loginAs(username)` returns a bearer token                                                   |
| `seed.ts`      | `SEED_USERS` (owner, cashier, warehouse, multiLocation), `SEED_LOCATION_ID`, `SEED_WAREHOUSE_ID`, seed ids |
| `fixtures.ts`  | Builders over the public HTTP API (`createLocation`, `createAssignedMaterial`, `createStoreFixture`, `uomIds`), `expectError(res, status, code)`, `uniqueSuffix()` |

Fixture builders go through the HTTP API and throw on unexpected statuses, so setup failures read as setup failures. Add a new builder to `fixtures.ts` when two test files need the same setup.

## What to test

- Every endpoint: the happy path, plus the main failure (409 conflict code, 404, 422 rule violation).
- Use `expectError(res, status, 'ERROR_CODE')` to assert on the stable code, not the message.
- Authorization: for a location-scoped feature add a case to `location-access.test.ts` (permitted at A, 403 `PERMISSION_DENIED` at B). See `05-authz-rbac.md`.
- Concurrency-sensitive writes (stock, order create): follow `stock-concurrency.test.ts`; run the competing calls with `Promise.all`.
- Idempotency (`externalRef`): call twice, assert one record.
- Money and quantity: assert exact decimal strings, not floats.
- Pure logic (calculators, value objects, composition) goes in `unit/`, with no DB.
- Order calculator cases live in `modules/pos/order/calculator.fixture.json`, not in the test file: the POS tablet's Dart port runs the same file (ADR-0022 §4). Add or change a case there, then copy the file to `mobile/test/fixtures/` and run `mobile/tool/check_fixture.sh`.

## Style

- Test through the public HTTP interface, not repo or service internals. A test that breaks on a refactor without a behaviour change is a bad test.
- One behaviour per test, named for the behaviour.
- Do not mock the database or `uow`. Mock only true external boundaries, from a real recorded shape.
- Expected values come from the spec or a worked example, never recomputed with the code under test.

## Before finishing

`bun run verify` and `bun run test` must both pass in `apps/server`. Then call the changed endpoint once for real (Scalar at `/openapi`, or `curl` with a seed user's token) to confirm the path outside the test harness.
