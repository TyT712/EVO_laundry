const OWNER = 'Chủ tiệm';
const POS = 'Nhân viên tại quầy';
const SHIPPER = 'Nhân viên giao hàng';

export const CUSTOMER_META = {
  title: 'EVO Laundry Huế — Giặt Sấy Chuyên Nghiệp & Tra Cứu Đơn',
  subtitle: 'Tra cứu đơn và đặt lịch giặt sấy',
  allowedRoles: [],
  themeColor: '#0E7490',
};

export const TARGET_META = {
  all: {
    title: 'EVO Laundry — Hệ thống Quản lý Giặt Sấy & POS',
    subtitle: 'Hệ thống quản lý giặt sấy',
    allowedRoles: [OWNER, POS, SHIPPER],
    themeColor: '#EEF4FA',
  },
  customer: CUSTOMER_META,
  staff: {
    title: 'EVO Laundry — Hệ thống nội bộ',
    subtitle: 'Vận hành cửa hàng',
    allowedRoles: [OWNER, POS],
    themeColor: '#075985',
  },
  shipper: {
    title: 'EVO Shipper — Ứng Dụng Giao Nhận',
    subtitle: 'Lịch giao nhận và chấm công',
    allowedRoles: [SHIPPER],
    themeColor: '#047857',
  },
};

export function normalizeAppTarget(value) {
  const target = String(value ?? '').trim().toLowerCase();
  return ['customer', 'staff', 'shipper'].includes(target) ? target : 'all';
}

export const APP_TARGET = normalizeAppTarget(import.meta.env?.VITE_APP_TARGET);

const trimUrl = (value) => (value ?? '').trim().replace(/\/+$/, '');
export const API_BASE_URL = trimUrl(import.meta.env?.VITE_API_BASE_URL);
export const CUSTOMER_PORTAL_URL = trimUrl(import.meta.env?.VITE_CUSTOMER_URL);

export function isRoleAllowedForTarget(vaiTro) {
  return TARGET_META[APP_TARGET].allowedRoles.includes(vaiTro);
}

export function targetPath(canonicalPath) {
  if (APP_TARGET === 'all') return canonicalPath;
  const prefix = APP_TARGET === 'staff' ? '/app' : `/${APP_TARGET}`;
  if (!canonicalPath.startsWith(prefix)) return canonicalPath;
  const suffix = canonicalPath.slice(prefix.length);
  if (suffix.startsWith('/')) return suffix;
  if (!suffix || /^[?#]/.test(suffix)) return `/${suffix}`;
  return canonicalPath;
}
