#!/usr/bin/env bash
#
# Run a command with secrets from fnox.toml in its environment.
# Usage: scripts/with-secrets.sh [--profile dev|test|production] -- <command...>
#
# - Default profile is dev.
# - fnox.toml points the age provider at .local/age.key, so no key variable is needed and
#   unattended runs never wait for a prompt. FNOX_AGE_KEY (CI) overrides the file.
# - Without fnox (for example CI), runs the command directly and relies on the environment.
# - RUST_LOG=error hides fnox warnings about the owner's unrelated global secrets. If a
#   secret is missing, run `fnox check --profile <name>` to see why.
# - With --profile test, a set TEST_DATABASE_URL replaces DATABASE_URL (fnox or not), so
#   tests, resets and e2e can run against a throwaway local database.
# See docs/secrets/.
set -euo pipefail
profile=dev
if [ "${1:-}" = "--profile" ]; then
	profile="${2:?--profile needs a value}"
	shift 2
fi
[ "${1:-}" = "--" ] && shift
[ "$#" -gt 0 ] || { echo "with-secrets: no command given" >&2; exit 2; }
if [ "$profile" = test ] && [ -n "${TEST_DATABASE_URL:-}" ]; then
	echo "with-secrets: DATABASE_URL from TEST_DATABASE_URL" >&2
	set -- env DATABASE_URL="$TEST_DATABASE_URL" "$@"
fi
if command -v fnox >/dev/null 2>&1; then
	RUST_LOG="${RUST_LOG:-error}" exec fnox exec --profile "$profile" -- "$@"
fi
exec "$@"
