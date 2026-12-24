# Secrets docs

Secrets are managed with [fnox](https://fnox.jdx.dev) (installed and pinned by mise) using its `age` provider. The repo holds only ciphertext in `fnox.toml`. Plaintext never goes in git, in chat, or in logs.

| File                    | Read it when you are …                                                   |
| ----------------------- | ------------------------------------------------------------------------ |
| `01-usage.md`           | running anything that needs a secret, adding or changing one, debugging  |
| `02-team-ci-production.md` | adding a person or a CI key, rotating, or touching production secrets |

When code and a doc disagree, the code wins; fix the doc.

## Model

- **`fnox.toml`** (repo root) lists each secret and its age ciphertext, plus the public keys allowed to decrypt (`recipients`). It is safe to commit.
- **Profiles** pick the environment: `dev` (local work, the default), `test` (test database), `production` (names declared, values not set until the owner fills them).
- **Identities** that can decrypt: the project key `.local/age.key` (a plain file, so scripts and agents run without a prompt), a CI key (`.local/ci-age.key`, private half goes to the GitHub secret `FNOX_AGE_KEY`), and the owner's passphrase-protected recovery key. The repo does not use hardware-backed keys (Secure Enclave, Touch ID), because they block unattended runs. `.local/` is gitignored.
- **`scripts/with-secrets.sh`** runs a command with a profile's secrets in its environment. Server `package.json` scripts and `scripts/test-e2e.sh` call it, so you keep using `bun run …`. Without fnox on the machine (CI) it runs the command directly and relies on the environment that is already set.
- **`mise.toml`** pins fnox (`mise install`).

## Rules

- Never print, log, paste or commit a secret value. `fnox get` prints one; use it only when you need the value, never in a shared transcript.
- Never commit `.local/`, `fnox.local.toml`, or any `.env` with real values. `apps/server/.env.example` holds names only.
- Prefer `fnox exec` over exporting secrets into your shell.
- Touching production secrets, GitHub secrets, or Fly secrets happens only when the owner asks in this conversation.
