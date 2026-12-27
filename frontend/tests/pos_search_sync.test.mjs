import test from 'node:test';
import assert from 'node:assert/strict';

import {
  POS_ORDER_TABS,
  applyLocalSearchToParams,
  applyLocalTabToParams,
  computeExternalUrlSync,
  normalizeUrlTab,
  resolveInitialTab,
} from '../src/pages/pos/posSearchSync.js';

test('resolveInitialTab prefers valid orderTab, falls back to Tất cả when ?search= is set', () => {
  assert.equal(resolveInitialTab(new URLSearchParams('')), 'Đang xử lý');
  assert.equal(resolveInitialTab(new URLSearchParams('search=0905')), 'Tất cả');
  assert.equal(
    resolveInitialTab(new URLSearchParams('search=0905&orderTab=Chờ cân Kg')),
    'Chờ cân Kg'
  );
  assert.equal(resolveInitialTab(new URLSearchParams('orderTab=INVALID')), 'Đang xử lý');
});

test('local typing, backspacing, trailing spaces, and clearing never revert user input', () => {
  let urlParams = new URLSearchParams('');
  let lastSyncedUrlSearch = urlParams.get('search') ?? '';
  let lastSyncedUrlTab = normalizeUrlTab(urlParams.get('orderTab'));
  let search = '';
  let tab = resolveInitialTab(urlParams);

  // User types "0905" and debounce flushes to URL
  search = '0905';
  const debounced1 = applyLocalSearchToParams(urlParams, search);
  assert.equal(debounced1.changed, true);
  assert.equal(debounced1.nextParams.get('search'), '0905');
  lastSyncedUrlSearch = debounced1.syncedUrlSearch;
  urlParams = debounced1.nextParams;

  // URL effect runs after our own setSearchParams -> must be a no-op (keep user's current tab!)
  const syncAfterOwnWrite = computeExternalUrlSync({
    urlSearch: urlParams.get('search'),
    urlOrderTab: urlParams.get('orderTab'),
    lastSyncedUrlSearch,
    lastSyncedUrlTab,
  });
  assert.equal(syncAfterOwnWrite.applySearch, undefined);
  assert.equal(syncAfterOwnWrite.applyTab, undefined);
  assert.equal(syncAfterOwnWrite.resetPage, false);
  assert.equal(tab, 'Đang xử lý');

  // User backspaces "0905" -> "090" BEFORE debounce fires (URL still has ?search=0905)
  // Because search is NOT in URL effect deps, URL effect does not run. Even if it did with
  // unchanged URL params, computeExternalUrlSync sees urlSearch === lastSyncedUrlSearch -> no-op!
  search = '090';
  const syncMidBackspace = computeExternalUrlSync({
    urlSearch: urlParams.get('search'),
    urlOrderTab: urlParams.get('orderTab'),
    lastSyncedUrlSearch,
    lastSyncedUrlTab,
  });
  assert.equal(syncMidBackspace.applySearch, undefined);
  assert.equal(search, '090');

  // User types trailing space "0905 " -> trimmed equals previous URL value -> no URL write needed
  const debouncedTrailingSpace = applyLocalSearchToParams(urlParams, '0905 ');
  assert.equal(debouncedTrailingSpace.changed, false);

  // User clears search box -> debounce deletes ?search= from URL
  search = '';
  const debouncedClear = applyLocalSearchToParams(urlParams, search);
  assert.equal(debouncedClear.changed, true);
  assert.equal(debouncedClear.nextParams.has('search'), false);
  lastSyncedUrlSearch = debouncedClear.syncedUrlSearch;
  urlParams = debouncedClear.nextParams;

  const syncAfterClear = computeExternalUrlSync({
    urlSearch: urlParams.get('search'),
    urlOrderTab: urlParams.get('orderTab'),
    lastSyncedUrlSearch,
    lastSyncedUrlTab,
  });
  assert.equal(syncAfterClear.applySearch, undefined);
  assert.equal(syncAfterClear.resetPage, false);
});

test('external navigation from HeaderPhoneSearch ("Xem tất cả") syncs search and switches to Tất cả', () => {
  let lastSyncedUrlSearch = '0905';
  let lastSyncedUrlTab = '';

  // HeaderPhoneSearch navigates to /app/orders?search=0912345678
  const externalParams = new URLSearchParams('search=0912345678');
  const sync = computeExternalUrlSync({
    urlSearch: externalParams.get('search'),
    urlOrderTab: externalParams.get('orderTab'),
    lastSyncedUrlSearch,
    lastSyncedUrlTab,
  });

  assert.equal(sync.applySearch, '0912345678');
  assert.equal(sync.applyTab, 'Tất cả');
  assert.equal(sync.resetPage, true);
  assert.equal(sync.nextSyncedUrlSearch, '0912345678');
  assert.equal(sync.nextSyncedUrlTab, '');
});

test('browser Back and Forward restore empty and non-empty search & tab cleanly', () => {
  // Currently at /app/orders?search=0912345678
  let lastSyncedUrlSearch = '0912345678';
  let lastSyncedUrlTab = '';

  // Browser Back to /app/orders (no search param)
  const backParams = new URLSearchParams('');
  const syncBack = computeExternalUrlSync({
    urlSearch: backParams.get('search'),
    urlOrderTab: backParams.get('orderTab'),
    lastSyncedUrlSearch,
    lastSyncedUrlTab,
  });
  assert.equal(syncBack.applySearch, '');
  assert.equal(syncBack.applyTab, undefined);
  assert.equal(syncBack.resetPage, true);
  lastSyncedUrlSearch = syncBack.nextSyncedUrlSearch;
  lastSyncedUrlTab = syncBack.nextSyncedUrlTab;

  // Browser Forward to /app/orders?search=0912345678&orderTab=Lịch sử
  const fwdParams = new URLSearchParams('search=0912345678&orderTab=Lịch sử');
  const syncFwd = computeExternalUrlSync({
    urlSearch: fwdParams.get('search'),
    urlOrderTab: fwdParams.get('orderTab'),
    lastSyncedUrlSearch,
    lastSyncedUrlTab,
    validTabs: POS_ORDER_TABS,
  });
  assert.equal(syncFwd.applySearch, '0912345678');
  assert.equal(syncFwd.applyTab, 'Lịch sử');
  assert.equal(syncFwd.resetPage, true);
});

test('local tab click updates URLSearchParams and does not trigger duplicate external sync', () => {
  const prev = new URLSearchParams('search=0905');
  const { nextParams, syncedUrlTab } = applyLocalTabToParams(prev, 'Chờ trả hàng');
  assert.equal(nextParams.get('orderTab'), 'Chờ trả hàng');
  assert.equal(nextParams.get('search'), '0905');

  const sync = computeExternalUrlSync({
    urlSearch: nextParams.get('search'),
    urlOrderTab: nextParams.get('orderTab'),
    lastSyncedUrlSearch: '0905',
    lastSyncedUrlTab: syncedUrlTab,
  });
  assert.equal(sync.applySearch, undefined);
  assert.equal(sync.applyTab, undefined);
  assert.equal(sync.resetPage, false);
});
