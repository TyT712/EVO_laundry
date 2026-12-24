import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../api/client';

const CustomerAuthContext = createContext(null);
const tokenKey = 'evo_customer_token';

export function CustomerAuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem(tokenKey) || '');
  const [session, setSession] = useState(null);
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  const saveToken = useCallback((value) => {
    if (value) localStorage.setItem(tokenKey, value);
    else localStorage.removeItem(tokenKey);
    setToken(value);
  }, []);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    api.get('/portal/me', { headers: { Authorization: 'Bearer ' + token }, signal: controller.signal, skipCache: true })
      .then((data) => { if (!controller.signal.aborted) setSession({ token, data }); })
      .catch((error) => {
        if (controller.signal.aborted) return;
        if (error.status === 401) saveToken('');
        else setSession((previous) => ({ token, data: previous?.token === token ? previous.data : null, error: error.message }));
      });
    return () => controller.abort();
  }, [token, revision, saveToken]);

  const active = token && session?.token === token ? session : null;
  return <CustomerAuthContext.Provider value={{
    token, saveToken, refresh, meData: active?.data, error: active?.error, loading: Boolean(token && !active),
    authOptions: { headers: { Authorization: 'Bearer ' + token }, skipCache: true },
  }}>{children}</CustomerAuthContext.Provider>;
}

export function useCustomerAuth() {
  return useContext(CustomerAuthContext);
}
