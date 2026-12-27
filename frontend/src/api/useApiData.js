import { useEffect, useState } from 'react';
import { api, peekGetCache } from './client.js';

function getInitialCachedResult(url, revision, includeEnvelope) {
  if (!url || revision > 0) return null;
  const cached = peekGetCache(url, { includeEnvelope });
  return cached.hit
    ? { url, revision, includeEnvelope, data: cached.data }
    : null;
}

export function useApiData(url, revision = 0, includeEnvelope = false) {
  const [result, setResult] = useState(() =>
    getInitialCachedResult(url, revision, includeEnvelope)
  );

  useEffect(() => {
    if (!url) return undefined;
    const controller = new AbortController();

    api
      .get(url, {
        signal: controller.signal,
        forceRefresh: revision > 0,
        includeEnvelope,
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setResult((prev) =>
          prev &&
          prev.url === url &&
          prev.revision === revision &&
          prev.includeEnvelope === includeEnvelope &&
          !prev.error &&
          Object.is(prev.data, data)
            ? prev
            : { url, revision, includeEnvelope, data }
        );
      })
      .catch((error) => {
        if (controller.signal.aborted || error?.name === 'AbortError') return;
        setResult({
          url,
          revision,
          includeEnvelope,
          error: error?.message || 'Đã có lỗi xảy ra.',
        });
      });

    return () => controller.abort();
  }, [url, revision, includeEnvelope]);

  if (
    result &&
    result.url === url &&
    result.revision === revision &&
    result.includeEnvelope === includeEnvelope
  ) {
    return result;
  }

  const cachedResult = getInitialCachedResult(url, revision, includeEnvelope);
  if (cachedResult) {
    return cachedResult;
  }

  return { loading: Boolean(url) };
}
