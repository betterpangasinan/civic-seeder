# CivicTech Seeder — Deployment Guide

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
- `VITE_API_BASE_URL`: Frontend API prefix (`/api/biasd` by default — leave unset when using the single-Worker full-stack deploy).
- `PROXY_CACHE_TTL_MS`: Local Express proxy cache TTL in milliseconds (default `60000`).

## 3. Single Cloudflare Worker Deployment (Recommended — Frontend + API Together)

The root `wrangler.toml` bundles `dist/` via Workers Static Assets alongside `cloudflare/worker.ts`, serving the entire CivicTech Seeder app and `/api/biasd/*` proxy from one `workers.dev` URL:

- **Project name**: `civic-seeder`
- **Build command**: `npm run build`
- **Deploy command**: `npx wrangler deploy`
- **Path**: `/` (root directory, **not** `/cloudflare`)

## 4. Alternative: Separate Worker Proxy (`/cloudflare`) + Cloudflare Pages

If you deploy `/cloudflare/wrangler.toml` as an API-only Worker:

1. Keep **Path** set to `/cloudflare` and **Deploy command** to `npx wrangler deploy` (the Worker responds with health info on `/` and proxies `/api/biasd/*`).
2. Deploy the frontend separately in **Cloudflare Pages** with:
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
   - **Environment variable**: `VITE_API_BASE_URL=https://civic-seeder.<your-subdomain>.workers.dev/api/biasd`

