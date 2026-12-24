#!/usr/bin/env bash
#
# Run a command with secrets from fnox.toml in its environment.
# Usage: scripts/with-secrets.sh [--profile dev|test|production] -- <command...>
#
# - Default profile is dev.
# - Uses the project age key (.local/age.key) when it exists, so unattended runs never wait
#   for a key prompt. Set FNOX_AGE_KEY_FILE or FNOX_AGE_KEY yourself to override.
# - Without fnox (for example CI), runs the command directly and relies on the environment.
# - RUST_LOG=error hides fnox warnings about the owner's unrelated global secrets. If a
#   secret is missing, run `fnox check --profile <name>` to see why.
# See docs/secrets/.
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
profile=dev
if [ "${1:-}" = "--profile" ]; then
	profile="${2:?--profile needs a value}"
	shift 2
fi
[ "${1:-}" = "--" ] && shift
[ "$#" -gt 0 ] || { echo "with-secrets: no command given" >&2; exit 2; }
if command -v fnox >/dev/null 2>&1; then
	if [ -z "${FNOX_AGE_KEY:-}" ] && [ -z "${FNOX_AGE_KEY_FILE:-}" ] && [ -f "$ROOT_DIR/.local/age.key" ]; then
		export FNOX_AGE_KEY_FILE="$ROOT_DIR/.local/age.key"
	fi
	RUST_LOG="${RUST_LOG:-error}" exec fnox exec --profile "$profile" -- "$@"
fi
exec "$@"
