import { ChevronLeft, ChevronRight, Search } from 'lucide-react';

export const DEFAULT_PAGE_SIZE = 15;

export function TableSearchBar({
  value,
  onChange,
  placeholder = 'Tìm kiếm…',
  ariaLabel = 'Tìm kiếm trong danh sách',
  filteredCount,
  totalCount,
  unitLabel = 'mục',
  children = null,
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle px-4 py-3">
      <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
        <div className="relative w-full sm:w-64">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          />
          <input
            type="search"
            aria-label={ariaLabel}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="evo-input py-1.5 pl-9 text-base sm:text-xs"
          />
        </div>
        {children}
      </div>
      <span className="text-xs font-medium text-slate-500 tabular-nums">
        Hiển thị <strong className="font-bold text-ink">{filteredCount}</strong>
        {typeof totalCount === 'number' && totalCount !== filteredCount ? ` / ${totalCount}` : ''} {unitLabel}
      </span>
    </div>
  );
}

export function TablePagination({
  page,
  totalPages,
  totalItems,
  onPageChange,
  unitLabel = 'mục',
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle bg-surface-subtle/50 px-4 py-2.5 text-xs text-slate-600">
      <span className="tabular-nums">
        Trang <strong className="text-ink">{page}</strong> / {totalPages} · {totalItems} {unitLabel}
      </span>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(Math.max(1, page - 1))}
          className="evo-btn-secondary px-2.5 py-1 text-xs disabled:opacity-45"
        >
          <ChevronLeft aria-hidden="true" className="h-3.5 w-3.5" />
          Trước
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(Math.min(totalPages, page + 1))}
          className="evo-btn-secondary px-2.5 py-1 text-xs disabled:opacity-45"
        >
          Sau
          <ChevronRight aria-hidden="true" className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
