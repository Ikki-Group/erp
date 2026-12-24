# Specs: architecture review follow-up

Source: architecture review of Ikki ERP. Specs are documentation; implementation follows in the listed order.

| #   | Spec                                                         | Kind                     | Depends on |
| --- | ------------------------------------------------------------ | ------------------------ | ---------- |
| 01  | [Module boundaries](./01-module-boundaries.md)               | check-rules + refactor   | none       |
| 02  | [Leaf layers](./02-leaf-layers.md)                           | refactor                 | 01         |
| 03  | [Order service split](./03-order-service-split.md)           | refactor                 | 01         |
| 04  | [Post-commit effects ADR](./04-post-commit-effects-adr.md)   | docs only (ADR)          | none       |
| 05  | [Deployment risks](./05-deployment-risks.md)                 | config, code, docs       | none       |
| 06  | [Web release and contracts](./06-web-release-and-contracts.md) | CI, web, docs (d is docs only) | none |
| 07  | [Smaller cleanups](./07-smaller-cleanups.md)                 | code, tests, docs        | none       |

Execute in order 1 to 7. Each spec is verified with the app's `bun run verify` (server also `bun run test`) and root `bun run check`.

## Decisions waiting for the user
- 04: is an outbox wanted at all?
- 05: does production have `REDIS_URL`? Confirm `min_machines_running` and `hard_limit`.
- 06: production API URL (as repo variable `VITE_API_URL`); Eden Treaty vs `packages/contracts`.
- 07: do `company`, `pos_tables`, `pos_shifts` have audit columns?
