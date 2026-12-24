# Team, CI and production

Only when the owner asks. Commands marked "not run" were written from `fnox --help` and were not executed here.

## Add a person or a key

1. They create a key (`age-keygen -o file`, a plain software key; avoid hardware-backed keys, they block unattended runs) and send you the **public** key only.
2. Add it to `recipients` in `fnox.toml` under `[providers.age]`.
3. Re-encrypt the repo's secrets so the new key can read them. Name the keys: a bare `fnox reencrypt` also tries the owner's global secrets and files in `~/.config/fnox/config.toml`, which a project key cannot decrypt and which makes it fail.

   ```
   fnox reencrypt --force --profile dev DATABASE_URL AXIOM_URL AXIOM_TOKEN AXIOM_DATASET REDIS_URL
   fnox reencrypt --force --profile test DATABASE_URL
   fnox reencrypt --force --profile production <names you have set>
   ```
   Run it with an identity that can already decrypt; the default `.local/age.key` is enough.
4. Commit `fnox.toml`.

## Remove a person or a key

Removing a public key from `recipients` stops new ciphertext from being readable by it, but the old ciphertext in git history is still readable with their private key. So: remove the key, re-encrypt, **and rotate the secrets** they could read (new database password, new tokens), then `fnox set` the new values.

## Rotate a secret

1. Create the new value at the provider (database, Axiom, Redis).
2. `fnox set --profile <name> NAME` with the new value, `fnox check --profile <name>`, commit.
3. Update the running environments (below), then revoke the old value.

## CI

Today CI needs no fnox: the `server` and `e2e` jobs run against a throwaway Postgres service container and set `NODE_ENV` and `DATABASE_URL` in the job `env`. `scripts/with-secrets.sh` runs the command directly when fnox is absent, so nothing is decrypted in CI.

A CI key already exists. Its public half is the fourth entry in `recipients` (comment "CI key"), and `dev` and `test` are re-encrypted for it. The private half is `.local/ci-age.key` on the owner's machine (gitignored).

To decrypt in CI (for example the deploy jobs):

1. The owner stores the private key as the GitHub secret `FNOX_AGE_KEY`, without printing it: `gh secret set FNOX_AGE_KEY < .local/ci-age.key` (not run).
2. In the job, install fnox with `jdx/mise-action@v5` and `install_args: fnox`, then run `fnox exec --profile production -- <command>`. fnox reads `FNOX_AGE_KEY` from the environment.
3. Keep `scripts/with-secrets.sh` for server scripts: with fnox installed and `FNOX_AGE_KEY` set it decrypts, otherwise it runs with the existing environment.

The deploy workflows still use `FLY_API_TOKEN`, `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as plain GitHub secrets. They are not in `fnox.toml` and their values are not on this machine.

## Production

- The `production` profile declares names without values: `DATABASE_URL` (required, `fnox check --profile production` fails until it is set) and `REDIS_URL`, `AXIOM_URL`, `AXIOM_TOKEN`, `AXIOM_DATASET` (optional, warn). The owner stores values with `fnox set --profile production NAME` (hidden prompt). `CORS_ORIGINS` is not secret and is set as a plain env var on Fly.
- Fly runtime secrets are set on the Fly app. To push the profile to Fly: `scripts/with-secrets.sh --profile production -- sh -c 'fnox export --profile production --format env | flyctl secrets import -a ikki-erp-dev'` (not run; check `flyctl secrets import --help` first). This restarts machines.
- `db:migrate:prod` already runs under the `production` profile. Never run it, or reset or seed scripts, against a deployed database unless the owner asks (`docs/release/`, `docs/server/06-database.md`).

## Lost key

- Project key (`.local/age.key`) lost: use the owner's recovery key (passphrase in the password manager) to decrypt, create a new key, add it to `recipients`, `fnox reencrypt`, commit.
- All identities lost: the ciphertext cannot be recovered. Recreate each secret at its provider and `fnox set` it again.
