export const POS_ORDER_TABS = ['Đang xử lý', 'Chờ cân Kg', 'Chờ trả hàng', 'Lịch sử', 'Tất cả'];

export function resolveInitialTab(searchParams, validTabs = POS_ORDER_TABS) {
  const paramTab = searchParams.get('orderTab');
  if (paramTab && validTabs.includes(paramTab)) return paramTab;
  if (searchParams.get('search')) return 'Tất cả';
  return 'Đang xử lý';
}

export function normalizeUrlTab(urlOrderTab, validTabs = POS_ORDER_TABS) {
  return urlOrderTab && validTabs.includes(urlOrderTab) ? urlOrderTab : '';
}

/**
 * Computes state updates triggered ONLY by external URL changes (e.g., HeaderPhoneSearch
 * navigation or browser Back/Forward). Local keystrokes never trigger a revert because
 * callers only invoke this when `searchParams` changes, comparing against the last URL
 * values synced by either local debounced writes or prior external syncs.
 */
export function computeExternalUrlSync({
  urlSearch,
  urlOrderTab,
  lastSyncedUrlSearch = '',
  lastSyncedUrlTab = '',
  validTabs = POS_ORDER_TABS,
}) {
  const normalizedUrlSearch = urlSearch ?? '';
  const normalizedUrlTab = normalizeUrlTab(urlOrderTab, validTabs);

  const searchChanged = normalizedUrlSearch !== lastSyncedUrlSearch;
  const tabChanged = normalizedUrlTab !== lastSyncedUrlTab;

  let applyTab;
  if (tabChanged && normalizedUrlTab) {
    applyTab = normalizedUrlTab;
  } else if (searchChanged && normalizedUrlSearch && !normalizedUrlTab) {
    applyTab = 'Tất cả';
  }

  return {
    nextSyncedUrlSearch: normalizedUrlSearch,
    nextSyncedUrlTab: normalizedUrlTab,
    applySearch: searchChanged ? normalizedUrlSearch : undefined,
    applyTab,
    resetPage: Boolean(searchChanged || (tabChanged && normalizedUrlTab)),
  };
}

/**
 * Applies a debounced local search value to URLSearchParams without mutating `prevParams`.
 */
export function applyLocalSearchToParams(prevParams, searchValue) {
  const trimmed = String(searchValue ?? '').trim();
  const prevValue = prevParams.get('search') ?? '';
  const next = new URLSearchParams(prevParams);
  if (trimmed) next.set('search', trimmed);
  else next.delete('search');
  return {
    nextParams: next,
    syncedUrlSearch: trimmed,
    changed: prevValue !== trimmed,
  };
}

/**
 * Applies a local tab selection to URLSearchParams without mutating `prevParams`.
 */
export function applyLocalTabToParams(prevParams, nextTab) {
  const next = new URLSearchParams(prevParams);
  next.set('orderTab', nextTab);
  return {
    nextParams: next,
    syncedUrlTab: nextTab,
  };
}
