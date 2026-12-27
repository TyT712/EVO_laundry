import { useEffect, useState } from 'react';
import { Calendar, Clock } from 'lucide-react';

const pad2 = (n) => String(n).padStart(2, '0');

function splitIsoLocal(isoVal) {
  if (!isoVal || typeof isoVal !== 'string') return { dateText: '', timeText: '' };
  const m = isoVal.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
  if (!m) return { dateText: '', timeText: '' };
  const [, yyyy, mm, dd, hh, min] = m;
  return {
    dateText: `${dd}/${mm}/${yyyy}`,
    timeText: `${hh}:${min}`,
  };
}

function buildIsoLocal(dateText, timeText) {
  const dm = String(dateText || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const tm = String(timeText || '').trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!dm || !tm) return '';

  const day = Number(dm[1]);
  const month = Number(dm[2]);
  const year = Number(dm[3]);
  const hour = Number(tm[1]);
  const minute = Number(tm[2]);

  if (
    year < 2000 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59
  ) {
    return '';
  }

  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return '';
  }

  return `${year}-${pad2(month)}-${pad2(day)}T${pad2(hour)}:${pad2(minute)}`;
}

/**
 * Ô nhập ngày giờ chuẩn Việt Nam (dd/mm/yyyy + HH:mm 24h) đồng nhất trên mọi trình duyệt/locale,
 * tránh trình duyệt tiếng Anh hiển thị MM/DD/YYYY AM/PM gây đọc nhầm ngày và tháng.
 */
export default function VnDateTimeInput({
  id,
  name,
  value,
  onChange,
  required = false,
  invalid = false,
  describedBy,
  inputRef,
  compact = false,
}) {
  const initial = splitIsoLocal(value);
  const [dateText, setDateText] = useState(initial.dateText);
  const [timeText, setTimeText] = useState(initial.timeText);

  useEffect(() => {
    const next = splitIsoLocal(value);
    if (next.dateText && next.timeText) {
      setDateText(next.dateText);
      setTimeText(next.timeText);
    }
  }, [value]);

  const emitIfChanged = (nextDate, nextTime) => {
    const iso = buildIsoLocal(nextDate, nextTime);
    onChange(iso);
  };

  const handleDateChange = (e) => {
    const raw = e.target.value.replace(/[^0-9/]/g, '').slice(0, 10);
    setDateText(raw);
    emitIfChanged(raw, timeText);
  };

  const handleDateBlur = () => {
    const dm = dateText.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (dm) {
      const normalized = `${pad2(Number(dm[1]))}/${pad2(Number(dm[2]))}/${dm[3]}`;
      setDateText(normalized);
      emitIfChanged(normalized, timeText);
    }
  };

  const handleTimeChange = (e) => {
    const raw = e.target.value.replace(/[^0-9:]/g, '').slice(0, 5);
    setTimeText(raw);
    emitIfChanged(dateText, raw);
  };

  const handleTimeBlur = () => {
    const tm = timeText.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (tm) {
      const normalized = `${pad2(Number(tm[1]))}:${tm[2]}`;
      setTimeText(normalized);
      emitIfChanged(dateText, normalized);
    }
  };

  const baseInputClass = compact
    ? 'w-full rounded-lg border border-slate-300 bg-white pl-8 pr-2.5 py-1.5 text-base sm:text-xs font-semibold font-data text-ink focus:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 aria-[invalid=true]:border-danger-ink'
    : 'evo-input bg-white pl-9 pr-3 text-base sm:text-sm font-semibold font-data aria-[invalid=true]:border-danger-ink';

  return (
    <div className="grid grid-cols-12 gap-2">
      <div className="relative col-span-7">
        <Calendar
          aria-hidden="true"
          className={`pointer-events-none absolute ${compact ? 'left-2.5 h-3.5 w-3.5' : 'left-3 h-4 w-4'} top-1/2 -translate-y-1/2 text-slate-500`}
        />
        <input
          ref={inputRef}
          id={id}
          name={`${name || id}_date`}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          required={required}
          aria-required={required ? 'true' : undefined}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          aria-label="Ngày/Tháng/Năm (dd/mm/yyyy)"
          value={dateText}
          onChange={handleDateChange}
          onBlur={handleDateBlur}
          placeholder="dd/mm/yyyy"
          className={baseInputClass}
        />
      </div>
      <div className="relative col-span-5">
        <Clock
          aria-hidden="true"
          className={`pointer-events-none absolute ${compact ? 'left-2.5 h-3.5 w-3.5' : 'left-3 h-4 w-4'} top-1/2 -translate-y-1/2 text-slate-500`}
        />
        <input
          id={`${id}-time`}
          name={`${name || id}_time`}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          required={required}
          aria-required={required ? 'true' : undefined}
          aria-invalid={invalid}
          aria-label="Giờ:Phút (24h)"
          value={timeText}
          onChange={handleTimeChange}
          onBlur={handleTimeBlur}
          placeholder="HH:mm"
          className={baseInputClass}
        />
      </div>
    </div>
  );
}
