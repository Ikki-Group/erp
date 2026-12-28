#!/usr/bin/env bash
#
# Single-command E2E test runner.
# Usage: ./scripts/test-e2e.sh [playwright args...]
#
# 1. Resets + seeds the test database (fnox profile `test`, or TEST_DATABASE_URL if set; see docs/e2e/01-running.md)
# 2. Starts server (port 4101) and web (port 4102) in background
# 3. Runs Playwright tests
# 4. Cleans up background processes on exit
#
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SERVER_DIR="$ROOT_DIR/apps/server"
WEB_DIR="$ROOT_DIR/apps/web"
E2E_DIR="$ROOT_DIR/apps/e2e"

# Test ports (isolated from dev)
export TEST_SERVER_PORT=4101
export TEST_WEB_PORT=4102

# PIDs to clean up
SERVER_PID=""
WEB_PID=""

cleanup() {
	echo ""
	echo "🧹 Cleaning up..."
	[ -n "$WEB_PID" ] && kill "$WEB_PID" 2>/dev/null && echo "   Stopped web (PID $WEB_PID)"
	[ -n "$SERVER_PID" ] && kill "$SERVER_PID" 2>/dev/null && echo "   Stopped server (PID $SERVER_PID)"
	wait "$WEB_PID" 2>/dev/null || true
	wait "$SERVER_PID" 2>/dev/null || true
	echo "✅ Cleanup done."
}
trap cleanup EXIT

# ─── Step 1: Reset + Seed Database ───

echo "🗄️  Resetting and seeding test database..."
cd "$SERVER_DIR"
NODE_ENV=test "$ROOT_DIR/scripts/with-secrets.sh" --profile test -- bun run scripts/db-scripts-helper.ts all
echo ""

# ─── Step 2: Start Server ───

echo "🚀 Starting server on port $TEST_SERVER_PORT..."
cd "$SERVER_DIR"
NODE_ENV=test PORT="$TEST_SERVER_PORT" CORS_ORIGINS="http://localhost:$TEST_WEB_PORT" \
	OTEL_LOGS_ENABLED=false LOG_LEVEL=error AUTH_RATE_LIMIT_ENABLED=false \
	"$ROOT_DIR/scripts/with-secrets.sh" --profile test -- bun run src/server.ts &
SERVER_PID=$!

# ─── Step 3: Start Web ───

echo "🌐 Starting web on port $TEST_WEB_PORT..."
cd "$WEB_DIR"
VITE_API_URL="http://localhost:$TEST_SERVER_PORT" bunx --bun vite dev --port "$TEST_WEB_PORT" --bypass-lock &
WEB_PID=$!

# ─── Step 4: Wait for services ───

echo "⏳ Waiting for services to be ready..."

wait_for_port() {
	local port=$1
	local name=$2
	local path=${3:-/}
	local max_attempts=30
	local attempt=0

	while ! curl -sf "http://localhost:$port$path" >/dev/null 2>&1; do
		attempt=$((attempt + 1))
		if [ "$attempt" -ge "$max_attempts" ]; then
			echo "❌ $name (port $port) failed to start after ${max_attempts}s"
			exit 1
		fi
		sleep 1
	done
	echo "   ✓ $name ready (port $port)"
}

wait_for_port "$TEST_SERVER_PORT" "Server" /health
wait_for_port "$TEST_WEB_PORT" "Web"
echo ""

# ─── Step 5: Run Playwright ───

echo "🎭 Running Playwright tests..."
echo ""
cd "$E2E_DIR"
TEST_EXIT=0
BASE_URL="http://localhost:$TEST_WEB_PORT" bunx playwright test "$@" || TEST_EXIT=$?

echo ""
if [ $TEST_EXIT -eq 0 ]; then
	echo "✅ All E2E tests passed!"
else
	echo "❌ Some tests failed. View report: bun run test:e2e:report"
fi

exit $TEST_EXIT
