import { API_BASE_URL, APP_TARGET } from '../config/appTarget.js';

const TOKEN_KEY = 'evo_laundry_token';
const USER_KEY = 'evo_laundry_user';
const DEFAULT_GET_CACHE_TTL_MS = 30_000;

const inflightGets = new Map();
const getCache = new Map();
let cacheEpoch = 0;

export function getStoredToken() {
  if (APP_TARGET === 'customer') return null;
  return localStorage.getItem(TOKEN_KEY);
}

function makeCacheKey(url, token = getStoredToken()) {
  return `${token || 'anon'}::${url}`;
}

export function invalidateGetCache(prefix) {
  cacheEpoch += 1;
  if (!prefix) {
    getCache.clear();
    inflightGets.clear();
    return;
  }
  const normalizedPrefix = normalizeApiUrl(prefix);
  for (const key of getCache.keys()) {
    const idx = key.indexOf('::');
    const url = idx >= 0 ? key.slice(idx + 2) : key;
    if (url.startsWith(normalizedPrefix)) {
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

function normalizeApiUrl(url, params) {
  let out = url;
  if (!/^https?:\/\//i.test(url)) {
    const path = url.startsWith('/') ? url : `/${url}`;
    out = `${API_BASE_URL}${/^\/api(?:[/?#]|$)/.test(path) ? path : `/api${path}`}`;
  }
  if (params && typeof params === 'object') {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') {
        qs.set(k, String(v));
      }
    }
    const qsStr = qs.toString();
    if (qsStr) {
      out += `${out.includes('?') ? '&' : '?'}${qsStr}`;
    }
  }
  return out;
}

function apiPathname(url) {
  const origin = typeof window !== 'undefined' && window.location?.origin
    ? window.location.origin
    : 'http://localhost';
  return new URL(url, origin).pathname;
}

function isPortalRequest(url) {
  return /\/api\/portal(?:\/|$)/.test(apiPathname(url));
}

export function getErrorMessage(err) {
  if (!err) return 'Đã có lỗi xảy ra.';
  return err?.message || 'Đã có lỗi xảy ra.';
}

async function performRequest(fetchUrl, fetchOptions, includeEnvelope = false) {
  const isPortalUrl = isPortalRequest(fetchUrl);
  const token = isPortalUrl ? null : getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(fetchOptions.headers || {}),
  };

  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(fetchUrl, {
    ...fetchOptions,
    headers,
  });

  if (res.status === 204) return null;

  let json = null;
  try {
    json = await res.json();
  } catch (err) {
    if (err?.name === 'AbortError' || fetchOptions.signal?.aborted) {
      throw err;
    }
    throw new Error(
      res.ok
        ? 'Phản hồi từ máy chủ không đúng định dạng JSON.'
        : `Lỗi máy chủ (${res.status}). Vui lòng kiểm tra kết nối Backend.`
    );
  }

  if (!res.ok || !json?.success) {
    if (
      import.meta.env.VITE_APP_TARGET !== 'customer' &&
      res.status === 401 &&
      !/\/api\/auth\/login\/?$/.test(apiPathname(fetchUrl)) &&
      !isPortalUrl
    ) {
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

  return includeEnvelope ? json : json.data;
}

export async function request(url, options = {}) {
  const {
    forceRefresh = false,
    cacheTtlMs = DEFAULT_GET_CACHE_TTL_MS,
    skipCache = false,
    params = null,
    includeEnvelope = false,
    ...fetchOptions
  } = options;

  const resolvedUrl = normalizeApiUrl(url, params);
  const method = (fetchOptions.method || 'GET').toUpperCase();
  const isPortalUrl = isPortalRequest(resolvedUrl);
  const token = fetchOptions.headers?.Authorization || (isPortalUrl ? null : getStoredToken());
  const refreshUrl = method === 'GET' ? withRefreshParam(resolvedUrl) : resolvedUrl;
  const fetchUrl = method === 'GET' && forceRefresh ? refreshUrl : resolvedUrl;

  if (method === 'GET' && !fetchOptions.signal && !includeEnvelope) {
    const cacheKey = makeCacheKey(resolvedUrl, token);

    if (!forceRefresh && !skipCache) {
      const cached = getCache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < cacheTtlMs) {
        return cached.data;
      }
    }

    const refreshInflightKey = makeCacheKey(refreshUrl, token);
    const inflightKey = makeCacheKey(fetchUrl, token);

    // Nếu đã có cùng request forceRefresh đang bay, GET thường cũng dùng chung để tránh bắn đúp
    if (!forceRefresh && inflightGets.has(refreshInflightKey)) {
      return inflightGets.get(refreshInflightKey);
    }
    if (inflightGets.has(inflightKey)) {
      return inflightGets.get(inflightKey);
    }

    const startEpoch = cacheEpoch;
    const promise = performRequest(fetchUrl, fetchOptions)
      .then((data) => {
        if (!skipCache && startEpoch === cacheEpoch) {
          getCache.set(cacheKey, {
            data,
            timestamp: Date.now(),
          });
        }
        return data;
      })
      .finally(() => {
        if (inflightGets.get(inflightKey) === promise) {
          inflightGets.delete(inflightKey);
        }
      });

    inflightGets.set(inflightKey, promise);
    return promise;
  }

  const data = await performRequest(fetchUrl, fetchOptions, includeEnvelope);
  if (method !== 'GET') {
    invalidateGetCache();
    if (!isPortalUrl) window.dispatchEvent(new Event('evo:data-changed'));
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
  put: (url, body, options = {}) =>
    request(url, {
      ...options,
      method: 'PUT',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    }),
  delete: (url, options = {}) => request(url, { ...options, method: 'DELETE' }),
};
