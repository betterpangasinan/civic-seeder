export interface Env {
  BIASD_API_BASE_URL?: string;
  CACHE_TTL_SECONDS?: string;
  ASSETS?: {
    fetch: (request: Request) => Promise<Response>;
  };
  DB?: {
    prepare: (query: string) => {
      bind: (...args: unknown[]) => {
        first: <T = unknown>() => Promise<T | null>;
        run: () => Promise<unknown>;
      };
      run: () => Promise<unknown>;
    };
  };
}

let d1SchemaReady = false;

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

const PASSTHROUGH_HEADERS = [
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

function corsHeaders(): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, x-bypass-cache',
    'Access-Control-Expose-Headers': PASSTHROUGH_HEADERS.join(','),
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    const url = new URL(request.url);

    // Serve static frontend assets when deployed as a full-stack Worker (root wrangler.toml)
    if (!url.pathname.startsWith('/api/')) {
      if (env.ASSETS) {
        return env.ASSETS.fetch(request);
      }

      if (url.pathname === '/' || url.pathname === '') {
        return new Response(
          JSON.stringify({
            service: 'civic-seeder',
            mode: 'api-proxy-only',
            status: 'ok',
            message:
              'CivicTech Seeder API proxy is running. Deploy from the repository root with `npm run build` to serve the web app on this URL, or connect a Cloudflare Pages frontend to /api/biasd.',
            endpoints: {
              health: '/api/health',
              proxyExample: '/api/biasd/v1/story/recent?limit=10',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json', ...corsHeaders() } }
        );
      }

      return new Response(
        JSON.stringify({ error: { code: 'not_found', message: `Unsupported route: ${url.pathname}` } }),
        { status: 404, headers: { 'Content-Type': 'application/json', ...corsHeaders() } }
      );
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(JSON.stringify({ error: { code: 'method_not_allowed', message: 'Only GET is supported.' } }), {
        status: 405,
        headers: { 'Content-Type': 'application/json', ...corsHeaders() },
      });
    }

    if (url.pathname === '/api/health') {
      return new Response(
        JSON.stringify({ status: 'ok', runtime: 'cloudflare-worker', timestamp: new Date().toISOString() }),
        { status: 200, headers: { 'Content-Type': 'application/json', ...corsHeaders() } }
      );
    }

    const subPath = url.pathname.replace(/^\/api\/biasd/, '');
    if (!url.pathname.startsWith('/api/biasd/') || !ALLOWED_PREFIXES.some((p) => subPath === p || subPath.startsWith(p))) {
      return new Response(
        JSON.stringify({ error: { code: 'invalid_endpoint', message: `Unsupported route: ${url.pathname}` } }),
        { status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders() } }
      );
    }

    const upstreamBase = (env.BIASD_API_BASE_URL || 'https://biasd.news/api/public').replace(/\/+$/, '');
    const cacheKey = `${subPath}${url.search}`;
    const ttlSeconds = Number(env.CACHE_TTL_SECONDS || 60);
    const bypass = request.headers.get('x-bypass-cache') === '1';

    if (env.DB && !d1SchemaReady) {
      try {
        await env.DB.prepare(
          `CREATE TABLE IF NOT EXISTS api_cache (
            cache_key TEXT PRIMARY KEY,
            status INTEGER NOT NULL,
            content_type TEXT NOT NULL,
            headers_json TEXT NOT NULL,
            body TEXT NOT NULL,
            cached_at INTEGER NOT NULL
          )`
        ).run();
        d1SchemaReady = true;
      } catch {
        // Non-fatal if D1 table initialization fails
      }
    }

    // Optional Cloudflare D1 persistent cache lookup
    if (!bypass && env.DB) {
      try {
        const row = await env.DB.prepare(
          'SELECT status, content_type, headers_json, body, cached_at FROM api_cache WHERE cache_key = ?'
        )
          .bind(cacheKey)
          .first<{ status: number; content_type: string; headers_json: string; body: string; cached_at: number }>();

        if (row && Date.now() - row.cached_at < ttlSeconds * 1000) {
          const savedHeaders = JSON.parse(row.headers_json || '{}') as Record<string, string>;
          return new Response(row.body, {
            status: row.status,
            headers: {
              ...savedHeaders,
              'Content-Type': row.content_type || 'application/json',
              'X-Proxy-Cache': 'D1-HIT',
              ...corsHeaders(),
            },
          });
        }
      } catch {
        // Proceed to upstream if D1 cache read fails
      }
    }

    const targetUrl = `${upstreamBase}${cacheKey}`;
    let attempt = 0;
    let upstreamRes: Response;
    while (true) {
      upstreamRes = await fetch(targetUrl, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'MediaIntelligenceDashboard-Worker/1.0',
        },
      });
      if (upstreamRes.status === 429 && attempt < 2) {
        const waitMs = Math.min(1000 * 2 ** attempt, 4000);
        await new Promise((r) => setTimeout(r, waitMs));
        attempt += 1;
        continue;
      }
      break;
    }

    const bodyText = await upstreamRes.text();
    const contentType = upstreamRes.headers.get('content-type') || 'application/json';
    const headersOut: Record<string, string> = {};
    for (const name of PASSTHROUGH_HEADERS) {
      const val = upstreamRes.headers.get(name);
      if (val !== null) headersOut[name] = val;
    }

    if (upstreamRes.ok && env.DB) {
      try {
        await env.DB.prepare(
          `INSERT INTO api_cache (cache_key, status, content_type, headers_json, body, cached_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(cache_key) DO UPDATE SET
             status = excluded.status,
             content_type = excluded.content_type,
             headers_json = excluded.headers_json,
             body = excluded.body,
             cached_at = excluded.cached_at`
        )
          .bind(cacheKey, upstreamRes.status, contentType, JSON.stringify(headersOut), bodyText, Date.now())
          .run();
      } catch {
        // Non-fatal D1 cache write failure
      }
    }

    return new Response(bodyText, {
      status: upstreamRes.status,
      headers: {
        ...headersOut,
        'Content-Type': contentType,
        'X-Proxy-Cache': 'MISS',
        ...corsHeaders(),
      },
    });
  },
};
