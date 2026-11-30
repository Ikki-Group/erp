---
name: ikki-db-change
description: Use for any Drizzle schema change, migration, seed or database reset in apps/server.
---
# Ikki DB change
Pre-release: no backward compatibility. Reset instead of writing data-preserving migrations.
## Steps
1. Edit the schema under `apps/server/src/db`. Money/quantity columns follow `CONTEXT.md` (Amount 0 dp, Unit cost 4 dp, Quantity 6 dp).
2. From `apps/server`: `bun run db:generate --name <descriptive_name>`. Read the generated SQL before applying.
3. `bun run db:migrate`. If migration history diverges: `NODE_ENV=development DATABASE_URL=... bun run scripts/db-scripts-helper.ts all` (drop + migrate + seed).
4. Update seeds in `scripts/seeds/` if columns or required rows changed.
5. Test DB: `bun run test:db:reset`, then `bun run test`.
## Guards
- Reset/seed only run for `NODE_ENV=test` + a database name containing `test`, or `development` + `dev-user`. Verify the target first.
- Never run against production. Ask before any remote DB operation.
## Done when
`bun run verify` and `bun run test` pass, and `WORKLOG.md` has a line.
