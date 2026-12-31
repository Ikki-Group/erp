# Database

Drizzle ORM over `pg` (node-postgres pool, `DB_POOL_MAX`). On Neon, use the pooled (`-pooler`) endpoint. All commands run from `apps/server`.

## Pre-release policy

The app has no production data. Write the migration for the new schema, and if existing data conflicts or migration history diverges, **reset the database** instead of writing a data-preserving migration. Breaking schema changes are fine.

## Schema conventions

Schema lives in `src/db/schema/<domain>.ts` (`core`, `iam`, `material`, `inventory`, `pos`, …) and is re-exported from `schema/index.ts`. Shared columns are in `schema/_helpers.ts`.

- Primary key: `...pk` (`integer`, `generatedByDefaultAsIdentity()`). Use `...bigPk` only for append-only, high-volume tables that nothing references by FK (`stock_movements`, `audit_logs`). Do not use `serial`.
- Audit columns: `...auditBasicColumns` (`created_at`, `updated_at`, `created_by`, `updated_by`; timestamps with timezone, default now).
- Soft delete: `...softDeleteColumns` (`is_active`). `createCrudRepo({ softDelete: true })` flips it.
- Money and quantity are `numeric` with fixed scale: Amount `numeric(18,0)`, Unit cost `numeric(18,4)`, Quantity `numeric(18,6)`. Never `real`, `double`, or `integer` for money. See `CONTEXT.md` and ADR-0003.
- Names: `snake_case` columns, plural table names.
- Enforce invariants in the database: unique indexes, partial unique indexes for "one active X" rules (ADR-0006), CHECK constraints (violations map to 409/422 centrally). Index every foreign key you filter or join on, and keyset-pagination sort columns.
- Do not add indexes that only duplicate a left prefix of another index.

## Change workflow

1. Edit the schema file.
2. `bun run db:generate --name <descriptive_snake_case>` creates `src/db/migrations/00NN_<name>.sql` and updates `meta/`.
3. **Read the generated SQL** before applying. Hand-fix what Drizzle gets wrong (e.g. `serial` to identity needs a manual `DROP DEFAULT` and `DROP SEQUENCE` before `ADD GENERATED`; a boolean type change drops the default and may not restore it).
4. `bun run db:migrate` against the dev DB.
5. Update seeds in `scripts/seeds/` if columns or required rows changed (seed order and truncation live in `scripts/seed.ts`).
6. Update the test DB: `bun run test:db:reset`, then `bun run test`.
7. Update DTOs, repo mapper (`toDto`), contract, and any web DTO that mirrors the change.

Never edit an applied migration. Add a new one. Never edit `src/db/migrations/meta/*` by hand.

## Baseline

On 2026-12-31 the 30-file history was squashed (no production data) into `0000_baseline.sql` (generated from the schema) and `0001_sync_triggers.sql` (custom: the `sync_xid` columns, their indexes and the sync triggers). A database migrated with the old chain cannot take the baseline: reset it (`db:reset`, then seed), or, only if its schema already equals the baseline, replace its `drizzle.__drizzle_migrations` rows with the two new entries (hash = sha256 of each file, `created_at` = the journal's `when`).

## Data migrations
When deployed rows must change (e.g. a new permission for existing system roles), `bunx --bun drizzle-kit generate --custom --name <name>` creates an empty migration plus its `meta/` entries; write the SQL in it. Make it idempotent (guard with `NOT (... ? ...)`, `WHERE NOT EXISTS`), mirror the change in `scripts/seeds/`, and test it by running its SQL twice. None exist since the baseline; the grants the old ones made are in the seed roles. A permission grant reaches signed-in users only after the auth access cache expires (`AUTH_CACHE_TTL_SECONDS`, 60 s).

## Pull change tracking (POS sync)

Orders pushed by a tablet (ADR-0023 §5) carry `client_id` (unique), `device_id`, `client_revision` (a push at or below it is a duplicate) and `device_totals` (the tablet's totals and line prices, audit only); `order_no` is the tablet's receipt number and `ordered_at` / `completed_at` and the payments' `created_at` are the tablet's times. The pull's `lastReceiptSeq` reads the device's own orders by `device_id`.

The tablet pull (ADR-0023 §3, `modules/pos/sync/`) reads deltas from `menu_categories`, `menu_items`, `modifier_groups`, `modifier_options`, `menu_item_modifiers`, `tables` and `vouchers`. Custom migration `0001_sync_triggers.sql` gives each a `sync_xid xid8` column (not in the Drizzle schema, so ordinary selects never return it) set by the `sync_touch` BEFORE INSERT OR UPDATE trigger, and an `sync_tombstone` AFTER DELETE trigger that writes `sync_tombstones` (entity = table name, `location_id` null = company-wide). A child deleted by its parent's cascade writes no tombstone (its Store can no longer be found); the parent's tombstone covers it and the tablet deletes the children with it. An update that moves a row to another Store writes a tombstone for the old Store.

- A new table the tablet needs gets the same column and both triggers in a new custom migration, and its rows and tombstone mapping in `sync.repo.ts`.
- `TRUNCATE` fires no row triggers: the seed truncates `sync_tombstones` with the rest. A reset also drops every device (cascade from `locations`), so tablets re-pair, and a tablet's first pull after pairing is always a full snapshot.

## Production migrations

Run by the compiled `scripts/migrate.ts` (`/app/migrate`) as the Fly `release_command`, before new machines start. A migration must therefore be safe to run while the old version still serves traffic. Production is deployed or touched only when the owner asks in the current conversation.

## Reset and seed

| Command                                  | Effect                                              |
| ---------------------------------------- | --------------------------------------------------- |
| `bun run db:reset`                       | drop schema, recreate, run migrations               |
| `bun run db:seed`                        | truncate and insert seed data                       |
| `bun run test:db:reset`                  | reset + seed with `NODE_ENV=test`                   |
| `NODE_ENV=development DATABASE_URL=… bun run scripts/db-scripts-helper.ts all` | reset + seed a dev DB |

**Guard** (`scripts/db-scripts-helper.ts`): the scripts run only when `NODE_ENV=development` and the URL contains `dev-user`, or `NODE_ENV=test` and the database name contains `test`. Otherwise they print a skip message and exit 0, so a wrong env var makes the reset silently do nothing. Check the target (`echo $DATABASE_URL`, `NODE_ENV`) before and after.

The test preload (`src/tests/setup.ts`) also refuses to run unless `NODE_ENV=test` and `DATABASE_URL` contains `test`.

### Seed users

`scripts/seeds/iam.ts`. Every seed user has the password `password123` and a distinct cashier PIN (ADR-0023 §2) for trying the POS tablet locally:

| User             | Access                                                 | PIN      | Can unlock a Store tablet |
| ---------------- | ------------------------------------------------------ | -------- | ------------------------- |
| `owner`          | Owner, global                                          | `100001` | yes                       |
| `manager`        | Manager at the store                                   | `200002` | yes                       |
| `cashier`        | Cashier at the store                                   | `300003` | yes                       |
| `warehouse`      | Warehouse staff at the warehouse                       | `400004` | no: no `order.create` at the store |
| `multi-location` | Manager at the store, warehouse staff at the warehouse | `500005` | yes                       |

The store also gets a menu (categories, items, modifier groups and options), tables A1–A4, payment methods Cash, QRIS and Debit Card, and company-wide vouchers `HEMAT10` (10 %, max Rp20.000, min Rp50.000), `POTONG5K` (Rp5.000 off, min Rp25.000, limit 100) and `LAMA20` (expired, for the `voucher_invalid` flag). No tablet is paired: pair one from the store's Devices section.

## Never

- Run reset, seed, or migrations against production or any shared remote DB without the owner asking in the current conversation.
- Print or commit plaintext secrets. Secrets are encrypted in `fnox.toml` (`docs/secrets/`); the DB scripts get `DATABASE_URL` through `scripts/with-secrets.sh`.
- Use raw string-built SQL.
