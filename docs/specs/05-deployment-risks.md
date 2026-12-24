# 05. Deployment risks

## Problem
Production can run with settings that silently break multi-machine behavior, and the readiness probe does not match its comment.

## Evidence
- `apps/server/src/shared/config/env.ts:46`: `REDIS_URL: z.string().optional()`; production refinements start near line 58.
- `apps/server/src/infra/session/session.singleton.ts`: without Redis the store is `MemorySessionStore`. `apps/server/src/infra/cache/index.ts` and `infra/redis/ioredis-client.ts`: cache is L1 memory only without Redis. `server/plugins/rate-limit.plugin.ts`: in-memory limiter without Redis. All three are per-machine, and Fly can run several machines.
- `apps/server/src/app.ts:93-100`: `/ready` uses `isDatabaseReady()` only.
- `apps/server/fly.toml`: comment says "/ready checks DB/Redis"; `min_machines_running = 0`, `hard_limit = 25`, `soft_limit = 20`, `auto_stop_machines = 'stop'`, memory 768mb, 2 shared CPUs.
- `docs/release/01-pipeline.md` already notes `/ready` is DB-only.

## Scope
### A. REDIS_URL in production
Decision: fail startup when `NODE_ENV=production` and `REDIS_URL` is unset, by adding it to the existing production refinement in `env.ts` with a clear message. Rationale: sessions have a DB fallback (ADR 0018) so a memory store would not lose logins, but the in-memory rate limiter and L1-only cache silently diverge across machines; a hard failure is cheap to undo (set the secret). Risk: if production currently has no Redis, the next deploy fails, so confirm first (open question). Fallback decision if the user says production runs without Redis on purpose: log one `warn` at startup instead of failing.
- Add a unit test for the env refinement (production without `REDIS_URL` throws; development and test do not).

### B. /ready Redis check
Add a Redis `PING` to `/ready` when `redisConnection` is defined; return 503 if it fails, with a short timeout. Keep `/health` liveness-only. The `fly.toml` comment then becomes true. Alternative (fix the comment to "DB only") is rejected because a dead Redis breaks rate limiting and cross-machine cache invalidation.
- Update `docs/release/01-pipeline.md` line about `/ready`.

### C. Record only, do not change
`apps/server/fly.toml` has `min_machines_running = 0` (cold start after idle) and `hard_limit = 25`. Ask the user to confirm production values. Do not edit `fly.toml` secrets, do not deploy.

## Acceptance criteria
- Env test for A passes; with `REDIS_URL` set production config parses.
- `/ready` returns 503 when Redis is configured and unreachable, 200 when both are up, 200 with no Redis configured and DB up.
- No change to `fly.toml` values.

## Verification
In `apps/server`: `bun run verify`, `bun run test`.

## Open questions
- Does production (Fly app `ikki-erp-dev`) have `REDIS_URL` set today? Gate for A.
- Confirm production `min_machines_running` and `hard_limit` (C).
## Status (phase 2)
- A done: production fails startup without `REDIS_URL` (`env.ts`, test `env.test.ts`).
- B done: `/ready` PINGs Redis when configured (`isRedisReady`, test `redis-ready.test.ts`).
- C recorded, not changed: `apps/server/fly.toml` has `min_machines_running = 0` and `hard_limit = 25` (soft 20). Owner must confirm production values.
