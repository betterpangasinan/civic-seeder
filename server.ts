import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const UPSTREAM_BASE = (process.env.BIASD_API_BASE_URL || 'https://biasd.news/api/public').replace(/\/+$/, '');
const CACHE_TTL_MS = Number(process.env.PROXY_CACHE_TTL_MS || 60_000);

interface CacheEntry {
  status: number;
  body: string;
  contentType: string;
  headers: Record<string, string>;
  cachedAt: number;
}

const responseCache = new Map<string, CacheEntry>();

const ALLOWED_PREFIXES = [
  '/v1/story/recent',
  '/v1/story/',
  '/v1/article/recent',
  '/v1/outlet/rating-history',
  '/v1/outlet',
  '/v1/stat',
  '/v1/framing/topic',
  '/v1/framing/trend',
  '/v1/blind-spot',
];

function isAllowedUpstreamPath(reqPath: string): boolean {
  return ALLOWED_PREFIXES.some((prefix) => reqPath === prefix || reqPath.startsWith(prefix));
}

async function fetchWithBackoff(url: string, maxRetries = 2): Promise<Response> {
  let attempt = 0;
  while (true) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json, text/csv;q=0.9, */*;q=0.8',
          'User-Agent': 'MediaIntelligenceDashboard-Proxy/1.0',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.status === 429 && attempt < maxRetries) {
        const retryAfterRaw = res.headers.get('retry-after');
        const retrySeconds = retryAfterRaw ? Number(retryAfterRaw) : NaN;
        const delayMs = Number.isFinite(retrySeconds) && retrySeconds > 0
          ? Math.min(retrySeconds * 1000, 10_000)
          : Math.min(1000 * Math.pow(2, attempt), 8_000);
        await new Promise((r) => setTimeout(r, delayMs));
        attempt += 1;
        continue;
      }

      return res;
    } catch (err) {
      clearTimeout(timer);
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, 800 * Math.pow(2, attempt)));
        attempt += 1;
        continue;
      }
      throw err;
    }
  }
}

async function createServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      upstream: UPSTREAM_BASE,
      cacheEntries: responseCache.size,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/biasd/*', async (req, res) => {
    const subPath = req.path.replace(/^\/api\/biasd/, '') || '/';
    if (!isAllowedUpstreamPath(subPath)) {
      res.status(400).json({
        error: {
          code: 'invalid_endpoint',
          message: `Unsupported biasd.news API route: ${subPath}`,
        },
      });
      return;
    }

    const queryIndex = req.originalUrl.indexOf('?');
    const queryString = queryIndex >= 0 ? req.originalUrl.slice(queryIndex) : '';
    const cacheKey = `${subPath}${queryString}`;
    const forceRefresh = req.headers['x-bypass-cache'] === '1';

    const cached = responseCache.get(cacheKey);
    if (!forceRefresh && cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
      for (const [k, v] of Object.entries(cached.headers)) {
        res.setHeader(k, v);
      }
      res.setHeader('X-Proxy-Cache', 'HIT');
      res.setHeader('Content-Type', cached.contentType);
      res.status(cached.status).send(cached.body);
      return;
    }

    const targetUrl = `${UPSTREAM_BASE}${subPath}${queryString}`;
    try {
      const upstreamRes = await fetchWithBackoff(targetUrl);
      const bodyText = await upstreamRes.text();
      const contentType = upstreamRes.headers.get('content-type') || 'application/json';

      const passthroughHeaderNames = [
        'ratelimit-limit',
        'ratelimit-remaining',
        'ratelimit-reset',
        'x-ratelimit-limit',
        'x-ratelimit-remaining',
        'x-ratelimit-reset',
        'retry-after',
        'x-corpus-withheld-row-count',
        'x-request-id',
        'etag',
        'cache-control',
      ];

      const forwardedHeaders: Record<string, string> = {};
      for (const name of passthroughHeaderNames) {
        const val = upstreamRes.headers.get(name);
        if (val !== null) {
          forwardedHeaders[name] = val;
          res.setHeader(name, val);
        }
      }

      if (upstreamRes.status >= 200 && upstreamRes.status < 300) {
        responseCache.set(cacheKey, {
          status: upstreamRes.status,
          body: bodyText,
          contentType,
          headers: forwardedHeaders,
          cachedAt: Date.now(),
        });
      }

      res.setHeader('X-Proxy-Cache', 'MISS');
      res.setHeader('Content-Type', contentType);
      res.status(upstreamRes.status).send(bodyText);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Upstream request failed';
      res.status(502).json({
        error: {
          code: 'upstream_unreachable',
          message,
        },
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Media Intelligence Dashboard listening on http://0.0.0.0:${PORT}`);
  });
}

createServer();
