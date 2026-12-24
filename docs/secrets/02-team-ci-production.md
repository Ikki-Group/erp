# Team, CI and production

Only when the owner asks. Commands marked "not run" were written from `fnox --help` and were not executed here.

## Add a person or a key

1. They create a key (`age-keygen -o file`, or a Secure Enclave key) and send you the **public** key only.
2. Add it to `recipients` in `fnox.toml` under `[providers.age]`.
3. Re-encrypt every profile so the new key can read the existing values. This needs an identity that can already decrypt:

   ```
   fnox reencrypt --force --profile dev
   fnox reencrypt --force --profile test
   fnox reencrypt --force --profile production
   ```
   (not run)
4. Commit `fnox.toml`.

## Remove a person or a key

Removing a public key from `recipients` stops new ciphertext from being readable by it, but the old ciphertext in git history is still readable with their private key. So: remove the key, re-encrypt, **and rotate the secrets** they could read (new database password, new tokens), then `fnox set` the new values.

## Rotate a secret

1. Create the new value at the provider (database, Axiom, Redis).
2. `fnox set --profile <name> NAME` with the new value, `fnox check --profile <name>`, commit.
3. Update the running environments (below), then revoke the old value.

## CI

Today CI needs no fnox: the `server` and `e2e` jobs run against a throwaway Postgres service container and set `NODE_ENV` and `DATABASE_URL` in the job `env`. `scripts/with-secrets.sh` runs the command directly when fnox is absent, so nothing is decrypted in CI.

To decrypt in CI later (for example the deploy jobs):

1. `age-keygen -o ci.key`, add its public key to `recipients`, run the `fnox reencrypt` commands above, commit.
2. Store the private key as the GitHub secret `FNOX_AGE_KEY` (a secret the owner sets; never print it).
3. In the job, install fnox with `jdx/mise-action@v5` and `install_args: fnox`, then run `fnox exec --profile production -- <command>`. fnox reads `FNOX_AGE_KEY` from the environment.

The deploy workflows still use `FLY_API_TOKEN`, `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as plain GitHub secrets. They are not in `fnox.toml` and their values are not on this machine.

## Production

- The `production` profile is empty. The owner stores values with `fnox set --profile production NAME` (hidden prompt).
- Fly runtime secrets are set on the Fly app. To push the profile to Fly: `scripts/with-secrets.sh --profile production -- sh -c 'fnox export --profile production --format env | flyctl secrets import -a ikki-erp-dev'` (not run; check `flyctl secrets import --help` first). This restarts machines.
- `db:migrate:prod` already runs under the `production` profile. Never run it, or reset or seed scripts, against a deployed database unless the owner asks (`docs/release/`, `docs/server/06-database.md`).

## Lost key

- Project key (`.local/age.key`) lost: use the owner's Touch ID or recovery key to decrypt, create a new key, add it to `recipients`, `fnox reencrypt`, commit.
- All identities lost: the ciphertext cannot be recovered. Recreate each secret at its provider and `fnox set` it again.
