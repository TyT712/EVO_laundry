const ORIGIN_KEY = 'ORIGIN_URL';
const ORIGIN_CACHE_TTL_MS = 30_000;
const EDGE_CACHEABLE_PATHS = new Set([
  '/api/portal/services',
  '/api/portal/reviews',
  '/api/portal/2hand',
]);
const encoder = new TextEncoder();

let cachedOrigin = null;
let cachedOriginExpiresAt = 0;

function invalidateOriginCache() {
  cachedOrigin = null;
  cachedOriginExpiresAt = 0;
}

async function getOrigin(env, { bypassCache = false } = {}) {
  if (!bypassCache && cachedOrigin && Date.now() < cachedOriginExpiresAt) {
    return cachedOrigin;
  }
  const origin = await env.TUNNEL_KV.get(ORIGIN_KEY);
  cachedOrigin = origin || null;
  cachedOriginExpiresAt = Date.now() + ORIGIN_CACHE_TTL_MS;
  return cachedOrigin;
}

function jsonError(status, code, message, headers) {
  return Response.json({ success: false, code, message }, { status, headers });
}

async function matchesSecret(token, secret) {
  const [provided, expected] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(token)),
    crypto.subtle.digest('SHA-256', encoder.encode(secret)),
  ]);
  const providedBytes = new Uint8Array(provided);
  const expectedBytes = new Uint8Array(expected);
  let difference = 0;

  for (let index = 0; index < expectedBytes.length; index += 1) {
    difference |= providedBytes[index] ^ expectedBytes[index];
  }
  return difference === 0;
}

function normalizeOrigin(origin) {
  // Check the raw string too, since URL normalizes some invalid inputs into a root path.
  if (typeof origin !== 'string' || !/^https:\/\/[^/\\@?#\s]+\/?$/i.test(origin)) {
    return null;
  }
  try {
    return new URL(origin).origin;
  } catch {
    return null;
  }
}

function tunnelError(request, status, code, message) {
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  const origin = request.headers.get('origin');
  if (origin) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Credentials', 'true');
    headers.set('Vary', 'Origin');
  }
  return jsonError(status, code, message, headers);
}

function isEdgeCacheEligible(request, url) {
  return (
    request.method === 'GET' &&
    EDGE_CACHEABLE_PATHS.has(url.pathname) &&
    !request.headers.has('authorization') &&
    !request.headers.has('cookie') &&
    url.searchParams.get('refresh') !== '1'
  );
}

function buildEdgeCacheKey(url, reqOrigin) {
  const keyUrl = new URL(url.toString());
  keyUrl.searchParams.set('__evo_origin', reqOrigin || 'none');
  return new Request(keyUrl.toString(), { method: 'GET' });
}

function isCacheableResponse(response) {
  if (response.status !== 200) return false;
  if (response.headers.has('set-cookie')) return false;
  const cacheControl = (response.headers.get('cache-control') || '').toLowerCase();
  if (!cacheControl) return false;
  if (cacheControl.includes('no-store') || cacheControl.includes('private')) return false;
  if (!/(?:^|[,\s])public(?:$|[,\s])/.test(cacheControl)) return false;
  const sMaxAgeMatch = /(?:^|[,\s])s-maxage=(\d+)/.exec(cacheControl);
  return Boolean(sMaxAgeMatch && Number(sMaxAgeMatch[1]) > 0);
}

function isTunnelUnavailable(response) {
  return (
    response.status === 530 ||
    (response.status === 502 && !response.headers.get('content-type')?.includes('application/json'))
  );
}

async function cancelBodySafely(response) {
  try {
    await response?.body?.cancel?.();
  } catch {
    // Ignore stream cancellation errors.
  }
}

async function forwardToOrigin(origin, url, request, headers) {
  return fetch(`${origin}${url.pathname}${url.search}`, {
    method: request.method,
    headers,
    body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
    redirect: 'manual',
    duplex: 'half',
  });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname === '/__proxy-health') {
      const origin = await getOrigin(env, { bypassCache: true });
      return Response.json(
        { success: true, data: { ok: true, hasOrigin: Boolean(origin) } },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }

    if (request.method === 'POST' && url.pathname === '/__update-origin') {
      if (!env.PROXY_ADMIN_SECRET) {
        return jsonError(500, 'PROXY_NOT_CONFIGURED', 'Cấu hình Worker chưa hoàn tất.');
      }
      const bearer = /^Bearer ([^\s]+)$/i.exec(request.headers.get('authorization') ?? '');
      if (!bearer || !(await matchesSecret(bearer[1], env.PROXY_ADMIN_SECRET))) {
        return jsonError(401, 'UNAUTHORIZED', 'Thông tin xác thực không hợp lệ.');
      }

      const payload = await request.json().catch(() => null);
      const origin = normalizeOrigin(payload?.origin);
      if (!origin) {
        return jsonError(400, 'INVALID_ORIGIN', 'Hãy cung cấp URL gốc HTTPS.');
      }
      await env.TUNNEL_KV.put(ORIGIN_KEY, origin);
      cachedOrigin = origin;
      cachedOriginExpiresAt = Date.now() + ORIGIN_CACHE_TTL_MS;
      return Response.json({ success: true, data: { origin } });
    }

    if (url.pathname !== '/api' && !url.pathname.startsWith('/api/')) {
      return jsonError(404, 'ROUTE_NOT_FOUND', 'Không tìm thấy đường dẫn.');
    }

    const edgeCache = typeof caches !== 'undefined' && caches?.default ? caches.default : null;
    const cacheEligible = isEdgeCacheEligible(request, url);
    let cacheKey = null;

    if (cacheEligible && edgeCache) {
      cacheKey = buildEdgeCacheKey(url, request.headers.get('origin'));
      try {
        const cached = await edgeCache.match(cacheKey);
        if (cached) {
          const cloned = cached.clone();
          const hitHeaders = new Headers(cloned.headers);
          hitHeaders.set('Vary', 'Origin');
          hitHeaders.set('X-EVO-Cache', 'HIT');
          return new Response(cloned.body, {
            status: cloned.status,
            statusText: cloned.statusText,
            headers: hitHeaders,
          });
        }
      } catch {
        // Fall through to origin if the Edge Cache lookup fails.
      }
    }

    const usedCachedOrigin = Boolean(cachedOrigin && Date.now() < cachedOriginExpiresAt);
    const origin = await getOrigin(env);
    if (!origin) {
      return tunnelError(
        request, 503, 'TUNNEL_OFFLINE',
        'Máy chủ EVO Laundry tạm ngoại tuyến. Vui lòng khởi chạy start_demo_tunnel.ps1 trên laptop.',
      );
    }

    const headers = new Headers(request.headers);
    for (const name of ['host', 'cf-connecting-ip', 'cf-ray', 'cf-visitor', 'cf-ipcountry', 'x-forwarded-for']) {
      headers.delete(name);
    }
    const clientIp = request.headers.get('cf-connecting-ip');
    if (clientIp) headers.set('x-forwarded-for', clientIp);

    const canRetryMethod =
      request.method === 'GET' ||
      request.method === 'HEAD' ||
      (request.method === 'OPTIONS' && !request.body);

    let upstream = null;
    let firstAttemptFailed = false;

    try {
      const candidate = await forwardToOrigin(origin, url, request, headers);
      if (isTunnelUnavailable(candidate)) {
        firstAttemptFailed = true;
        await cancelBodySafely(candidate);
      } else {
        upstream = candidate;
      }
    } catch {
      firstAttemptFailed = true;
    }

    if (firstAttemptFailed) {
      invalidateOriginCache();
      if (usedCachedOrigin && canRetryMethod) {
        const freshOrigin = await getOrigin(env, { bypassCache: true });
        if (freshOrigin && freshOrigin !== origin) {
          try {
            const retryCandidate = await forwardToOrigin(freshOrigin, url, request, headers);
            if (isTunnelUnavailable(retryCandidate)) {
              invalidateOriginCache();
              await cancelBodySafely(retryCandidate);
            } else {
              upstream = retryCandidate;
            }
          } catch {
            invalidateOriginCache();
          }
        } else {
          invalidateOriginCache();
        }
      }
    }

    if (!upstream) {
      return tunnelError(
        request, 502, 'TUNNEL_UNREACHABLE',
        'Không thể kết nối máy chủ EVO Laundry qua tunnel.',
      );
    }

    if (cacheEligible && edgeCache && cacheKey && isCacheableResponse(upstream)) {
      const missHeaders = new Headers(upstream.headers);
      missHeaders.set('X-EVO-Cache', 'MISS');
      const response = new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: missHeaders,
      });
      const cacheHeaders = new Headers(missHeaders);
      // Cloudflare Cache API ignores/rejects responses with Vary: Origin; origin is already part of cacheKey.
      cacheHeaders.delete('vary');
      const responseToCache = new Response(response.clone().body, {
        status: response.status,
        statusText: response.statusText,
        headers: cacheHeaders,
      });
      const putPromise = edgeCache.put(cacheKey, responseToCache).catch(() => {});
      if (ctx && typeof ctx.waitUntil === 'function') {
        ctx.waitUntil(putPromise);
      } else {
        await putPromise;
      }
      return response;
    }

    return upstream;
  },
};
