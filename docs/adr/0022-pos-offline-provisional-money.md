# ADR-0022: Offline Provisional Money in the POS App

**Status:** Accepted
**Date:** 2026-12-31
**Depends on:** ADR-0003 (money precision), ADR-0013 (POS totals calculator), ADR-0021 (Flutter POS app). **Revises:** ADR-0017 for the POS app only (see §1).
**Scope:** the POS tablet app (`mobile/`), the server order calculator and the server's handling of pushed orders.

## Context

ADR-0017 bans money arithmetic on the client: the web shows only totals the server produced and shows a pending state before the first sync. A tablet that sells offline cannot wait for the server: the cashier must tell the customer the total, take payment and print a receipt with no connection. The drift ADR-0017 guards against (tax rate, rounding or discount order differing between two computations) is still real, so the exception needs its own controls.

## Decision

### 1. The tablet computes provisional totals; ADR-0017 still applies to `apps/web`

- The POS app computes order totals locally (line totals, discounts, voucher discount, tax, total) and shows, charges and prints them. These are **provisional**: the server's numbers are the recorded ones (§3).
- This exception covers the POS app only. `apps/web` keeps ADR-0017 unchanged: no client money arithmetic, no estimated totals.

### 2. A Dart port of `Money`/`Qty` and the calculator

- The app ports `Money`, `Qty` and the order calculator to Dart over the `decimal` package, with the ADR-0003 precision table: amounts 0 dp, unit cost 4 dp, quantity 6 dp, HALF_UP (half away from zero), rounded once at the boundary.
- Amounts never pass through `double`. SQLite stores them as numeric strings, never as doubles or integer minor units (ADR-0003 rejected minor units).
- The server calculator gains what the tablet needs: an optional line discount and a manual order discount (`{ type: 'percent' | 'fixed', value }`, clamped to `[0, base]`, rounded at the boundary) and a pure `voucherDiscount(voucher, subtotal)`. Existing call sites keep working; the web sends no manual discount.

### 3. The server re-prices every pushed order and records both numbers

- On push the server prices each line from **current** menu data (base price + modifier option prices) through the same calculator and stores its own totals as the order's totals. Reports read only these.
- The tablet's totals are stored next to them, unchanged, for audit. Any difference flags the order `totals_mismatch` (ADR-0023 §6); the sale is never rejected for it.

### 4. One shared fixture keeps the two calculators in parity

- `apps/server/src/modules/pos/order/calculator.fixture.json` holds calculator inputs and expected outputs. The ERP owns it; the server calculator tests read it.
- The app keeps a byte-identical copy at `mobile/test/fixtures/calculator.fixture.json`, read by the Dart calculator tests. `mobile/tool/check_fixture.sh` diffs the two when the ERP checkout is present.
- A rounding or calculator change lands in the ERP fixture first, then in the Dart port, in the same change set across both repos. The fixture includes half-way and percent-discount cases.

## Alternatives Considered

- **No local totals; block selling offline.** Rejected: the reason the app exists is selling through an outage.
- **Totals in `double` or integer minor units on the tablet.** Rejected: ADR-0003 (binary float rounding; minor units rejected for 4 dp cost and 6 dp quantity).
- **Trust the tablet's totals as recorded.** Rejected: two sources of financial truth, and a tablet with stale prices or a wrong tax rate would write its numbers into reports.
- **Separate fixtures per repo.** Rejected: parity would rest on two people keeping two test lists in step; one file is checkable by diff.

## Consequences

- **Easier:** the cashier sees a total instantly, online or offline; reports keep one source of money.
- **Harder:** two implementations of the calculator must stay identical; the fixture and its diff script are the only guard. A difference between what the customer paid and what the server recorded becomes a flagged order for review, not a prevented error.
- **Constraint:** any change to rounding, discount order or tax handling updates the ERP fixture, the server calculator and the Dart port together. The web stays under ADR-0017.
