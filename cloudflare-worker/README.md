# Streak Stream Proxy - Cloudflare Worker

A dedicated, high-performance Cloudflare Worker that resolves Castle HLS streams with AES-CBC decryption and proxies video playlists and segments with edge caching and CORS.

## Deploy to Cloudflare (Free Plan Compatible)

1. Open a terminal in this directory:
   ```bash
   cd cloudflare-worker
   ```

2. Install wrangler (if not already installed):
   ```bash
   npm install -g wrangler
   ```

3. Authenticate with Cloudflare:
   ```bash
   wrangler login
   ```

4. Deploy the Worker:
   ```bash
   wrangler deploy
   ```

Your Worker will be deployed to `https://streak-stream-proxy.<your-subdomain>.workers.dev`.

## Configuration in Website

Add this Worker URL to your website's environment variables (or Cloudflare Pages Settings -> Variables):

```env
WORKER_STREAM_PROXY_URL=https://streak-stream-proxy.<your-subdomain>.workers.dev
```

*(Optional)* If you set `WORKER_API_KEY` in `wrangler.toml`, also set:
```env
WORKER_API_KEY=your-secret-api-key
```

## Endpoints

- `GET /castle?tmdb=<id>&type=<movie|tv>&title=<title>&year=<year>&season=<s>&episode=<e>`
  Returns decrypted multi-audio HLS streams (Hindi, English, Tamil, Telugu, etc.).
- `GET /hls-proxy?url=<target-m3u8-or-ts-url>`
  Proxies and rewrites playlists and media segments with valid SSL and CORS headers.
