const TOKEN_KEY = 'evo_laundry_token';
const USER_KEY = 'evo_laundry_user';
const DEFAULT_GET_CACHE_TTL_MS = 30_000;

const inflightGets = new Map();
const getCache = new Map();

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

function makeCacheKey(url, token = getStoredToken()) {
  return `${token || 'anon'}::${url}`;
}

export function getCachedGet(url, maxAgeMs = Infinity) {
  const entry = getCache.get(makeCacheKey(url));
  if (!entry) return null;
  if (Date.now() - entry.timestamp > maxAgeMs) return null;
  return entry.data;
}

export function invalidateGetCache(prefix) {
  if (!prefix) {
    getCache.clear();
    return;
  }
  for (const key of getCache.keys()) {
    const idx = key.indexOf('::');
    const url = idx >= 0 ? key.slice(idx + 2) : key;
    if (url.startsWith(prefix)) {
      getCache.delete(key);
    }
  }
}

export function setStoredAuth(token, user) {
  const prevToken = getStoredToken();
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
    if (prevToken !== token) {
      invalidateGetCache();
    }
  }
  if (user) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }
}

export function clearStoredAuth() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  invalidateGetCache();
  inflightGets.clear();
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function withRefreshParam(url) {
  if (url.includes('refresh=1')) return url;
  return `${url}${url.includes('?') ? '&' : '?'}refresh=1`;
}

async function performRequest(fetchUrl, fetchOptions) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(fetchOptions.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(fetchUrl, {
    ...fetchOptions,
    headers,
  });

  let json = null;
  try {
    json = await res.json();
  } catch {
    throw new Error(
      res.ok
        ? 'Phản hồi từ máy chủ không đúng định dạng JSON.'
        : `Lỗi máy chủ (${res.status}). Vui lòng kiểm tra kết nối Backend.`
    );
  }

  if (!res.ok || !json?.success) {
    if (res.status === 401 && !fetchUrl.includes('/api/auth/login')) {
      clearStoredAuth();
      window.dispatchEvent(
        new CustomEvent('evo:unauthorized', { detail: { code: json?.code, message: json?.message } })
      );
    }
    const apiErr = new Error(json?.message || `Yêu cầu thất bại (${res.status})`);
    apiErr.status = res.status;
    apiErr.code = json?.code || null;
    apiErr.field = json?.field || null;
    throw apiErr;
  }

  return json.data;
}

export async function request(url, options = {}) {
  const {
    forceRefresh = false,
    cacheTtlMs = DEFAULT_GET_CACHE_TTL_MS,
    skipCache = false,
    ...fetchOptions
  } = options;

  const method = (fetchOptions.method || 'GET').toUpperCase();
  const token = getStoredToken();

  if (method === 'GET' && !fetchOptions.signal) {
    const cacheKey = makeCacheKey(url, token);

    if (!forceRefresh && !skipCache) {
      const cached = getCache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < cacheTtlMs) {
        return cached.data;
      }
    }

    const fetchUrl = forceRefresh ? withRefreshParam(url) : url;
    const inflightKey = makeCacheKey(fetchUrl, token);

    if (inflightGets.has(inflightKey)) {
      return inflightGets.get(inflightKey);
    }

    const promise = performRequest(fetchUrl, fetchOptions)
      .then((data) => {
        if (!skipCache) {
          getCache.set(cacheKey, {
            data,
            timestamp: Date.now(),
          });
        }
        return data;
      })
      .finally(() => {
        inflightGets.delete(inflightKey);
      });

    inflightGets.set(inflightKey, promise);
    return promise;
  }

  const data = await performRequest(url, fetchOptions);
  if (method !== 'GET') {
    invalidateGetCache();
  }
  return data;
}

export const api = {
  get: (url, options = {}) => request(url, { ...options, method: 'GET' }),
  post: (url, body, options = {}) =>
    request(url, {
      ...options,
      method: 'POST',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  patch: (url, body, options = {}) =>
    request(url, {
      ...options,
      method: 'PATCH',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  put: (url, body) =>
    request(url, {
      method: 'PUT',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  delete: (url) => request(url, { method: 'DELETE' }),
};

export default request;
