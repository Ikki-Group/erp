# Using secrets

## Run things

Use the normal scripts. They load the right profile.

| Command                                      | Profile      |
| -------------------------------------------- | ------------ |
| `bun run dev:server`, `db:*`, `seed`         | `dev`        |
| `bun run test`, `test:db:reset` (server)     | `test`       |
| `bun run test:e2e` (root)                    | `test`       |
| `db:migrate:prod`                            | `production` |

Run any other command with secrets: `scripts/with-secrets.sh --profile dev -- <command>`. Put the options before `--`; everything after it is the command.

## What is stored

Names only (values are ciphertext in `fnox.toml`):

- `dev`: `DATABASE_URL`, `AXIOM_URL`, `AXIOM_TOKEN`, `AXIOM_DATASET`, `REDIS_URL`.
- `test`: `DATABASE_URL`.
- `production`: `DATABASE_URL` (required) and the optional `REDIS_URL`, `AXIOM_*`, all declared without values.

Non-secret settings (`NODE_ENV`, `PORT`, `CORS_ORIGINS`, log level) stay in code defaults or in the command line. See `apps/server/.env.example` for the full list of server variables.

## Add or change a secret

```
fnox set --profile dev NAME                 # hidden prompt, value is encrypted into fnox.toml
printf '%s' "$VALUE" | fnox set --profile dev NAME   # from stdin; never pass the value as an argument
fnox set --profile dev NAME --generate      # random value
```

Then `fnox check --profile dev` (resolves every secret without printing), and commit `fnox.toml`. Declare a new required variable in `apps/server/.env.example` and in `apps/server/src/shared/config/env.ts`.

Do not pass a value as a command argument: it lands in shell history and the process list.

## Inspect without leaking

```
fnox list --profile dev                     # names and sources, no values
fnox check --profile dev                    # does everything decrypt?
fnox doctor                                 # config, providers, environment
```

## First time on a machine

1. `mise install` (installs bun and fnox at the pinned versions).
2. Get the project key from the owner and save it as `.local/age.key` with mode `600`. Or use your own Touch ID identity at `~/.config/fnox/age.txt` if the owner added your public key.
3. `fnox check --profile dev`.

## Troubleshooting

- **A command hangs.** fnox is waiting for Touch ID on your Secure Enclave key. The wrapper uses `.local/age.key` when it exists. If it does not, create it or run from a shell where you can touch the sensor. Agents cannot answer a Touch ID prompt.
- **`DATABASE_URL is required`.** The secret did not resolve. The wrapper hides fnox warnings (`RUST_LOG=error`), so run `fnox check --profile dev`. Common causes: no `.local/age.key`, wrong profile, key not in `recipients`.
- **`No matching keys found`.** Your identity is not a recipient of that secret. Ask the owner to add your public key (`02-team-ci-production.md`).
- **Warnings about `GITHUB_TOKEN` or other names you did not set.** They come from the owner's global `~/.config/fnox/config.toml`, merged into every project. They are unrelated and hidden by the wrapper.
- **fnox is not installed.** The wrapper runs the command with whatever is in the environment. That is how CI works, and it fails fast if `DATABASE_URL` is missing.
