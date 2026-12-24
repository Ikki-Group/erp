# 01. Module boundaries

## Problem
`docs/server/01-architecture.md` says a module reaches another only through `deps[name].api` and the other module's `index.ts` barrel. Nothing enforces this, and about 45 imports break it.

## Evidence
`grep "from '@/modules/<other>/..."` in `apps/server/src/modules` (non-test) finds cross-module imports of deep files:
- `*.service.ts` types: `LocationService` (pos order/shift/table, inventory opname/transfer/receiving, production, payment-method, iam assignment, material assignment, auth), `MaterialService`, `UomService`, `RecipeService`, `SupplierService`, `AssignmentService` (material/assignment), `UserService`.
- `modules/pos/order/order.service.ts`, `order.deduction.ts`, `order.module.ts`: Material, Recipe, Uom, Location services.
- `modules/auth/auth.service.ts`: `IUserRepo` from `iam/user/user.repo.ts`; `auth.route.ts`: `UserService`.
- `modules/recipe/recipe.service.ts`, `modules/material/material.service.ts`, `modules/pos/order/order.deduction.ts`: `resolveConversion` from `uom/domain/uom.resolver.ts` (a runtime import, not a type).
- Also `uom/uom.contract.ts` (`UomConversionDto`) and `menu/item/item.contract.ts` (`MenuItemDto`) deep imports.
- `apps/server/src/server/plugins/auth.plugin.ts` imports `modules/auth/session/session.repo.ts` (handled in spec 02).
- Barrels exist, e.g. `modules/uom/index.ts` (exports `UomApi`, DTOs) and `modules/location/index.ts` (exports `LocationApi`).
- Rule runner: `scripts/check-rules.ts` (globs, regex, per-file `allow` with a reason).

## Scope
1. Add a rule `no-cross-module-deep-import` to `scripts/check-rules.ts`: in `apps/server/src/modules/<A>/**` (excluding `*.test.ts`), ban `@/modules/<B>/<path>` where `B != A` and `<path>` is not `index.ts`. Importing the barrel `@/modules/<B>/index.ts` stays legal. The rule needs a capture of the importing module name, so it needs a small extension to `Rule` (a per-file check function) rather than a plain regex.
2. Seed an allowlist containing every current violating file (a file-level `allow` with reason "legacy, spec 01"). The list may only shrink.
3. Shrink it by exporting what is needed through each module's `index.ts`:
   - Type deps become `XApi` types (already the pattern: `LocationApi`, `UomApi`). Add `MaterialApi`, `RecipeApi`, `SupplierApi`, `UserApi`, `MaterialAssignmentApi` etc. where missing; consumers use `deps[name].api` typed with these.
   - `resolveConversion` is re-exported from `uom/index.ts` (pure function, no wiring needed).
   - `auth` takes `UserApi` (or a narrow subset) instead of `IUserRepo` and `UserService`.
   - DTO types are exported from the owning barrel.
4. Where a violation cannot be removed cheaply, leave it allowlisted and list it in the README of the spec's result (WORKLOG "Open").
5. If the rule is relaxed anywhere (e.g. type-only imports of services), update `docs/server/01-architecture.md` to say so.

Design choice: ban deep imports including `import type`. Rationale: type-only deep imports are 90% of the violations and still couple a module to another's internal class shape; `XApi` types in the barrel cost one line each.

## Acceptance criteria
- `bun run check:rules` fails on an injected `import type { X } from '@/modules/uom/uom.service.ts'` in another module, and passes on the clean tree.
- Allowlist is strictly smaller than the seeded one; the remaining entries each have a reason.
- `resolveConversion` is imported from the uom barrel in recipe, material and pos.
- `auth` no longer imports `iam/user/user.repo.ts`.
- No behavior change; server tests unchanged.

## Verification
`bun run check:rules`, then in `apps/server`: `bun run verify` and `bun run test`. Inject one violation, confirm failure, remove it.

## Open questions
- Should `module.ts` wiring files (`*.module.ts`) get the same strictness? Default: yes, same rule.
- Circular barrel imports: `modules/auth` and `modules/iam` both depend on each other's types; check `dependsOn` layers in `shared/module/registry.ts` before moving types.
