const ORIGIN_KEY = 'ORIGIN_URL';
const encoder = new TextEncoder();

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

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'GET' && url.pathname === '/__proxy-health') {
      const origin = await env.TUNNEL_KV.get(ORIGIN_KEY);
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
      return Response.json({ success: true, data: { origin } });
    }

    if (url.pathname !== '/api' && !url.pathname.startsWith('/api/')) {
      return jsonError(404, 'ROUTE_NOT_FOUND', 'Không tìm thấy đường dẫn.');
    }

    const origin = await env.TUNNEL_KV.get(ORIGIN_KEY);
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

    try {
      const upstream = await fetch(`${origin}${url.pathname}${url.search}`, {
        method: request.method,
        headers,
        body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
        redirect: 'manual',
        duplex: 'half',
      });
      // Cloudflare Tunnel can return an HTTP error instead of rejecting fetch().
      const tunnelUnavailable = upstream.status === 530 ||
        (upstream.status === 502 && !upstream.headers.get('content-type')?.includes('application/json'));
      if (!tunnelUnavailable) return upstream;
    } catch {
      // Return the same public error for connection failures and tunnel errors.
    }
    return tunnelError(
      request, 502, 'TUNNEL_UNREACHABLE',
      'Không thể kết nối máy chủ EVO Laundry qua tunnel.',
    );
  },
};
