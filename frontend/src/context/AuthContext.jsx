import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  api,
  clearStoredAuth,
  getStoredToken,
  getStoredUser,
  setStoredAuth,
} from '../api/client';

const AuthContext = createContext(null);

export function getDefaultRouteByRole(vaiTro) {
  switch (vaiTro) {
    case 'Chủ tiệm':
      return '/owner';
    case 'Nhân viên tại quầy':
      return '/pos';
    case 'Nhân viên giao hàng':
      return '/shipper';
    default:
      return '/login';
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getStoredUser());
  const [loading, setLoading] = useState(() => Boolean(getStoredToken()) && !getStoredUser());

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    api
      .get('/api/auth/me', { skipCache: true })
      .then((data) => {
        const profile = data?.user || data;
        if (!cancelled && profile) {
          setUser(profile);
          setStoredAuth(token, profile);
        }
      })
      .catch(() => {
        if (!cancelled) {
          clearStoredAuth();
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => {
      setUser(null);
    };
    window.addEventListener('evo:unauthorized', handleUnauthorized);
    return () => window.removeEventListener('evo:unauthorized', handleUnauthorized);
  }, []);

  const login = useCallback(async (tenDangNhap, matKhau) => {
    const data = await api.post('/api/auth/login', { tenDangNhap, matKhau });
    const token = data?.token || data?.accessToken;
    const profile = data?.user || data;
    setStoredAuth(token, profile);
    setUser(profile);
    return profile;
  }, []);

  const logout = useCallback(() => {
    clearStoredAuth();
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
