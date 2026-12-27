# Using secrets

## Run things

Use the normal scripts. They load the right profile.

| Command                                      | Profile      |
| -------------------------------------------- | ------------ |
| `bun run dev:server`, `db:*`, `seed`         | `dev`        |
| `bun run test`, `test:db:reset` (server)     | `test`       |
| `bun run test:e2e` (root)                    | `test`       |
| `db:migrate:prod`                            | `production` |

With `--profile test`, a set `TEST_DATABASE_URL` overrides `DATABASE_URL` (local throwaway database, `docs/e2e/01-running.md`).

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

## Which key is used

`fnox.toml` sets `key_file = ".local/age.key"` on the age provider (resolved relative to `fnox.toml`, so it works from any subdirectory). Every fnox command in the repo uses it with no environment variable. `FNOX_AGE_KEY` (inline key contents, used in CI) overrides it. `FNOX_AGE_KEY_FILE` does not, because a provider `key_file` has higher priority. The side effect: your global secrets (`GITHUB_TOKEN`) cannot be decrypted by fnox commands run inside this repo, because they use the same provider name.

## See a value

Prints the value to the terminal, so run it yourself, never in a shared transcript.

```
fnox get DATABASE_URL --profile dev          # one value
fnox export --profile dev --format env       # every value of a profile
fnox get DATABASE_URL --profile dev | pbcopy # to the clipboard, nothing on screen
```

## Inspect without leaking

```
fnox list --profile dev                     # names and sources, no values
fnox check --profile dev                    # does everything decrypt?
fnox doctor                                 # config, providers, environment
```

## First time on a machine

1. `mise install` (installs bun and fnox at the pinned versions).
2. Get the project key from the owner and save it as `.local/age.key` with mode `600`. A teammate with their own software key can be added instead (`02-team-ci-production.md`).
3. `fnox check --profile dev`.

## Troubleshooting

- **A command hangs.** fnox is waiting for a key prompt, for example a passphrase-protected or hardware-backed key. `fnox.toml` points the age provider at `.local/age.key`, so create that file. Agents cannot answer a prompt.
- **`DATABASE_URL is required`.** The secret did not resolve. The wrapper hides fnox warnings (`RUST_LOG=error`), so run `fnox check --profile dev`. Common causes: no `.local/age.key` (fnox then reports `identity_read_failed`), wrong profile, key not in `recipients`.
- **`No matching keys found`.** Your identity is not a recipient of that secret. Ask the owner to add your public key (`02-team-ci-production.md`).
- **Warnings about `GITHUB_TOKEN` or other names you did not set.** They come from the owner's global `~/.config/fnox/config.toml`, merged into every project. They are unrelated and hidden by the wrapper.
- **fnox is not installed.** The wrapper runs the command with whatever is in the environment. That is how CI works, and it fails fast if `DATABASE_URL` is missing.
