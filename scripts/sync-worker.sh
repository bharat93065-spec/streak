#!/usr/bin/env bash
set -euo pipefail

WORKER_NAME="${1:-}"
if [ -z "$WORKER_NAME" ]; then
  echo "Usage: ./scripts/sync-worker.sh <worker-name>"
  echo "Examples:"
  echo "  ./scripts/sync-worker.sh stream-proxy-2"
  echo "  ./scripts/sync-worker.sh steep-hill-8c96"
  echo "  ./scripts/sync-worker.sh stream-proxy-4"
  exit 1
fi

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
WRANGLER_CFG="$HOME/Library/Preferences/.wrangler/config/default.toml"
BACKUP_CFG="/tmp/wrangler_acct1_sync_backup_$$.toml"

# Read TMDB_API_KEY from gitignored .env.local
TMDB_KEY=""
if [ -f "$ROOT_DIR/.env.local" ]; then
  TMDB_KEY="$(grep -E '^TMDB_API_KEY=' "$ROOT_DIR/.env.local" | head -n 1 | cut -d'=' -f2- | tr -d '\r\n')"
fi

if [ -z "$TMDB_KEY" ]; then
  echo "Error: TMDB_API_KEY not found in .env.local"
  exit 1
fi

restore_acct1() {
  if [ -f "$BACKUP_CFG" ]; then
    cp "$BACKUP_CFG" "$WRANGLER_CFG"
    rm -f "$BACKUP_CFG"
    echo "[sync-worker] Restored your primary Account 1 Wrangler login."
  fi
}
trap restore_acct1 EXIT

if [ -f "$WRANGLER_CFG" ]; then
  cp "$WRANGLER_CFG" "$BACKUP_CFG"
  chmod 600 "$BACKUP_CFG"
  echo "[sync-worker] Backed up primary Account 1 Wrangler login."
fi

echo ""
echo "============================================================"
echo "Syncing Cloudflare Worker: $WORKER_NAME"
echo "Sign into the Cloudflare account that owns '$WORKER_NAME' and click Allow."
echo "============================================================"
echo ""

npx --yes wrangler login
npx --yes wrangler whoami

echo "[sync-worker] Uploading encrypted TMDB_API_KEY secret to '$WORKER_NAME'..."
printf '%s' "$TMDB_KEY" | npx --yes wrangler secret put TMDB_API_KEY --config "$ROOT_DIR/cloudflare-worker/wrangler.toml" --name "$WORKER_NAME"

echo "[sync-worker] Deploying latest cloudflare-worker/worker.js to '$WORKER_NAME'..."
npx --yes wrangler deploy --config "$ROOT_DIR/cloudflare-worker/wrangler.toml" --name "$WORKER_NAME"

echo ""
echo "[sync-worker] Done! '$WORKER_NAME' is now updated with /castle, /hubcloud, /hls-proxy, and encrypted TMDB_API_KEY."
