import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';

const CustomerAuthContext = createContext(null);
const tokenKey = 'evo_customer_token';

export function CustomerAuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(tokenKey) || '');
  const [session, setSession] = useState(null);
  const [fetching, setFetching] = useState(() => Boolean(localStorage.getItem(tokenKey)));
  const [revision, setRevision] = useState(0);

  const saveToken = useCallback((value) => {
    if (value) localStorage.setItem(tokenKey, value);
    else localStorage.removeItem(tokenKey);
    setToken(value);
    setFetching(Boolean(value));
    if (!value) setSession(null);
  }, []);

  const refresh = useCallback(() => {
    if (token) setFetching(true);
    setRevision((value) => value + 1);
  }, [token]);

  useEffect(() => {
    if (!token) {
      setFetching(false);
      return;
    }
    const controller = new AbortController();
    setFetching(true);
    api.get('/portal/me', { headers: { Authorization: 'Bearer ' + token }, signal: controller.signal, skipCache: true })
      .then((data) => {
        if (!controller.signal.aborted) {
          setSession({ token, data, error: '' });
          setFetching(false);
        }
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (error.status === 401) {
          setFetching(false);
          saveToken('');
        } else {
          setSession((previous) => ({
            token,
            data: previous?.token === token ? previous.data : null,
            error: error.message || 'Không tải được thông tin tài khoản.',
          }));
          setFetching(false);
        }
      });
    return () => controller.abort();
  }, [token, revision, saveToken]);

  const active = token && session?.token === token ? session : null;
  const authOptions = useMemo(
    () => ({ headers: { Authorization: 'Bearer ' + token }, skipCache: true }),
    [token]
  );

  return <CustomerAuthContext.Provider value={{
    token,
    saveToken,
    refresh,
    meData: active?.data ?? null,
    error: active?.error || '',
    loading: Boolean(token && !active?.data && (fetching || !active)),
    refreshing: Boolean(token && fetching),
    authOptions,
  }}>{children}</CustomerAuthContext.Provider>;
}

export function useCustomerAuth() {
  return useContext(CustomerAuthContext);
}
