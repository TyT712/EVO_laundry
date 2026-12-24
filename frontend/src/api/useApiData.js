import { useEffect, useState } from 'react';
import { api } from './client';

export function useApiData(url, revision = 0, includeEnvelope = false) {
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    api.get(url, { signal: controller.signal, forceRefresh: revision > 0, includeEnvelope })
      .then((data) => setResult({ url, revision, data }))
      .catch((error) => {
        if (!controller.signal.aborted) setResult({ url, revision, error: error.message });
      });
    return () => controller.abort();
  }, [url, revision, includeEnvelope]);
  return result?.url === url && result?.revision === revision ? result : { loading: Boolean(url) };
}
