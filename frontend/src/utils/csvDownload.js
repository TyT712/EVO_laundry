import { API_BASE_URL } from '../config/appTarget.js';

function buildApiUrl(apiPath) {
  const raw = String(apiPath || '');
  if (/^https?:\/\//i.test(raw)) return raw;
  const path = raw.startsWith('/') ? raw : `/${raw}`;
  const base = String(API_BASE_URL || '').replace(/\/+$/, '');
  const normalizedPath = /^\/api(?:[/?#]|$)/.test(path) ? path : `/api${path}`;
  return `${base}${normalizedPath}`;
}

function resolveToken(explicitToken) {
  if (explicitToken) return explicitToken;
  if (typeof localStorage === 'undefined') return null;
  return (
    localStorage.getItem('evo_token') ||
    localStorage.getItem('evo_laundry_token') ||
    null
  );
}

function resolveFilename(res, fallbackFilename) {
  const disposition = res.headers.get('content-disposition') || '';
  const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].replace(/["']/g, ''));
    } catch {
      // Fall through to plain filename or fallback.
    }
  }
  const plainMatch = disposition.match(/filename="?([^";]+)"?/i);
  if (plainMatch?.[1]) return plainMatch[1].trim();
  return fallbackFilename || 'export.csv';
}

export async function downloadCsvEndpoint(apiPath, fallbackFilename, { token } = {}) {
  const url = buildApiUrl(apiPath);
  const authToken = resolveToken(token);
  const headers = {};
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const res = await fetch(url, {
    method: 'GET',
    headers,
  });

  if (!res.ok) {
    let message = `Không thể tải tệp CSV (${res.status}).`;
    try {
      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const json = await res.json();
        if (json?.message) message = json.message;
      } else {
        const text = await res.text();
        if (text && text.length < 240) message = text;
      }
    } catch {
      // Keep default error message.
    }
    const error = new Error(message);
    error.status = res.status;
    throw error;
  }

  const blob = await res.blob();
  const filename = resolveFilename(res, fallbackFilename);
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  return filename;
}
