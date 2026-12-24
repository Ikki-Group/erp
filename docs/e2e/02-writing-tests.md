# Writing E2E tests

Files: `apps/e2e/tests/<area>.spec.ts`, one per page or flow (`locations`, `inventory-receiving`, `pos-shifts`). Shared pieces: `tests/fixtures/auth.fixture.ts` and `tests/helpers/test-data.ts`.

## Boilerplate

```ts
import { test, expect } from './fixtures/auth.fixture'
import { uniqueSuffix } from './helpers/test-data'

test.describe('Locations - CRUD', () => {
	test('can create a new location', async ({ page, login }) => {
		await login()
		const suffix = uniqueSuffix()
		await page.goto('/settings/locations/new')
		await page.getByLabel('Name').fill(`E2E Warehouse ${suffix}`)
		await page.getByLabel('Code').fill(`LOC-${suffix}`)
		await page.getByRole('button', { name: 'Create location' }).click()
		await expect(page.getByText('Location created.')).toBeVisible()
	})
})
```

- Import `test` and `expect` from `./fixtures/auth.fixture`, never from `@playwright/test`, in any spec that logs in. Unauthenticated specs (`auth-guards`) use the same import.
- Type-only imports use `import type` (`verbatimModuleSyntax`).
- Put a one-line `/** … */` above each `test` saying what it proves.

## Login and location

`login(username?, password?)` signs in through the real login form (owner by default), waits for the redirect, then switches the header to the seed store. The default view, "All locations", renders empty states, so most pages need a concrete location. `selectLocation(name)` switches again, for example to the warehouse for transfers.

Seed users and locations are in `helpers/test-data.ts` and mirror `apps/server/scripts/seed.ts`:

| Constant                    | Value                                                       |
| --------------------------- | ----------------------------------------------------------- |
| `TEST_CREDENTIALS.owner`    | `owner` / `password123` (global access)                     |
| `TEST_CREDENTIALS.cashier`  | `cashier` / `password123` (store only, for non-owner paths) |
| `SEED.storeName`            | `Kedai Kopi Nusantara`                                      |
| `SEED.warehouseName`        | `Central Warehouse`                                         |

If a seed value changes, update `test-data.ts` in the same change.

## Parallel-safe data

Tests run in parallel against one database. Therefore:

- Create what you assert on, with a unique code: `uniqueSuffix()` in names and codes (`LOC-${suffix}`). Find your row with a search (`?q=${code}`) or `getByRole('row').filter({ hasText: code })`.
- Never assert global counts, "the only row", or first-row content of an unfiltered list.
- Do not edit or delete seed rows other specs use (seed users, seed location, seed supplier).
- No cleanup is required: the database is reset on the next run. Do not add `afterEach` deletes.
- State that is **one per location** (an active shift) cannot be unique. `pos-shifts.spec.ts` uses `test.describe.configure({ mode: 'serial' })` and a helper that closes any active shift first. Copy that pattern; do not run such specs in parallel.

## Selectors

The suite uses no `data-testid` and no fixed sleeps. Keep it that way.

- Prefer roles and accessible names: `getByRole('button', { name: 'Create location' })`, `getByLabel('Name', { exact: true })`, `getByRole('heading', { name })`, `getByPlaceholder('Search locations...')`.
- Match the English UI copy exactly, as the app renders it. If a label changes, the test changes with it.
- Use `{ exact: true }` on short labels. Label matching is substring by default, and the dev-only TanStack router devtools rows carry route paths in their aria-labels (for example `.../opname`), so `getByLabel('Name')` matches them too.
- For a dialog, scope with `page.locator('[data-slot="dialog-content"]')`. For a list row, use `getByRole('row').filter({ hasText })`.
- If no accessible name exists, fix the component (add a label) rather than adding a test id.

## Waiting

- Use web-first assertions that retry: `await expect(locator).toBeVisible()`, `toHaveURL`, `toHaveValue`.
- To wait for data, wait for the response (`page.waitForResponse`) or for the element that proves it loaded (as `gotoShifts` does for `/pos/shift/active`). Never `waitForTimeout`.
- After closing a dialog, assert it is hidden before the next click, so the overlay cannot swallow it.
- Success feedback is a toast: assert its text (`'Location created.'`).
- To branch on "table or empty state", assert the union: `await expect(table.or(emptyState)).toBeVisible()`.

## What to cover per page

- The page loads: heading and description visible.
- The primary action is visible for an authorized user and navigates to the right route.
- Create, edit, and delete (or deactivate) through the real UI, with a unique record.
- URL-driven list state: search writes `?q=`, a reload restores it, and a pasted filtered URL reproduces the view.
- Auth: a protected route redirects to `/login` when signed out (`auth-guards.spec.ts`).
- Wizards (receiving, transfers): each step gate, then a full happy path.

Money and quantity assertions use the exact rendered text. For server-computed totals, assert what the server returned, not a number computed in the test.

## Before you finish

1. Run the new spec alone with `bun run test:e2e <name>`, then the whole suite once.
2. Run it twice in a row. A spec that passes only on a fresh database is not parallel-safe.
3. `bun --filter e2e typecheck`.
4. Say if the suite was not run, and why.
