const OPEN_TRIP_STATUSES = new Set([
  'Chờ điều phối',
  'Đã nhận lượt',
  'Đang thực hiện',
  'Đã lấy đồ',
]);

const TIME_SLOT_ORDER = new Map([
  ['Ca Sáng (07–12h)', 0],
  ['Ca Chiều (12–17h)', 1],
  ['Ca Tối (17–22h)', 2],
  ['Ngoài giờ / Khác', 3],
]);

function normalizeText(value) {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

const AREA_RULES = [
  {
    area: 'Phú Hội – Lê Lợi',
    keywords: ['phu hoi', 'le loi', 'vo thi sau', 'nguyen thai hoc', 'ha noi'],
  },
  {
    area: 'An Cựu – Hùng Vương',
    keywords: ['an cuu', 'hung vuong', 'nguyen gia thieu', 'phan dinh phung'],
  },
  {
    area: 'Đống Đa – Nguyễn Huệ',
    keywords: ['dong da', 'nguyen hue', 'ly thuong kiet', 'hai ba trung'],
  },
  {
    area: 'Xuân Phú – Bà Triệu',
    keywords: ['xuan phu', 'ba trieu'],
  },
  {
    area: 'Trường An – KTX Trường Bia',
    keywords: ['truong an', 'truong bia', 'ktx truong bia', 'ton duc thang'],
  },
  {
    area: 'Bờ Bắc – Nội Thành',
    keywords: [
      'bo bac',
      'noi thanh',
      'thuan thanh',
      'thuan hoa',
      'tran cao van',
      'dinh tien hoang',
      'nguyen trai',
      'mai thuc loan',
      'ngo quyen',
    ],
  },
].map((rule) => ({
  ...rule,
  normalizedKeywords: rule.keywords.map(normalizeText),
}));

export function classifyHueArea(address) {
  const text = normalizeText(address);
  if (!text) return 'Khu vực khác TP. Huế';
  for (const rule of AREA_RULES) {
    if (rule.normalizedKeywords.some((keyword) => text.includes(keyword))) {
      return rule.area;
    }
  }
  return 'Khu vực khác TP. Huế';
}

function getHueHour(date) {
  try {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      hourCycle: 'h23',
    });
    const hourPart = formatter.formatToParts(date).find((part) => part.type === 'hour');
    const hour = Number(hourPart?.value);
    if (Number.isFinite(hour)) return hour;
  } catch {
    // Fallback to local time below when Intl time zone data is unavailable.
  }
  return date.getHours();
}

export function classifyTimeSlot(isoDate) {
  if (!isoDate) return 'Ngoài giờ / Khác';
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return 'Ngoài giờ / Khác';
  const hour = getHueHour(date);
  if (hour >= 7 && hour < 12) return 'Ca Sáng (07–12h)';
  if (hour >= 12 && hour < 17) return 'Ca Chiều (12–17h)';
  if (hour >= 17 && hour < 22) return 'Ca Tối (17–22h)';
  return 'Ngoài giờ / Khác';
}

function getTimestamp(value) {
  if (!value) return null;
  const time = new Date(value).getTime();
  return Number.isFinite(time) ? time : null;
}

export function detectScheduleConflicts(deliveries, bufferMinutes = 30) {
  const conflicts = new Set();
  const list = Array.isArray(deliveries) ? deliveries : [];
  const bufferMs = Math.max(0, Number(bufferMinutes) || 0) * 60 * 1000;

  const openTrips = list
    .map((item) => ({
      id: item?.MaYeuCauGiaoNhan,
      shipper: item?.MaNhanVienGiaoHang,
      status: item?.TrangThaiGiaoNhan,
      time: getTimestamp(item?.ThoiGianHen ?? item?.ThoiDiemTao),
    }))
    .filter(
      (trip) =>
        trip.id &&
        trip.shipper &&
        OPEN_TRIP_STATUSES.has(trip.status) &&
        trip.time !== null
    );

  for (let i = 0; i < openTrips.length; i += 1) {
    for (let j = i + 1; j < openTrips.length; j += 1) {
      const first = openTrips[i];
      const second = openTrips[j];
      if (first.id === second.id) continue;
      if (first.shipper !== second.shipper) continue;
      if (Math.abs(first.time - second.time) <= bufferMs) {
        conflicts.add(first.id);
        conflicts.add(second.id);
      }
    }
  }

  return conflicts;
}

export function groupDeliveriesByRoute(deliveries) {
  const list = Array.isArray(deliveries) ? deliveries : [];
  const conflictSet = detectScheduleConflicts(list);
  const groups = new Map();

  for (const item of list) {
    if (!item) continue;
    const area = classifyHueArea(item.DiaChiLayGiao || item.KhuVuc || '');
    const timeSlot = classifyTimeSlot(item.ThoiGianHen ?? item.ThoiDiemTao);
    const key = `${area}::${timeSlot}`;
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        timeSlot,
        area,
        items: [],
        earliestTime: null,
      });
    }
    const group = groups.get(key);
    group.items.push(item);
    const time = getTimestamp(item.ThoiGianHen ?? item.ThoiDiemTao);
    if (time !== null && (group.earliestTime === null || time < group.earliestTime)) {
      group.earliestTime = time;
    }
  }

  const result = Array.from(groups.values()).map((group) => {
    group.items.sort((a, b) => {
      const timeA = getTimestamp(a.ThoiGianHen ?? a.ThoiDiemTao);
      const timeB = getTimestamp(b.ThoiGianHen ?? b.ThoiDiemTao);
      if (timeA === null && timeB === null) return 0;
      if (timeA === null) return 1;
      if (timeB === null) return -1;
      return timeA - timeB;
    });
    const conflictIds = group.items
      .filter((item) => conflictSet.has(item.MaYeuCauGiaoNhan))
      .map((item) => item.MaYeuCauGiaoNhan);
    return {
      key: group.key,
      timeSlot: group.timeSlot,
      area: group.area,
      items: group.items,
      conflictIds,
      earliestTime: group.earliestTime,
    };
  });

  result.sort((a, b) => {
    const slotDiff =
      (TIME_SLOT_ORDER.get(a.timeSlot) ?? 99) - (TIME_SLOT_ORDER.get(b.timeSlot) ?? 99);
    if (slotDiff !== 0) return slotDiff;
    if (a.earliestTime !== null && b.earliestTime !== null && a.earliestTime !== b.earliestTime) {
      return a.earliestTime - b.earliestTime;
    }
    if (a.earliestTime === null && b.earliestTime !== null) return 1;
    if (a.earliestTime !== null && b.earliestTime === null) return -1;
    return a.area.localeCompare(b.area, 'vi');
  });

  return result.map(({ earliestTime: _earliestTime, ...group }) => group);
}
