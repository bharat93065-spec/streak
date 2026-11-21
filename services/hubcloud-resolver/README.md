# HubCloud 4K Stream Resolver Microservice

A zero-bandwidth, lightweight Node.js metadata resolver that bypasses Cloudflare Datacenter AS13335 IP restrictions on `4khdhub.one`.

## How It Works
- Accepts `GET /resolve?title=<title>&year=<year>&type=movie`
- Performs search and ROT13/Base64 decryption from standard consumer/AWS cloud IPs
- Returns the direct **Google 10Gbps CDN** link
- **Bandwidth used**: ~1 KB per search (the multi-gigabyte video files stream directly from Google CDN to the client)

## Free 1-Click Deploy on Render.com
1. Go to [https://dashboard.render.com/](https://dashboard.render.com/)
2. Click **New +** > **Web Service**
3. Connect your repository and set the **Root Directory** to `services/hubcloud-resolver`
4. Runtime: `Node`
5. Build Command: `npm install`
6. Start Command: `npm start`
7. Instance Type: **Free** ($0/month)
8. Copy your Render service URL (e.g., `https://hubcloud-4k-resolver.onrender.com`)

## Add to Cloudflare Pages
In Cloudflare Dashboard > Workers & Pages > `4movie-in` > Settings > Environment Variables:
Add:
`HUBCLOUD_RESOLVER_URL=https://hubcloud-4k-resolver.onrender.com`
