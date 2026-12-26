import { API_BASE_URL, APP_TARGET } from '../config/appTarget.js';

const TOKEN_KEY = 'evo_laundry_token';
const USER_KEY = 'evo_laundry_user';
const DEFAULT_GET_CACHE_TTL_MS = 60_000;
const SHORT_GET_CACHE_TTL_MS = 10_000;
const TRACK_GET_CACHE_TTL_MS = 5_000;
const ANALYTICS_GET_CACHE_TTL_MS = 300_000;

const inflightGets = new Map();
const getCache = new Map();
let cacheEpoch = 0;

function createAbortError() {
  return new DOMException('The operation was aborted.', 'AbortError');
}

function raceWithSignal(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) {
    return Promise.reject(createAbortError());
  }

  let onAbort;
  const abortPromise = new Promise((_, reject) => {
    onAbort = () => reject(createAbortError());
    signal.addEventListener('abort', onAbort, { once: true });
  });

  return Promise.race([promise, abortPromise]).finally(() => {
    signal.removeEventListener('abort', onAbort);
  });
}

function hasHeader(headers, targetName) {
  if (!headers) return false;
  const lower = targetName.toLowerCase();
  return Object.keys(headers).some((key) => key.toLowerCase() === lower);
}

function getHeaderValue(headers, targetName) {
  if (!headers) return undefined;
  const lower = targetName.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lower) return value;
  }
  return undefined;
}

export function getStoredToken() {
  if (APP_TARGET === 'customer' || typeof localStorage === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}

function makeCacheKey(url, token = getStoredToken(), includeEnvelope = false) {
  const base = `${token || 'anon'}::${url}`;
  return includeEnvelope ? `env::${base}` : base;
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
    const raw = key.startsWith('env::') ? key.slice(5) : key;
    const idx = raw.indexOf('::');
    const url = idx >= 0 ? raw.slice(idx + 2) : raw;
    if (url.startsWith(normalizedPrefix)) {
      getCache.delete(key);
    }
  }
}

export function setStoredAuth(token, user) {
  const prevToken = getStoredToken();
  if (token && typeof localStorage !== 'undefined') {
    localStorage.setItem(TOKEN_KEY, token);
    if (prevToken !== token) {
      invalidateGetCache();
    }
  }
  if (user && typeof localStorage !== 'undefined') {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }
}

export function clearStoredAuth() {
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }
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

function resolveDefaultCacheTtlMs(url) {
  const pathname = apiPathname(url);
  if (/\/api\/portal\/track(?:\/|$)/.test(pathname)) {
    return TRACK_GET_CACHE_TTL_MS;
  }
  if (/\/api\/portal\/(?:flash-promos|promos)(?:\/|$)/.test(pathname)) {
    return SHORT_GET_CACHE_TTL_MS;
  }
  if (/\/api\/(?:admin\/(?:dashboard|reports\/daily)|finance\/pnl)(?:\/|$)/.test(pathname)) {
    return ANALYTICS_GET_CACHE_TTL_MS;
  }
  return DEFAULT_GET_CACHE_TTL_MS;
}

export function peekGetCache(url, options = {}) {
  const {
    forceRefresh = false,
    cacheTtlMs,
    skipCache = false,
    params = null,
    includeEnvelope = false,
    headers,
  } = options;

  if (!url || forceRefresh || skipCache) {
    return { hit: false, data: undefined };
  }

  const resolvedUrl = normalizeApiUrl(url, params);
  const isPortalUrl = isPortalRequest(resolvedUrl);
  const token =
    getHeaderValue(headers, 'authorization') ||
    (isPortalUrl ? null : getStoredToken());
  const cacheKey = makeCacheKey(resolvedUrl, token, includeEnvelope);
  const cached = getCache.get(cacheKey);
  const effectiveCacheTtlMs =
    cacheTtlMs !== undefined ? cacheTtlMs : resolveDefaultCacheTtlMs(resolvedUrl);

  if (cached && Date.now() - cached.timestamp < effectiveCacheTtlMs) {
    return { hit: true, data: cached.data };
  }
  return { hit: false, data: undefined };
}

export function peekGetCacheData(url, options = {}) {
  const { hit, data } = peekGetCache(url, options);
  return hit ? data : undefined;
}

export function getErrorMessage(err) {
  if (!err) return 'Đã có lỗi xảy ra.';
  return err?.message || 'Đã có lỗi xảy ra.';
}

async function performRequest(fetchUrl, fetchOptions, includeEnvelope = false) {
  const method = (fetchOptions.method || 'GET').toUpperCase();
  const isPortalUrl = isPortalRequest(fetchUrl);
  const token = isPortalUrl ? null : getStoredToken();
  const headers = {
    ...(fetchOptions.headers || {}),
  };

  if (method === 'GET' || method === 'HEAD') {
    for (const key of Object.keys(headers)) {
      if (key.toLowerCase() === 'content-type') {
        delete headers[key];
      }
    }
  } else if (
    fetchOptions.body !== undefined &&
    !(typeof FormData !== 'undefined' && fetchOptions.body instanceof FormData) &&
    !hasHeader(headers, 'content-type')
  ) {
    headers['Content-Type'] = 'application/json';
  }

  if (token && !hasHeader(headers, 'authorization')) {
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
      APP_TARGET !== 'customer' &&
      res.status === 401 &&
      !/\/api\/auth\/login\/?$/.test(apiPathname(fetchUrl)) &&
      !isPortalUrl
    ) {
      clearStoredAuth();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('evo:unauthorized', { detail: { code: json?.code, message: json?.message } })
        );
      }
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
    cacheTtlMs,
    skipCache = false,
    params = null,
    includeEnvelope = false,
    ...fetchOptions
  } = options;

  const resolvedUrl = normalizeApiUrl(url, params);
  const method = (fetchOptions.method || 'GET').toUpperCase();
  const isPortalUrl = isPortalRequest(resolvedUrl);
  const token =
    getHeaderValue(fetchOptions.headers, 'authorization') ||
    (isPortalUrl ? null : getStoredToken());
  const refreshUrl = method === 'GET' ? withRefreshParam(resolvedUrl) : resolvedUrl;
  const fetchUrl = method === 'GET' && forceRefresh ? refreshUrl : resolvedUrl;
  const effectiveCacheTtlMs =
    cacheTtlMs !== undefined ? cacheTtlMs : resolveDefaultCacheTtlMs(resolvedUrl);

  if (method === 'GET') {
    const { signal, ...sharedFetchOptions } = fetchOptions;
    if (signal?.aborted) {
      return Promise.reject(createAbortError());
    }

    const cacheKey = makeCacheKey(resolvedUrl, token, includeEnvelope);

    if (!forceRefresh && !skipCache) {
      const cached = getCache.get(cacheKey);
      if (cached && Date.now() - cached.timestamp < effectiveCacheTtlMs) {
        return raceWithSignal(Promise.resolve(cached.data), signal);
      }
    }

    const refreshInflightKey = makeCacheKey(refreshUrl, token, includeEnvelope);
    const inflightKey = makeCacheKey(fetchUrl, token, includeEnvelope);

    // Nếu đã có cùng request forceRefresh đang bay, GET thường cũng dùng chung để tránh bắn đúp
    if (!forceRefresh && inflightGets.has(refreshInflightKey)) {
      return raceWithSignal(inflightGets.get(refreshInflightKey), signal);
    }
    if (inflightGets.has(inflightKey)) {
      return raceWithSignal(inflightGets.get(inflightKey), signal);
    }

    const startEpoch = cacheEpoch;
    const promise = performRequest(fetchUrl, sharedFetchOptions, includeEnvelope)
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
    return raceWithSignal(promise, signal);
  }

  const data = await performRequest(fetchUrl, fetchOptions, includeEnvelope);
  if (method !== 'GET' && method !== 'HEAD') {
    invalidateGetCache();
    if (!isPortalUrl && typeof window !== 'undefined') {
      window.dispatchEvent(new Event('evo:data-changed'));
    }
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
