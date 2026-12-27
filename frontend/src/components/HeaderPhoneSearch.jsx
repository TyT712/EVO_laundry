import { useEffect, useId, useRef, useState } from 'react';
import { PlusCircle, Search, X } from 'lucide-react';
import { api } from '../api/client';
import { formatCurrency, getOrderStatusBadge, getPaymentStatusBadge } from '../utils/format';

export function HeaderPhoneSearch({ canSearchPhone, openOrderRoute, inputRef }) {
  const searchRef = useRef(null);
  const internalInputRef = useRef(null);
  const searchInputRef = inputRef || internalInputRef;
  const listboxId = useId();
  const [activeIdx, setActiveIdx] = useState(-1);

  const [phoneQuery, setPhoneQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchTotal, setSearchTotal] = useState(0);
  const [searching, setSearching] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  useEffect(() => {
    if (!searchOpen) return undefined;
    const onDocClick = (e) => {
      if (!searchRef.current?.contains(e.target)) {
        setSearchOpen(false);
      }
    };
    const onDocKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSearchOpen(false);
        searchInputRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onDocKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onDocKeyDown);
    };
  }, [searchOpen]);

  useEffect(() => {
    setActiveIdx(-1);
  }, [searchResults]);

  useEffect(() => {
    const trimmed = phoneQuery.trim();
    if (!canSearchPhone || trimmed.length < 3) {
      setSearchResults([]);
      setSearchTotal(0);
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.get(
          `/orders/search-phone?sdt=${encodeURIComponent(trimmed)}&limit=8`,
          { signal: controller.signal }
        );
        const items = Array.isArray(res)
          ? res.slice(0, 8)
          : Array.isArray(res?.items)
          ? res.items.slice(0, 8)
          : [];
        const total = Array.isArray(res) ? res.length : Number(res?.total ?? items.length);
        setSearchResults(items);
        setSearchTotal(total);
        setSearchOpen(true);
      } catch (err) {
        if (err?.name === 'AbortError') return;
        setSearchResults([]);
        setSearchTotal(0);
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 280);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [phoneQuery, canSearchPhone]);

  if (!canSearchPhone) return null;

  return (
    <div ref={searchRef} className="relative flex-1 min-w-0 sm:flex-initial sm:w-56 lg:w-64">
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute left-2.5 sm:left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500"
      />
      <input
        ref={searchInputRef}
        type="search"
        name="quickSearchPhone"
        inputMode="tel"
        autoComplete="off"
        role="combobox"
        aria-expanded={Boolean(searchOpen && phoneQuery.trim().length >= 3)}
        aria-controls={
          searchOpen && phoneQuery.trim().length >= 3 ? listboxId : undefined
        }
        aria-autocomplete="list"
        aria-activedescendant={
          activeIdx >= 0 ? `${listboxId}-opt-${activeIdx}` : undefined
        }
        aria-label="Tra cứu nhanh đơn giặt theo số điện thoại khách hàng"
        value={phoneQuery}
        onChange={(e) => {
          setPhoneQuery(e.target.value);
          if (!e.target.value.trim()) setSearchOpen(false);
        }}
        onFocus={() => {
          if (phoneQuery.trim().length >= 3) setSearchOpen(true);
        }}
        onKeyDown={(e) => {
          if (!searchOpen || searchResults.length === 0) {
            if (e.key === 'Escape') setSearchOpen(false);
            return;
          }
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActiveIdx((i) => (i + 1) % searchResults.length);
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActiveIdx((i) =>
              i <= 0 ? searchResults.length - 1 : i - 1
            );
          } else if (e.key === 'Enter' && activeIdx >= 0) {
            e.preventDefault();
            const chosen = searchResults[activeIdx];
            if (chosen) {
              setSearchOpen(false);
              openOrderRoute(`/app/orders?order=${encodeURIComponent(chosen.MaDonGiat)}`);
            }
          } else if (e.key === 'Escape') {
            e.preventDefault();
            setSearchOpen(false);
          }
        }}
        placeholder="Tra cứu SĐT…"
        className={`w-full min-h-[40px] rounded-xl border border-slate-300 bg-surface-subtle pl-8 sm:pl-9 ${
          phoneQuery ? 'pr-8' : 'pr-3 sm:pr-9'
        } py-2 text-base sm:text-sm text-ink placeholder:text-slate-500 focus:border-primary focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30`}
      />
      {!phoneQuery && (
        <kbd
          aria-hidden="true"
          className="hidden sm:inline-flex pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 items-center rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-500"
        >
          /
        </kbd>
      )}
      {phoneQuery && (
        <button
          type="button"
          aria-label="Xóa tìm kiếm"
          onClick={() => {
            setPhoneQuery('');
            setSearchResults([]);
            setSearchTotal(0);
            setSearchOpen(false);
            searchInputRef.current?.focus();
          }}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      )}

      {searchOpen && phoneQuery.trim().length >= 3 && (
        <div className="absolute left-0 mt-2 w-full min-w-0 sm:w-96 max-h-96 overflow-y-auto overscroll-contain rounded-2xl border border-border-subtle bg-white shadow-xl shadow-sky-900/10 z-50 p-2">
          <div className="flex items-center justify-between gap-2 px-2 py-1 text-xs font-medium text-slate-600">
            <div className="flex items-center gap-2 min-w-0">
              <span aria-live="polite">
                {searching
                  ? 'Đang tìm đơn theo SĐT…'
                  : `Tìm thấy ${searchTotal} đơn`}
              </span>

            </div>
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              className="min-h-[36px] px-2.5 py-1 rounded-lg text-primary font-semibold hover:bg-sky-50 hover:underline cursor-pointer shrink-0"
            >
              Đóng
            </button>
          </div>
          {!searching && searchResults.length === 0 && (
            <div className="px-3 py-4 text-center space-y-2.5">
              <p className="text-sm text-slate-600">
                Không có đơn nào khớp với SĐT &ldquo;{phoneQuery}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => {
                  const cleanedPhone = phoneQuery.trim();
                  setSearchOpen(false);
                  openOrderRoute(`/app/orders/new?phone=${encodeURIComponent(cleanedPhone)}`);
                }}
                className="evo-btn-primary min-h-[36px] px-3.5 py-1.5 text-xs"
              >
                <PlusCircle aria-hidden="true" className="h-3.5 w-3.5" />
                Tạo đơn mới cho SĐT này
              </button>
            </div>
          )}
          <div
            id={listboxId}
            role="listbox"
            aria-label="Kết quả tìm kiếm đơn theo SĐT"
            className="divide-y divide-slate-100"
          >
            {searchResults.map((order, idx) => (
              <button
                key={order.MaDonGiat}
                id={`${listboxId}-opt-${idx}`}
                role="option"
                aria-selected={idx === activeIdx}
                type="button"
                onMouseEnter={() => setActiveIdx(idx)}
                onClick={() => {
                  setSearchOpen(false);
                  openOrderRoute(`/app/orders?order=${encodeURIComponent(order.MaDonGiat)}`);
                }}
                className={`w-full text-left px-3 py-2.5 rounded-xl transition-colors cursor-pointer ${
                  idx === activeIdx
                    ? 'bg-sky-50 ring-1 ring-inset ring-primary/40'
                    : 'hover:bg-sky-50/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <span className="min-w-0 truncate font-bold text-sm text-primary font-data">
                    {order.MaDonGiat}
                  </span>
                  <span className="shrink-0 font-semibold text-sm text-ink font-data">
                    {formatCurrency(order.TongTienThanhToan)}
                  </span>
                </div>
                <p className="mt-0.5 min-w-0 truncate text-xs text-slate-600" title={`${order.TenKhachHang} • ${order.SoDienThoaiKhach || 'Khách vãng lai'}`}>
                  {order.TenKhachHang} • {order.SoDienThoaiKhach || 'Khách vãng lai'}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${getOrderStatusBadge(
                      order.TrangThaiDon
                    )}`}
                  >
                    {order.TrangThaiDon}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${getPaymentStatusBadge(
                      order.TrangThaiThanhToan
                    )}`}
                  >
                    {order.TrangThaiThanhToan}
                  </span>
                </div>
              </button>
            ))}
          </div>
          {!searching && searchTotal > searchResults.length && (
            <div className="mt-1.5 border-t border-border-soft pt-1.5">
              <button
                type="button"
                onClick={() => {
                  const trimmed = phoneQuery.trim();
                  setSearchOpen(false);
                  openOrderRoute(`/app/orders?search=${encodeURIComponent(trimmed)}`);
                }}
                className="w-full rounded-xl px-3 py-2 text-center text-xs font-semibold text-primary hover:bg-sky-50 cursor-pointer"
              >
                +{searchTotal - searchResults.length} đơn khác — Xem tất cả trong Đơn giặt
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
