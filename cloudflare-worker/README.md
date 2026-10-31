# Streak Stream Proxy - Cloudflare Worker

A dedicated, high-performance, rate-limited and authenticated Cloudflare Worker that resolves Castle HLS streams with AES-CBC decryption and proxies video playlists and segments with edge caching, hotlink protection, and CORS.

## Security & Resilience Features

1. **Origin Verification & Hotlink Protection**:
   - Only authorized origins (`4movie.in`, `*.pages.dev`, `localhost`) or requests bearing a valid `X-API-Key` / `?key=` are permitted.
   - Unauthorized external domains leeching the proxy are blocked with `401 Unauthorized` / `403 Forbidden`.

2. **Sliding-Window Rate Limiting**:
   - `/castle`: Max **30 requests / minute** per IP.
   - `/hls-proxy`: Max **180 requests / minute** per IP (generous headroom for smooth 1080p playback and seeking, while blocking mass downloaders and scrapers).
   - Returns standard `429 Too Many Requests` with `Retry-After: <seconds>`, `X-RateLimit-Limit`, and `X-RateLimit-Remaining`.

3. **Edge Caching via Cloudflare Cache API (`caches.default`)**:
   - Immutable video segments (`.ts`, `.mp4`) are cached at the Cloudflare edge (`Cache-Control: public, max-age=86400`).
   - Repeat requests for popular video segments are served directly from the CDN edge with `X-Proxy-Cache: HIT`, **consuming zero backend worker compute and protecting your 100k daily request limit**.

4. **Open-Proxy Prevention**:
   - Strict target URL validation ensures only valid streaming media (`.m3u8`, `.ts`, `.mp4`, `.vtt`, `.mkv`) can be requested.

---

## Deploy to Cloudflare (Free Plan Compatible)

1. Open a terminal in this directory:
   ```bash
   cd cloudflare-worker
   ```

2. Authenticate with your Cloudflare account:
   ```bash
   npx wrangler login
   ```

3. Deploy the Worker:
   ```bash
   npx wrangler deploy
   ```

Your Worker will be deployed to `https://streak-stream-proxy.<your-subdomain>.workers.dev`.

### To Deploy to Both Accounts (100k + 100k = 200k daily limits):
1. Log in to account 1 and deploy:
   ```bash
   npx wrangler deploy
   ```
2. Log out and switch to account 2:
   ```bash
   npx wrangler logout
   npx wrangler login
   npx wrangler deploy
   ```
3. Set both URLs in your Cloudflare Pages environment variables (`WORKER_STREAM_PROXY_URL`):
   ```env
   WORKER_STREAM_PROXY_URL=https://streak-stream-proxy.bharat93065.workers.dev,https://stream-proxy-2.bharatbansal583.workers.dev
   WORKER_API_KEY=streak_stream_secret_2026
   ```

---

## Configuration Variables (`wrangler.toml` / Cloudflare Pages)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `WORKER_API_KEY` | `streak_stream_secret_2026` | Secret API key used to authenticate server-to-server and client streaming calls. |
| `WORKER_STREAM_PROXY_URL` | Dual worker URLs | Comma-separated list of worker proxy URLs for automatic 50/50 load balancing and failover. |

---

## Endpoints

- `GET /castle?tmdb=<id>&type=<movie|tv>&title=<title>&year=<year>&season=<s>&episode=<e>&key=<key>`
  Resolves decrypted multi-audio HLS streams (Hindi, English, Tamil, Telugu, etc.). Automatically appends `&key=` to stream playlist URLs.
- `GET /hls-proxy?url=<target-m3u8-or-ts-url>&key=<key>`
  Proxies and rewrites playlists and media segments with edge caching, TS audio track filtering, and CORS.
