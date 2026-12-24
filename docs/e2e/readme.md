# E2E docs (`apps/e2e`)

Playwright tests that drive the real web app against a real server and database. Chromium only. 151 tests in `apps/e2e/tests/*.spec.ts`.

When code and a doc disagree, the code wins; fix the doc.

| File                 | Read it when you are …                                   |
| -------------------- | -------------------------------------------------------- |
| `01-running.md`      | running the suite, debugging a failure, or touching CI   |
| `02-writing-tests.md`| adding or changing a spec                                |

Use e2e for user journeys that cross the UI, API and DB (create, edit, wizard flows, auth guards, URL-driven list state). Logic that has no UI belongs in server integration tests (`docs/server/08-testing.md`) or web vitest tests.
