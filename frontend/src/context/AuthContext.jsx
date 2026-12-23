import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  api,
  clearStoredAuth,
  getStoredToken,
  getStoredUser,
  setStoredAuth,
} from '../api/client';
import { APP_TARGET, isRoleAllowedForTarget } from '../config/appTarget';

const AuthContext = createContext(null);
const IS_STANDALONE_STAFF = APP_TARGET !== 'all' && APP_TARGET !== 'customer';

export function getDefaultRouteByRole(vaiTro) {
  if (IS_STANDALONE_STAFF) return '/';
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
  const [user, setUser] = useState(() => APP_TARGET === 'all' ? getStoredUser() : null);
  const [loading, setLoading] = useState(
    () => APP_TARGET !== 'customer' && Boolean(getStoredToken()) && (IS_STANDALONE_STAFF || !getStoredUser())
  );

  useEffect(() => {
    if (APP_TARGET === 'customer') return;
    const token = getStoredToken();
    const storedUser = getStoredUser();
    if (IS_STANDALONE_STAFF && (!token || (storedUser && !isRoleAllowedForTarget(storedUser.VaiTro)))) {
      clearStoredAuth();
      setLoading(false);
      return;
    }
    if (!token) {
      setLoading(false);
      return;
    }

    let cancelled = false;
    api
      .get('/api/auth/me', { skipCache: true })
      .then((data) => {
        const profile = data?.user || data;
        if (cancelled || getStoredToken() !== token) return;
        if (IS_STANDALONE_STAFF && !isRoleAllowedForTarget(profile?.VaiTro)) {
          clearStoredAuth();
          setUser(null);
        } else if (profile) {
          setUser(profile);
          setStoredAuth(token, profile);
        }
      })
      .catch(() => {
        if (!cancelled && getStoredToken() === token) {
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
    if (IS_STANDALONE_STAFF && !isRoleAllowedForTarget(profile?.VaiTro)) return profile;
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
