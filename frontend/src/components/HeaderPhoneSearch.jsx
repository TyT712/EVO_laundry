import { useEffect, useId, useRef, useState } from 'react';
import { PlusCircle, Search, X } from 'lucide-react';
import { api, getErrorMessage } from '../api/client';

const EMPTY_RESULTS = { orders: [], customers: [], deliveries: [] };

export function HeaderPhoneSearch({ canSearchPhone, openOrderRoute, inputRef }) {
  const searchRef = useRef(null);
  const internalInputRef = useRef(null);
  const searchInputRef = inputRef || internalInputRef;
  const listboxId = useId();
  const [activeIdx, setActiveIdx] = useState(-1);
  const [query, setQuery] = useState('');
  const [response, setResponse] = useState(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const trimmed = query.trim();
  const expanded = searchOpen && trimmed.length >= 2;
  const current = response?.query === trimmed ? response : null;
  const { orders, customers, deliveries } = current?.data ?? EMPTY_RESULTS;

  const groups = [
    {
      label: 'Đơn giặt',
      items: orders.map((o) => ({
        id: o.MaDonGiat,
        label: `${o.MaDonGiat} · ${o.TenKhachHang}`,
        detail: [o.SoDienThoaiKhach, o.TrangThaiDon].filter(Boolean).join(' · '),
        route: `/app/orders?order=${encodeURIComponent(o.MaDonGiat)}`,
      })),
    },
    {
      label: 'Khách hàng',
      items: customers.map((c) => ({
        id: c.MaKhachHang,
        label: c.HoTen,
        detail: [c.SoDienThoai, c.DiaChi].filter(Boolean).join(' · '),
        route: `/app/customers?search=${encodeURIComponent(c.SoDienThoai || c.HoTen)}`,
      })),
    },
    {
      label: 'Giao nhận',
      items: deliveries.map((d) => ({
        id: d.MaYeuCauGiaoNhan,
        label: `${d.MaYeuCauGiaoNhan} · ${d.LoaiLuot}`,
        detail: [d.TrangThaiGiaoNhan, d.DiaChiLayGiao].filter(Boolean).join(' · '),
        route: `/app/deliveries?search=${encodeURIComponent(d.MaYeuCauGiaoNhan)}`,
      })),
    },
  ];
  const results = groups.flatMap((group) => group.items);
  const createRoute = `/app/orders/new?phone=${encodeURIComponent(trimmed)}`;
  const canCreateOrder = Boolean(current?.data && !results.length && /\d/.test(trimmed) && /^[+\d\s().-]+$/.test(trimmed));

  useEffect(() => {
    if (!expanded) return undefined;
    const closeOutside = (event) => {
      if (!searchRef.current?.contains(event.target)) setSearchOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key !== 'Escape' || !searchRef.current?.contains(event.target)) return;
      event.preventDefault();
      searchInputRef.current?.focus();
      setSearchOpen(false);
    };
    document.addEventListener('mousedown', closeOutside);
    document.addEventListener('focusin', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOutside);
      document.removeEventListener('focusin', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [expanded, searchInputRef]);

  useEffect(() => {
    if (!canSearchPhone || trimmed.length < 2) return undefined;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await api.get(
          `/api/orders/global-search?q=${encodeURIComponent(trimmed)}&limit=8`,
          { signal: controller.signal }
        );
        if (!controller.signal.aborted) setResponse({ query: trimmed, data: data ?? EMPTY_RESULTS });
      } catch (err) {
        if (!controller.signal.aborted) setResponse({ query: trimmed, error: getErrorMessage(err) });
      }
    }, 280);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [canSearchPhone, trimmed]);

  useEffect(() => {
    if (expanded && activeIdx >= 0) {
      document.getElementById(`${listboxId}-opt-${activeIdx}`)?.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIdx, expanded, listboxId]);

  if (!canSearchPhone) return null;

  const choose = (route) => {
    setSearchOpen(false);
    setActiveIdx(-1);
    openOrderRoute(route);
  };

  return (
    <div ref={searchRef} className="relative min-w-0 flex-1 sm:w-64 sm:flex-initial lg:w-72">
      <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
      <input
        ref={searchInputRef}
        type="search"
        name="quickSearchPhone"
        inputMode="search"
        autoComplete="off"
        role="combobox"
        aria-expanded={expanded}
        aria-controls={expanded ? listboxId : undefined}
        aria-autocomplete="list"
        aria-activedescendant={expanded && results[activeIdx] ? `${listboxId}-opt-${activeIdx}` : undefined}
        aria-label="Tìm đơn giặt, khách hàng và giao nhận"
        value={query}
        maxLength={120}
        onChange={(e) => {
          setQuery(e.target.value);
          setActiveIdx(-1);
          setSearchOpen(true);
        }}
        onFocus={() => setSearchOpen(true)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || trimmed.length < 2) return;
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            setSearchOpen(true);
            if (!results.length) return;
            setActiveIdx((idx) => e.key === 'ArrowDown'
              ? (idx + 1) % results.length
              : (idx <= 0 ? results.length - 1 : idx - 1));
          } else if (expanded && e.key === 'Enter' && (results[activeIdx] || canCreateOrder)) {
            e.preventDefault();
            choose(results[activeIdx]?.route || createRoute);
          }
        }}
        placeholder="Tìm đơn, tên, SĐT, địa chỉ…"
        className="min-h-[40px] w-full rounded-xl border border-slate-300 bg-surface-subtle py-2 pl-8 pr-8 text-base text-ink placeholder:text-slate-500 focus:border-primary focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 sm:text-sm"
      />
      {query ? (
        <button
          type="button"
          aria-label="Xóa tìm kiếm"
          onClick={() => {
            setQuery('');
            setResponse(null);
            setActiveIdx(-1);
            searchInputRef.current?.focus();
          }}
          className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer p-1 text-slate-500 hover:text-slate-800"
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </button>
      ) : (
        <kbd aria-hidden="true" className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-500 sm:inline-flex">
          /
        </kbd>
      )}

      {expanded && (
        <div className="absolute left-0 z-50 mt-2 max-h-96 w-[min(24rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-2xl border border-border-subtle bg-white p-2 shadow-xl shadow-sky-900/10">
          <div className="flex items-center justify-between gap-2 px-2 py-1 text-xs text-slate-600">
            <span role="status">{!current ? 'Đang tìm kiếm…' : current.error || `Tìm thấy ${results.length} kết quả`}</span>
            <button type="button" onClick={() => {
              searchInputRef.current?.focus();
              setSearchOpen(false);
            }} className="min-h-9 shrink-0 rounded-lg px-2.5 font-semibold text-primary hover:bg-sky-50">
              Đóng
            </button>
          </div>
          <div id={listboxId} role="listbox" aria-label="Kết quả tìm kiếm" className="divide-y divide-slate-100">
            {groups.filter((group) => group.items.length > 0).map((group) => (
              <div key={group.label} role="group" aria-label={group.label} className="py-1">
                <p aria-hidden="true" className="px-2 py-1 text-xs font-bold text-slate-600">{group.label}</p>
                {group.items.map((item) => {
                  const index = results.indexOf(item);
                  return (
                    <button
                      key={item.id}
                      id={`${listboxId}-opt-${index}`}
                      type="button"
                      role="option"
                      aria-selected={activeIdx === index}
                      tabIndex={-1}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => choose(item.route)}
                      className={`block w-full cursor-pointer rounded-lg px-2 py-2 text-left hover:bg-sky-50 ${activeIdx === index ? 'bg-sky-100' : ''}`}
                    >
                      <span className="block truncate text-sm font-semibold text-ink">{item.label}</span>
                      {item.detail && <span className="block truncate text-xs text-slate-600">{item.detail}</span>}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          {current?.data && !results.length && (
            <div className="space-y-2.5 px-3 py-4 text-center text-sm text-slate-600">
              <p>Không có kết quả phù hợp với “{trimmed}”.</p>
              {canCreateOrder && (
                <button type="button" onClick={() => choose(createRoute)} className="evo-btn-primary min-h-9 px-3.5 py-1.5 text-xs">
                  <PlusCircle aria-hidden="true" className="h-3.5 w-3.5" />
                  Tạo đơn mới cho SĐT này
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
