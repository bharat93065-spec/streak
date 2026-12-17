#!/usr/bin/env bash
set -euo pipefail

PROJECT_NAME="${1:-4movie-api}"
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
WRANGLER_CFG="$HOME/Library/Preferences/.wrangler/config/default.toml"
BACKUP_CFG="/tmp/wrangler_acct1_pages_backup_$$.toml"

TMDB_KEY=""
if [ -f "$ROOT_DIR/.env.local" ]; then
  TMDB_KEY="$(grep -E '^TMDB_API_KEY=' "$ROOT_DIR/.env.local" | head -n 1 | cut -d'=' -f2- | tr -d '\r\n')"
fi

if [ -z "$TMDB_KEY" ]; then
  echo "Error: TMDB_API_KEY not found in .env.local"
  exit 1
fi

restore_acct1() {
  rm -rf "$ROOT_DIR/node_modules/.cache/wrangler" "$ROOT_DIR/.wrangler/cache" /tmp/.wrangler/cache
  if [ -f "$BACKUP_CFG" ]; then
    cp "$BACKUP_CFG" "$WRANGLER_CFG"
    rm -f "$BACKUP_CFG"
    echo "[deploy-api] Restored primary bharat93065 Wrangler login."
  fi
}
trap restore_acct1 EXIT

rm -rf "$ROOT_DIR/node_modules/.cache/wrangler" "$ROOT_DIR/.wrangler/cache" /tmp/.wrangler/cache

if [ -f "$WRANGLER_CFG" ]; then
  cp "$WRANGLER_CFG" "$BACKUP_CFG"
  chmod 600 "$BACKUP_CFG"
  echo "[deploy-api] Backed up bharat93065 Wrangler login."
fi

echo ""
echo "============================================================"
echo "Deploying Resolver API Project: $PROJECT_NAME"
echo "Sign into bharatbansal584@gmail.com in the browser and click Allow."
echo "============================================================"
echo ""

npx --yes wrangler login
WHOAMI_OUT="$(npx --yes wrangler whoami 2>&1)"
echo "$WHOAMI_OUT"
if echo "$WHOAMI_OUT" | grep -qi "bharat93065@gmail.com"; then
  echo "Error: Still logged into bharat93065@gmail.com instead of bharatbansal584@gmail.com. Aborting deploy."
  exit 1
fi

ACCOUNT_ID="$(echo "$WHOAMI_OUT" | grep -oE '[0-9a-f]{32}' | head -n 1 || true)"
if [ -n "$ACCOUNT_ID" ]; then
  export CLOUDFLARE_ACCOUNT_ID="$ACCOUNT_ID"
  echo "[deploy-api] Using Cloudflare Account ID: $CLOUDFLARE_ACCOUNT_ID"
fi

echo "[deploy-api] Ensuring Cloudflare Pages project '$PROJECT_NAME' exists..."
(cd /tmp && npx --yes wrangler pages project create "$PROJECT_NAME" --production-branch main --force) || true

echo "[deploy-api] Setting encrypted TMDB_API_KEY secret on '$PROJECT_NAME'..."
printf '%s' "$TMDB_KEY" | (cd /tmp && npx --yes wrangler pages secret put TMDB_API_KEY --project-name "$PROJECT_NAME")

if [ ! -d "$ROOT_DIR/.vercel/output/static" ]; then
  echo "[deploy-api] Building .vercel/output/static..."
  (cd "$ROOT_DIR" && npm run pages:build)
fi

echo "[deploy-api] Deploying .vercel/output/static to '$PROJECT_NAME' on bharatbansal584@gmail.com..."
(cd "$ROOT_DIR" && npx --yes wrangler pages deploy .vercel/output/static --project-name "$PROJECT_NAME" --branch main --no-bundle --commit-dirty=true)

echo ""
echo "[deploy-api] Done! Note the *.pages.dev URL above (e.g. https://${PROJECT_NAME}.pages.dev)."
