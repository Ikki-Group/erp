---
name: ikki-browser
description: "Use to test, QA or automate the Ikki ERP web app in a real browser, including the mandatory browser check before calling UI work done. Loads ego-browser for the tool itself."
---

# Ikki browser

First load skill `ego-browser` and run `ego-browser skill`. It explains how to drive the browser. This skill covers only what is specific to Ikki ERP: which stack to use, how to sign in, what to check, and how to report.

A check you will repeat belongs in an e2e spec (`ikki-e2e`), not in ad hoc clicking.

## 1. Pick the target

- Dev stack: `bun run dev:server` (API 4001) and `bun run dev:web` (web 4002). Open `http://localhost:4002`. Check `curl -s localhost:4001/health` first and reuse a running stack instead of starting a second one. Stop what you started.
- The dev stack uses your dev database. Data you create is real and stays. Prefix it `QA-<suffix>` and do not edit or delete seed rows.
- Never mutate a deployed environment. Reset or seed a database only when the owner asks, and verify the target first (`docs/server/06-database.md`).
- Component behaviour in isolation: `/design-system` (`docs/web/07-design-system.md`). A catalog page does not replace checking a real page.

## 2. Sign in

Seed users, all with password `password123`:

| User             | Access                                                        |
| ---------------- | ------------------------------------------------------------- |
| `owner`          | Global, every location                                        |
| `manager`        | Store only                                                    |
| `cashier`        | Store only                                                    |
| `warehouse`      | Warehouse only                                                |
| `multi-location` | Manager at the store, warehouse staff at the warehouse        |

Their cashier PINs are listed in `docs/server/06-database.md` (Seed users).

- `/login`: fields `username` and `password`, button "Sign in".
- After login the header shows "All locations" (consolidated view). Most pages need a concrete location, so open the header location switcher and pick "Kedai Kopi Nusantara" (store) or "Central Warehouse" (warehouse).
- Use a restricted user to check permission and location scoping: the UI should hide or disable the action, and the server answers 403.
- Use seed users only, never a real account. Never print the token (`localStorage` key `ikki-session-token`) or a password.

## 3. Viewports and themes

- Desktop 1474x986 and phone 390x844.
- Light and dark: header menu "Theme", or set `localStorage.theme` to `light` or `dark` and reload.
- Coarse pointer (44px targets): check only if the browser can emulate it. Otherwise report it as not checked.

## 4. What to check

- The changed interaction, end to end, on the real page: create, edit, submit, cancel, navigate away with unsaved edits.
- States: loading, empty, filtered-empty, error with retry. Check error and empty states only if you can force them; otherwise say so.
- Keyboard: Tab order, visible focus ring, Escape closes a dialog, Enter submits, focus returns to the trigger.
- Awkward data: long text, zero, missing values, decimals as exact strings.
- Copy is English and buttons name their verb.
- Browser console errors and failed network requests during the flow.
- A dialog form cannot be closed while it is submitting.

Rules for the screen itself are in `DESIGN.md` and `docs/web/10-checklist.md`.

## 5. Automate with the same conventions as e2e

- Find elements by role and accessible name, as in `docs/e2e/02-writing-tests.md`. No test ids.
- Wait for an element or a response, never a fixed sleep.
- Unique data per run. Do not depend on a previous run's rows.

## 6. Report

State: path or flow, user, location, viewport and theme, result, evidence (screenshot path), console or network errors, and **Not checked** (every item from section 4 you skipped, with the reason). Never claim a check you did not run.
