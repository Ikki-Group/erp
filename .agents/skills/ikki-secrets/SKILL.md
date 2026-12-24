---
name: ikki-secrets
description: "Use when a command needs a secret or env value, or when adding, changing, rotating or sharing secrets (fnox, age, mise) in the Ikki ERP repo."
---

# Ikki secrets

Rules live in `docs/secrets/`. Read only what your task needs.

| Task                                                                     | Read                                    |
| ------------------------------------------------------------------------ | --------------------------------------- |
| Run something that needs env, add or change a secret, debug a failure    | `docs/secrets/01-usage.md`              |
| Add a person or key, rotate, CI, production or Fly secrets, lost key     | `docs/secrets/02-team-ci-production.md` |

Model: `fnox.toml` holds ciphertext (age provider, profiles `dev`, `test`, `production`). `scripts/with-secrets.sh` loads a profile, and the server scripts and `bun run test:e2e` already call it, so keep using `bun run`.

## Hard rules

- Never print, log, paste or commit a secret value. Do not run `fnox get`, `fnox export` or `fnox list --values` in a shared transcript.
- Never pass a secret as a command argument. Use the hidden prompt or stdin.
- Never commit `.local/`, `fnox.local.toml` or an `.env` with real values.
- Production, GitHub and Fly secrets are touched only when the owner asks in this conversation.
- Verify with `fnox check --profile <name>`, which prints no values. Say what you did not run.
