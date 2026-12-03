const TOKEN_KEY = 'evo_laundry_token';
const USER_KEY = 'evo_laundry_user';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredAuth(token, user) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  }
  if (user) {
    localStorage.setItem(USER_KEY, JSON.stringify(user));
  }
}

export function clearStoredAuth() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function request(url, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, {
    ...options,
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
    if (res.status === 401 && !url.includes('/api/auth/login')) {
      clearStoredAuth();
      window.dispatchEvent(new CustomEvent('evo:unauthorized'));
    }
    throw new Error(json?.message || `Yêu cầu thất bại (${res.status})`);
  }

  return json.data;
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
