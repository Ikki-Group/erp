# API docs (OpenAPI)

Scalar UI at `/openapi`, spec at `/openapi/json`. Off in production. Configured in `src/server/openapi.ts`; enforced by `src/tests/integration/openapi.test.ts`.

## Rules for every route

- `detail.summary` is required. Short, imperative: `Create a location`.
- Exactly one tag, and it must be a name in `TAG_GROUPS` (`src/server/openapi.ts`). Set it on the Elysia instance (`new Elysia({ prefix, tags: ['Locations'] })`) or per route via `detail.tags` when one instance mixes resources.
- A new tag needs a new `TAG_GROUPS` entry (group, name, one-line description) in the same change.
- `crudRoutes({ tag, entity })` writes its own summaries (`List locations`, `Get a location`, …) and tags.
- Declare `response` with the `zRes` envelopes: `zRes.ok(dto)`, `zRes.created(EntityRefDto)`, `zRes.paginated(dto)`. Mutations return `EntityRefDto`.
- Add `description` only for non-obvious behaviour. Never restate the permission: the RBAC macro appends `**Permission:** \`x.y\`` itself.
- Protected routes get their security scheme from the `permission` macro. Public routes (health, login, `POST /pos/device-pairing`) must not declare security.
- Tablet routes use `{ device: true }` (`deviceAuth`, `server/plugins/device-auth.plugin.ts`) instead of `permission`; it attaches the `device` scheme (`Authorization: Device <token>`). The mobile client is generated from these routes' tags (`POS Devices`, later `POS Sync`).

## Schemas

- Requests render in Zod **input** mode, responses (`zRes`) in **output** mode. A field with `.default()` is optional in the request and required in the response.
- Query fields with defaults (`page`, `limit`) must stay optional in the spec; the test checks this.

## Authorize in the UI

The **Authorize** button logs in through `POST /auth/token` (OAuth2 password grant) and keeps the token. `X-Location-ID` is a separate security scheme and is optional.

## Check

After adding or changing a route: `bun test src/tests/integration/openapi.test.ts`.
