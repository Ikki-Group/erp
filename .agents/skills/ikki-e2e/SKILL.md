---
name: ikki-e2e
description: "Use for any change in apps/e2e: running the Playwright suite, adding or fixing a spec, or debugging an e2e failure or CI e2e job."
---

# Ikki e2e

Rules live in `docs/e2e/`. Read only what your task needs, then work. Code wins over docs; fix a doc that is wrong.

| Task                                                              | Read                              |
| ----------------------------------------------------------------- | --------------------------------- |
| Run the suite, ports, test DB, dev-stack runs, debugging, CI job  | `docs/e2e/01-running.md`          |
| Add or change a spec: login, selectors, waits, parallel-safe data | `docs/e2e/02-writing-tests.md`    |

Run with `bun run test:e2e` from the repo root. It resets the test database and starts its own server and web app; do not start the dev servers for it. For a UI check that is not a test, use skill `ikki-browser`.

Do not claim a suite run you did not do. The run resets the test database, so say when it was not run.
