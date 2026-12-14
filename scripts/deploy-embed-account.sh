#!/usr/bin/env bash
set -euo pipefail

PROJECT_NAME="${1:-4movie-embed}"
ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
WRANGLER_CFG="$HOME/Library/Preferences/.wrangler/config/default.toml"
BACKUP_CFG="/tmp/wrangler_acct1_embed_backup_$$.toml"

TMDB_KEY=""
if [ -f "$ROOT_DIR/.env.local" ]; then
  TMDB_KEY="$(grep -E '^TMDB_API_KEY=' "$ROOT_DIR/.env.local" | head -n 1 | cut -d'=' -f2- | tr -d '\r\n')"
fi

if [ -z "$TMDB_KEY" ]; then
  echo "Error: TMDB_API_KEY not found in .env.local"
  exit 1
fi

restore_acct1() {
  rm -f "$ROOT_DIR/node_modules/.cache/wrangler/pages.json"
  if [ -f "$BACKUP_CFG" ]; then
    cp "$BACKUP_CFG" "$WRANGLER_CFG"
    rm -f "$BACKUP_CFG"
    echo "[deploy-embed] Restored primary bharat93065 Wrangler login."
  fi
}
trap restore_acct1 EXIT

if [ -f "$WRANGLER_CFG" ]; then
  cp "$WRANGLER_CFG" "$BACKUP_CFG"
  chmod 600 "$BACKUP_CFG"
  echo "[deploy-embed] Backed up primary bharat93065 Wrangler login."
fi

echo ""
echo "============================================================"
echo "Deploying Isolated Embed Project: $PROJECT_NAME"
echo "Sign into your NEW Cloudflare embed account in the browser and click Allow."
echo "============================================================"
echo ""

npx --yes wrangler login
WHOAMI_OUT="$(npx --yes wrangler whoami 2>&1)"
echo "$WHOAMI_OUT"
if echo "$WHOAMI_OUT" | grep -qiE "bharat93065@gmail\.com|bharatbansal584@gmail\.com"; then
  echo "Error: Logged into one of your primary accounts instead of your NEW embed Cloudflare account. Aborting."
  exit 1
fi

echo "[deploy-embed] Ensuring Cloudflare Pages project '$PROJECT_NAME' exists..."
(cd /tmp && npx --yes wrangler pages project create "$PROJECT_NAME" --production-branch main --force) || true

echo "[deploy-embed] Setting encrypted TMDB_API_KEY secret on '$PROJECT_NAME'..."
printf '%s' "$TMDB_KEY" | (cd /tmp && npx --yes wrangler pages secret put TMDB_API_KEY --project-name "$PROJECT_NAME")

echo "[deploy-embed] Building fresh .vercel/output/static..."
(cd "$ROOT_DIR" && npm run pages:build)

echo "[deploy-embed] Deploying .vercel/output/static to '$PROJECT_NAME'..."
(cd "$ROOT_DIR" && npx --yes wrangler pages deploy .vercel/output/static --project-name "$PROJECT_NAME" --branch main --no-bundle --commit-dirty=true)

echo ""
echo "[deploy-embed] Done! Note your *.pages.dev URL above (e.g. https://${PROJECT_NAME}.pages.dev)."
