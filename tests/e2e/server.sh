#!/usr/bin/env bash
# Builds the site and runs it with the real Worker and a fresh local database.
set -euo pipefail
cd "$(dirname "$0")/../.."
state=.wrangler/e2e
rm -rf "$state"
export WRANGLER_SEND_METRICS=false CI=1
pnpm build
pnpm exec wrangler d1 migrations apply putyouat --local --persist-to "$state"
start=$(node -p 'new Date(Date.now() - 2 * 864e5).toISOString().slice(0, 10)')
node db/seed.ts "$start" 10 --drafts > "$state/seed.sql"
pnpm exec wrangler d1 execute putyouat --local --persist-to "$state" --file "$state/seed.sql"
exec pnpm exec wrangler dev --port 4173 --persist-to "$state" --var RATE_LIMITS:off --var TOKEN_SECRET:browser-tests
