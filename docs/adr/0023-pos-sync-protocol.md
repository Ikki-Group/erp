# ADR-0023: POS Sync Protocol, Devices and Conflict Policy

**Status:** Accepted
**Date:** 2026-12-31
**Depends on:** ADR-0002 (UoW), ADR-0004 (RBAC), ADR-0005 (audit), ADR-0006 (permissive stock), ADR-0007 (auth), ADR-0013 (POS domain), ADR-0020 (derived notifications), ADR-0022 (offline provisional money). **Revises:** ADR-0006 §5 and ADR-0013 §5 (one open shift per cashier per Store per device, §8), ADR-0013 §7 for pushed orders (voucher over limit is accepted, §6).
**Scope:** the server's device, pull and push endpoints, the order and shift rules they replay, and the tablet's outbox.

## Context

The POS tablet (ADR-0021) sells offline and syncs later. The server must stay the authority for money, stock and access while accepting sales that already happened: an offline order may name an item that has since sold out, a voucher that has since run out, or a table someone else seated in the meantime. A tablet may push the same entry twice when a connection drops after the server committed. Cashiers unlock a shared tablet with a PIN, offline too.

## Decision

### 1. Device and pairing

- A **Device** belongs to one Store and has a short code unique in the deployment (single tenant, so "per company" = global), auto-assigned as the next free `T01`, `T02`, …. It has a revocable credential and last-seen / last-sync times.
- An owner creates a **Pairing code** on the web: 8 characters from an unambiguous alphabet, valid 15 minutes, single use, stored hashed. The tablet exchanges it on a public endpoint, rate-limited like login, for a credential: 32 random bytes (base64url), sent as `Authorization: Device <token>`, stored server-side only as its sha256.
- Re-pairing an existing device issues a new code for it, keeps its device code and revokes the old credential. A revoked device is rejected on every device call.
- Permissions: `device.read`, `device.pair`, `device.revoke` (owner), `device.kiosk` (owner, manager; turning kiosk mode on or off on the tablet), `order.review` (owner, manager).

### 2. Cashier PIN and unlock

- A PIN is exactly 6 digits, validated at the trust boundary, stored as bcrypt cost 10, never in logs, audit or responses. Setting or changing one's own PIN (`auth.pin.change`) requires the account password; an owner reset (`iam.update`) clears it and the user sets a new one.
- A user may unlock a device when active, assigned to the device's Store (or global / owner) and holding `order.create` there. The pull sends each eligible user's PIN hash, permission list at that Store and owner flag. The tablet verifies PINs locally in a background isolate; 5 wrong attempts lock entry for 30 s. Permission checks on the tablet (void, discount, kiosk) read the pulled list; a manager PIN can authorize a void for a cashier without `order.void` (§7).
- **Trade-off:** offline unlock means bcrypt hashes of 6-digit PINs live on the tablet, and a stolen tablet's hashes can be brute-forced offline. Accepted, with these limits: only that Store's eligible staff are on the tablet; a PIN is separate from the account password and gives no web login; removed access and revoked devices take effect at the next sync; a tablet that cannot sync blocks orders after the offline limit (§10, default 24 h). A lost tablet is handled by revoking the device and resetting that Store's PINs.

### 3. Pull: snapshot, then deltas on a transaction-id cursor

- `GET /pos/sync/pull?cursor=` (device auth) returns the device's Store data. No cursor returns a full snapshot.
- Delta tables (menu categories, items, modifier groups and options, item–modifier links, tables, vouchers, and any child table the payload needs) carry a `sync_xid xid8` set by a `BEFORE INSERT OR UPDATE` trigger to `pg_current_xact_id()`. An `AFTER DELETE` trigger writes a tombstone (entity, id, `sync_xid`). The triggers live in a custom migration, so every writer is covered.
- The pull runs in one `REPEATABLE READ READ ONLY` transaction. The next cursor is `pg_snapshot_xmin(pg_current_snapshot())`; rows and tombstones with `sync_xid >= cursor` are returned. Every transaction below xmin had finished when the snapshot was taken, so a write committing during a pull appears in the next one. Overlap is expected and safe: the tablet upserts.
- Small reference sets are sent whole on every pull and replace the local copies: eligible staff (§2), payment methods enabled at the Store, company tax rate, offline limits. The response also carries `serverTime`, the device's code and Store name/address, and the last receipt sequence stored for the device.
- The pull also sends the device's open shifts whole (`openShifts`: client id, cashier, opened-at, opening cash). A tablet that lost its data adopts its cashier's server-open shift under the same client id, marked synced, instead of opening a new one that the server would refuse (§8).
- Pulls are read-only apart from updating the device's last-seen / last-sync time, and safe to repeat. Store scoping is absolute: a device never receives another Store's rows.

### 4. Push: ordered, idempotent, stop on a real error

- `POST /pos/sync/push` (device auth) takes up to 50 **Outbox** entries `{ seq, kind, clientId, cashierId, revision, payload }`, `kind` one of `shift.open`, `shift.close`, `order.upsert`.
- Entries are applied in order, **each in its own unit of work**. Results are `applied` or `duplicate` with the server id (and flags for orders). A real error stops the batch and is returned as `stoppedAt { seq, code, message }`; earlier entries stay committed, later ones are not tried, so no entry ever skips an earlier one.
- Idempotency: every entity created on the tablet carries a client UUIDv7, stored in a unique column next to the integer id. An order push whose `revision` is not above the stored revision is a no-op returning `duplicate` with the same server id; a repeated shift open or close is likewise a duplicate. Effects (stock, voucher usage) run in the same unit of work that stores the revision, so a retry after a lost response never repeats them.
- The acting cashier is checked per entry at the device's Store, with the existing permissions: `shift.open`, `shift.close`, `order.create`, plus `payment.create` for payments, `order.void` for voids and `discount.apply` for discounts. The audit actor is the cashier (the authorizing manager for an override void).
- Real errors: unknown or revoked device (whole request 401/403), malformed payload, unknown cashier or one lacking the permission at the Store, unknown payment method (an existing one is accepted even when not assigned to the Store, §6), missing (deleted) menu item, shift close with orders not stored (§8).

### 5. Orders from the tablet

- An `order.upsert` carries the whole order snapshot (lines with price snapshots and modifiers, discounts, voucher code, payments, table, order type, status, receipt number, device timestamps). The server replays it through the existing order rules in one unit of work: completing runs the complete-order use-case (stock deduction and voucher increment inside the transaction, ADR-0013 §1); voids replay the void use-cases (§7).
- A device order's order number is its **Receipt number** `<deviceCode>-<seq>` with a 6-digit per-device sequence (`T01-000123`), the number the printed receipt shows; the existing unique order-number index rejects collisions. Web orders keep document numbers.
- The device's timestamps are the order's business timestamps; the server's own stamps stay for audit.

### 6. Conflict policy: accept and flag, never reject a sale that happened

| Clash at push time | Server behavior | Flag |
| --- | --- | --- |
| Item sold out or inactive | Accept | `item_unavailable` |
| Voucher over its limit, expired, inactive or below its minimum | Accept, apply, increment usage | `voucher_invalid` |
| Voucher code unknown | Accept, no discount, keep the code on the order | `voucher_invalid` |
| Tablet totals differ from the server's | Store the server's totals (ADR-0022 §3) | `totals_mismatch` |
| Payments short of the server's total | Accept | `payment_short` |
| Table holds another open order | Store without a table (§9) | `table_clash` |
| Payment method disabled at the Store, or not (no longer) assigned to it | Accept | none |
| Insufficient stock | Permissive, may go negative, never auto-locks (ADR-0006) | none |

- A **Flagged order** keeps its flags as stored facts with who reviewed them and when. The voucher usage-within-limit check constraint is dropped so an over-limit push can increment.
- A voucher's dates are judged at the tablet's order time, not the push time. Its limit is judged in the order's unit of work on the locked voucher row (usage already at the limit before this order counts), so concurrent pushes of one voucher count and flag in turn. The tablet's usage count is informational and never blocks a sale.
- Flags are a closed list (`OrderFlagEnum`) stored on the order (`orders.flags text[]`, `flags_reviewed_at`, `flags_reviewed_by`) in list order. `payment_short` applies to completed orders only. The push result carries `flags` for an applied order that has any.
- **Sale-time snapshot:** a later revision recomputes totals only from what the order was sold with, so editing the menu, a voucher or the tax rate after the sale changes nothing. Stored lines keep their price snapshot (only new lines of an open order are priced from the current menu). The voucher keeps the terms it was applied with (`orders.voucher_terms`: type, value, maximum, minimum, and whether it was inactive, expired or at its limit then), and its discount is recomputed from them on the revision's subtotal. The order keeps the company tax rate it was first stored at (`orders.tax_rate`). The tablet keeps the same snapshot on its local order.
- **Revisions:** each pushed revision recomputes the flags from the facts at its push and replaces the stored set. For a later revision of a stored order, `item_unavailable` is a fact of the sale and carries over (and is judged on lines an open order appends). `voucher_invalid` is judged for that revision's voucher: the voucher already applied from its kept terms (and its minimum against the new subtotal), without counting it again; a removed or replaced voucher gives its use back, and a new code is judged and counted as on a new order. Totals, payments and the table (`table_clash`, §9) are judged again. The review stands while the new set holds only flags the stored set already had; any flag the stored set did not have clears the review (the order counts again). Code: `deviceOrderFlags` and `reviewAfterRevision` in `pos/order/order.flags.ts`.

### 7. Voids

- A whole-order void replays the existing void use-case and also reverses voucher usage for a completed order, floored at 0.
- A partial line void follows ADR-0013 §4: the line leaves the totals and, if the order was completed, that line's stock is reversed.
- If the cashier lacks `order.void`, the tablet accepts a manager PIN and the entry names the authorizing user; the server checks that user's `order.void` at the Store.
- A void arrives as a later `order.upsert` revision: `status: 'voided'` with `void { voidedAt, reason, voidedBy }`, or a line carrying `void`. A later revision of a stored completed order must keep its lines in order (same item and quantity; `ORDER_REVISION_LINES_CHANGED`) and only adds voids (an open order may also append lines, §9); prices, the manual discount and payments stay as stored, the voucher follows §6, and a voided line is never restored. A voided order takes only a voided revision with the same voucher code (otherwise `ORDER_REVISION_REFUSED`): it may change the void reason (stored and audited) and reverses no stock or voucher use again. `voidedBy` is every void's authorizer and audit actor; an unknown or deactivated one stops the batch (`SYNC_VOIDER_UNKNOWN`), one without `order.void` at the Store too (`PERMISSION_DENIED`). A void revision that is pushed again is a duplicate and reverses nothing twice. An order first pushed already voided is stored, completed and voided in one unit of work.
- Discounts (`discount.apply`, checked for the cashier when the order is first stored): a manual order discount and line discounts `{ type: 'percent' | 'fixed', value }`, priced by the server's calculator (ADR-0022 §2).

### 8. One open shift per cashier per Store per device (revises ADR-0006 §5, ADR-0013 §5)

- Shifts gain a device reference (null for web shifts) and a client id. Each tablet has its own cash drawer, so its cash is reconciled on its own shift.
- The single open-shift partial unique index is replaced by two: `(user, location) WHERE open AND device IS NULL` and `(user, location, device) WHERE open AND device IS NOT NULL`. A cashier may hold one web shift and one shift per device at a Store at once; the web's active-shift lookup ignores device shifts.
- A shift close pushed from a tablet lists its orders' client ids; the server refuses it (`SHIFT_ORDERS_MISSING`, stops the batch) if any is not stored. Expected cash = opening cash + stored cash payments of that shift.
- A device shift closes on its tablet: the web close refuses it (`SHIFT_DEVICE_BOUND`) unless the device is revoked (a lost tablet), so expected cash never misses orders still on the tablet.

### 9. Tables and open orders

- Dine-in orders are pushed while still open (`status: 'open'`, no `completedAt`, no payments, no void); each change is a new revision, a move is a new table id. A later revision of an open order may append lines, void lines, change the voucher and the manual order discount (`discount.apply` when it changes or an appended line has a discount), move, complete (`completedAt` and the payments; the complete use-case deducts stock and counts the voucher once) or void (nothing to reverse). A completed or voided order never goes back to open (`ORDER_REVISION_REFUSED`) and keeps its stored table.
- **Line matching:** a revision's lines are matched to the stored lines by position. The first lines must be the stored ones in their order (same item and quantity; `ORDER_REVISION_LINES_CHANGED`); a stored line is never removed or edited, only voided (with its authorizer, §7). Lines after them are new: only an open order takes them, priced from the current menu with `item_unavailable` judged on them alone; stored lines keep their price snapshot (§6). The tablet keeps the same rule: a sent line is read-only, new lines are appended, and a change to a sent line is a void plus a new line. No per-line client id is needed: the server stores lines in payload order and reads them back in that order.
- The table must be one of the device's Store (`TABLE_WRONG_LOCATION` stops the batch). If the named table already holds another open order (`orders_table_open_uniq`), the order is stored without a table and flagged `table_clash`. A committed holder is found by a check before the write; one committing while the write waits on the index fails it inside a savepoint, so the unit of work goes on to the same result. A later revision naming the table again takes it once it is free, and the flag goes with that revision. A completed or voided order never clashes (the index covers open orders only).
- A device's open order is changed only by its tablet: every web change (lines, voucher, payment, complete, void) is refused with `ORDER_DEVICE_BOUND` unless the device is revoked, read with the device row locked for share as the shift close does (§8), so the tablet's next revision is never paid or deducted twice nor refused. A revoked (lost) tablet's open order is taken over on the web; completed or voided device orders keep their web void, and flag review stays allowed on any order.
- After the entry commits, each table the order left or took shows `occupied` while an open order sits at it and `available` otherwise, as the web's create, complete and void set it; table changes reach the other tablets on their next pull.

### 10. Offline limits

- Company settings `offline_warn_hours` (default 4) and `offline_block_hours` (default 24), integers 1..168, warn below block, edited on the web and sent in every pull.
- Company settings `offline_warn_hours` and `offline_block_hours` are columns of `company_settings` (`NOT NULL`, defaults 4 and 24, so an existing database gets the defaults; check constraint `company_settings_offline_hours_chk`), validated in the company settings update body too (whole numbers 1..168, block above warn: 422 `VALIDATION_ERROR` on `offlineBlockHours`).
- Offline age is now minus the last successful sync: one sync run whose push sent everything (no entry refused in it, none failed from before) and whose pull succeeded. A pull after a refused or failed push is not a success. Until the first successful sync of a pairing the age counts from the pairing time; a re-pair of the same device keeps its last success (its outbox continues), another device starts from its pairing. The tablet keeps both times in its database, so the age survives a restart; unknown (neither time) counts as blocked, and a clock set back before the last success counts as zero. Warn at age ≥ the warn limit, block at age ≥ the block limit.
- Blocked means: no new order (takeaway or dine-in), and on an open order no new lines, table move, voucher or discount change, and no saving it. Charging an open order as it stands and voids (order and line) stay allowed: they settle sales already made, and a shift with open orders cannot close. Syncing and viewing stay allowed, and a shift closes only after a successful sync (which lifts the block). The tablet enforces this in its order and shift domain (not only the buttons) and shows the reason.
- The server records the device's `last_sync_at` (shown on the web Devices list) after every pull and after a push whose every entry was applied or duplicate; a push that stopped at an entry does not count.

### 11. Flagged orders as notifications

- A new derived notification kind (ADR-0020, no table) counts unreviewed flagged orders per Store, gated by `order.review` and linking to the flagged filter of the orders list. A partial index supports the per-location count of unreviewed flagged orders.
- Marking an order reviewed (`order.review`, `POST /pos/orders/:id/review`) records the reviewer and time, writes an audit entry and drops it from the count; it is allowed once per review state (409 `ORDER_FLAGS_ALREADY_REVIEWED`; no flags: 400 `ORDER_NOT_FLAGGED`). The web shows the flags before confirming. The notification kind is `flagged_order`; the orders list filter is `flagged=true` (flagged and not reviewed).

### 12. The tablet's outbox

- Local writes go to the tablet's own database first, plus an append-only outbox: each order snapshot is one entry with an increasing revision. Entries are pushed in id order in batches of up to 50.
- Acknowledged → the entry is deleted and the local row marked synced. Rejected → the entry is marked failed and the queue stops, shown on the sync screen (manual resolution is out of scope). Transport errors, 401 and 403 keep every entry; transport errors retry with exponential backoff and jitter capped at 5 minutes. Sync runs on a timer and on "Sync now": 60 s after a success; after a failure the backoff delay, but never sooner than 30 s offline (no answer) or 60 s when the server answered with an error. There is no connectivity listener: this timer is what notices a connection coming back.
- Every sync pushes, then pulls. The pull runs after any push that got an answer (a stopped queue or a server error included), so revocations and web changes still arrive; only a push with no answer or a refused credential (401/403) skips it.
- A tablet does not pair as a different device while its outbox holds entries (pending or failed): the pairing exchange carries its previous device id and whether entries are waiting, and the server refuses a code for another device (409 `DEVICE_PAIRING_OTHER_DEVICE`) inside the exchange's transaction, without using the code or issuing a credential. The owner re-issues a code for the same device, which keeps its id (§1).
- Local orders are never deleted. The receipt sequence is persisted per device; after a re-pair it continues from the larger of the local sequence and the server's last stored one.

## Alternatives Considered

- **`updated_at` timestamps as the pull cursor.** Rejected: timestamps follow transaction start, not commit order, so a long transaction can commit an older timestamp after a pull and be skipped forever. A transaction-id snapshot cursor cannot skip.
- **Full snapshot on every pull.** Rejected: wasteful on store connections and low-end tablets; kept as the first pull and as the fallback.
- **Logical replication / CDC.** Rejected: heavy operational cost for one small server.
- **Reject pushed orders that break current rules.** Rejected: the sale already happened offline; rejecting it hides revenue and stock movement. Flags give review without losing the record.
- **Continue the batch past a failed entry.** Rejected: a later entry (a shift close, a new order revision) may depend on the failed one.
- **`NULLS NOT DISTINCT` on one `(user, location, device)` index.** Rejected: needs Postgres 15+ on every deployment; two partial indexes express the same rule on any version.
- **Online-only PIN check or the account password on the tablet.** Rejected: a PIN must unlock offline, and a password hash on the tablet would expose web login.

## Consequences

- **Easier:** retries are safe by construction; a write is never lost between pulls; every offline sale reaches the books with server-priced totals; clashes surface in the notifications popover.
- **Harder:** tombstones accumulate (pruning needs a rule that forces old cursors back to a full snapshot); every new synced table needs the trigger; flagged orders need human review; a stopped outbox needs a person until manual resolution is built.
- **Constraint:** the server never trusts tablet totals or prices; one unit of work per pushed entry; idempotency by client id and revision; one open shift per cashier per Store per device; offline PIN hashes are limited to the device's Store and refreshed at each sync.
