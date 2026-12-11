# Media Intelligence Dashboard — Deployment Guide

## 1. Local / Node.js Development

The Express proxy server (`server.ts`) serves both the `/api/biasd/*` proxy (with in-memory caching and HTTP 429 exponential backoff) and the Vite frontend on port 3000.

```bash
npm install
npm run dev
```

Production build & run:

```bash
npm run build
npm start
```

## 2. Environment Variables

See `.env.example`:

- `BIASD_API_BASE_URL`: Upstream public API base URL (`https://biasd.news/api/public`).
- `VITE_API_BASE_URL`: Frontend API prefix (`/api/biasd` locally, or your deployed Worker URL such as `https://media-intel-proxy.your-subdomain.workers.dev/api/biasd`).
- `PROXY_CACHE_TTL_MS`: Local Express proxy cache TTL in milliseconds (default `60000`).

## 3. Cloudflare Workers + D1 + Pages Deployment

### Step A: Deploy the Worker Proxy & Optional D1 Cache

```bash
cd cloudflare
npx wrangler d1 create media_intelligence_cache
# Copy the returned database_id into cloudflare/wrangler.toml
npx wrangler d1 execute media_intelligence_cache --file=./migrations/0001_init.sql
npx wrangler deploy
```

### Step B: Deploy Frontend to Cloudflare Pages

Set the build environment variable `VITE_API_BASE_URL` to `https://<your-worker-subdomain>.workers.dev/api/biasd` (or route `/api/biasd/*` to the Worker using Pages Functions / Custom Domain routes).

```bash
npm run build
npx wrangler pages deploy dist --project-name=media-intelligence-dashboard
```
