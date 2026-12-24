#!/usr/bin/env node
/**
 * Builds:
 *   - database/seed/00_master_500_customers.sql
 *   - database/seed/master_registry.json
 *
 * Guarantees:
 *   - 500 customers total (490 B2C Hue residents/students/offices incl. ~11% walk-ins with SoDienThoai=NULL + 10 Hue B2B partners)
 *   - Non-sequential, unique Vietnamese mobile numbers (MobiFone/VinaPhone/Viettel popular in Hue)
 *   - Preserves every anchor customer & contract required by test_verification.sql, test_bcnf.sql, bcnf_api.test.js, e2e_flow.test.js
 *   - Populates SODIACHIKHACHHANG (~310 addresses) and DAIDIENB2B (14 reps, active & revoked)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SEED_DIR = path.resolve(__dirname, '..');

const BCRYPT_123456 = '$2b$10$dKnysuNkae.Z/05jnojTjO9NJkEQ9AbrCVlZ8jIop1vNLVenoDSa.';

function createRng(seedInput = 20261224) {
  let state = (seedInput >>> 0) || 0x9e3779b9;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int(min, max) { return Math.floor(next() * (max - min + 1)) + min; },
    pick(arr) { return arr[Math.floor(next() * arr.length)]; },
  };
}

const sqlStr = (v) => (v == null ? 'NULL' : `N'${String(v).replace(/'/g, "''")}'`);
const sqlAscii = (v) => (v == null ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);

const LAST_NAMES = [
  'Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Phan', 'Vũ', 'Võ',
  'Đặng', 'Bùi', 'Đỗ', 'Hồ', 'Ngô', 'Dương', 'Lý', 'Trương', 'Đoàn', 'Đinh', 'Tôn', 'Tôn Nữ', 'Tôn Thất',
];
const MIDDLE_MALE = ['Văn', 'Hữu', 'Minh', 'Quốc', 'Thanh', 'Đức', 'Gia', 'Bảo', 'Hoài', 'Nhật', 'Xuân', 'Đình', 'Phúc', 'Anh', 'Công', 'Trung', 'Thế'];
const MIDDLE_FEMALE = ['Thị', 'Ngọc', 'Phương', 'Thu', 'Hoài', 'Khánh', 'Thảo', 'Kim', 'Mỹ', 'Thanh', 'Minh', 'Bảo', 'Bích', 'Tường', 'Quỳnh', 'Diệu'];
const FIRST_MALE = [
  'An', 'Bình', 'Cường', 'Đạt', 'Đăng', 'Dũng', 'Duy', 'Hải', 'Hiếu', 'Hoàng', 'Hùng', 'Huy',
  'Khang', 'Khánh', 'Khoa', 'Kiệt', 'Long', 'Mạnh', 'Nam', 'Nghĩa', 'Nhân', 'Phát', 'Phong',
  'Phúc', 'Quân', 'Quang', 'Sơn', 'Tâm', 'Tân', 'Thắng', 'Thiện', 'Thịnh', 'Tiến', 'Toàn',
  'Trí', 'Trung', 'Tú', 'Tuấn', 'Tùng', 'Việt', 'Vinh', 'Nguyên', 'Lộc', 'Kiên', 'Hưng',
];
const FIRST_FEMALE = [
  'Anh', 'Châu', 'Chi', 'Diệp', 'Giang', 'Hà', 'Hân', 'Huyền', 'Lam', 'Lan', 'Linh', 'Mai',
  'My', 'Ngân', 'Ngọc', 'Nhi', 'Nhung', 'Oanh', 'Phương', 'Quyên', 'Quỳnh', 'Thảo', 'Thư',
  'Thủy', 'Trang', 'Trinh', 'Uyên', 'Vân', 'Vy', 'Yến', 'Hương', 'Tiên', 'Trâm', 'Dung', 'Hằng', 'Nga',
];

const HUE_STREETS = [
  { street: 'Lê Lợi', ward: 'Vĩnh Ninh' },
  { street: 'Hùng Vương', ward: 'Phú Hội' },
  { street: 'Nguyễn Huệ', ward: 'Vĩnh Ninh' },
  { street: 'Bà Triệu', ward: 'Xuân Phú' },
  { street: 'Bến Nghé', ward: 'Phú Hội' },
  { street: 'Đống Đa', ward: 'Phú Nhuận' },
  { street: 'Hai Bà Trưng', ward: 'Vĩnh Ninh' },
  { street: 'Chu Văn An', ward: 'Phú Hội' },
  { street: 'Phạm Ngũ Lão', ward: 'Phú Hội' },
  { street: 'Võ Thị Sáu', ward: 'Phú Hội' },
  { street: 'Phan Chu Trinh', ward: 'Phước Vĩnh' },
  { street: 'Điện Biên Phủ', ward: 'Trường An' },
  { street: 'Phan Bội Châu', ward: 'Trường An' },
  { street: 'Trường Chinh', ward: 'An Đông' },
  { street: 'An Dương Vương', ward: 'An Cựu' },
  { street: 'Nguyễn Công Trứ', ward: 'Phú Hội' },
  { street: 'Nguyễn Khuyến', ward: 'Phú Nhuận' },
  { street: 'Duy Tân', ward: 'An Cựu' },
  { street: 'Ngự Bình', ward: 'An Cựu' },
  { street: 'Minh Mạng', ward: 'Thủy Xuân' },
  { street: 'Nguyễn Sinh Cung', ward: 'Vỹ Dạ' },
  { street: 'Hàn Mặc Tử', ward: 'Vỹ Dạ' },
  { street: 'Phạm Văn Đồng', ward: 'Vỹ Dạ' },
  { street: 'Trần Hưng Đạo', ward: 'Phú Hòa' },
  { street: 'Mai Thúc Loan', ward: 'Thuận Thành' },
  { street: 'Đinh Tiên Hoàng', ward: 'Thuận Thành' },
  { street: 'Lê Duẩn', ward: 'Phú Hòa' },
  { street: 'Nguyễn Trãi', ward: 'Tây Lộc' },
  { street: 'Yết Kiêu', ward: 'Thuận Hòa' },
  { street: 'Phùng Hưng', ward: 'Thuận Thành' },
  { street: 'Kim Long', ward: 'Kim Long' },
  { street: 'Tố Hữu', ward: 'Xuân Phú' },
  { street: 'Lê Quý Đôn', ward: 'Phú Hội' },
  { street: 'Đặng Văn Ngữ', ward: 'An Đông' },
  { street: 'Hồ Đắc Di', ward: 'An Cựu' },
  { street: 'Hoàng Quốc Việt', ward: 'An Đông' },
  { street: 'Lý Thường Kiệt', ward: 'Phú Nhuận' },
  { street: 'Nguyễn Trường Tộ', ward: 'Phước Vĩnh' },
];

const HUE_APARTMENTS = [
  { name: 'Chung cư Aranya', ward: 'Xuân Phú' },
  { name: 'Chung cư The Manor Crown', ward: 'Xuân Phú' },
  { name: 'Chung cư Xuân Phú', ward: 'Xuân Phú' },
  { name: 'Chung cư Vicoland', ward: 'Xuân Phú' },
  { name: 'Chung cư Đống Đa', ward: 'Phú Nhuận' },
  { name: 'Khu đô thị An Cựu City', ward: 'An Đông' },
  { name: 'KQH Bàu Vá', ward: 'Thủy Xuân' },
  { name: 'KQH Kiểm Huệ', ward: 'Xuân Phú' },
];

const HUE_DORMS = [
  { name: 'KTX Trường Bia', ward: 'Trường An' },
  { name: 'KTX Đống Đa', ward: 'Phú Nhuận' },
  { name: 'KTX Tây Lộc', ward: 'Tây Lộc' },
  { name: 'KTX ĐH Y Dược Huế', ward: 'Vĩnh Ninh' },
  { name: 'KTX ĐH Sư phạm Huế', ward: 'Vĩnh Ninh' },
  { name: 'KTX ĐH Ngoại ngữ Huế', ward: 'An Cựu' },
];

const OFFICE_BUILDINGS = [
  '15 Lê Lợi, Vĩnh Ninh, TP. Huế',
  '26 Hà Nội, Vĩnh Ninh, TP. Huế',
  '02 Hùng Vương, Phú Hội, TP. Huế',
  '48 Đống Đa, Phú Nhuận, TP. Huế',
  '12 Lý Thường Kiệt, Phú Nhuận, TP. Huế',
  '65 Tố Hữu, Xuân Phú, TP. Huế',
  '08 Nguyễn Huệ, Vĩnh Ninh, TP. Huế',
  '34 Phạm Văn Đồng, Vỹ Dạ, TP. Huế',
  '20 Bến Nghé, Phú Hội, TP. Huế',
  '91 Bà Triệu, Xuân Phú, TP. Huế',
];

const PHONE_PREFIXES = [
  '0905', '0935', '0702', '0777', '0796', '0766', '0906', '0934',
  '0914', '0945', '0834', '0846', '0855', '0886', '0913',
  '0983', '0974', '0968', '0356', '0368', '0389', '0395', '0868',
];

const CUSTOMER_NOTES = [
  'Khách quen gửi đồ hàng tuần',
  'Sinh viên trọ gần tiệm',
  'Nhân viên văn phòng hay là hơi đồ âu',
  'Khách ưu tiên chuyển khoản QR',
  'Hay đặt lấy & giao tận nơi giờ chiều',
  'Dặn giặt riêng áo sơ mi trắng',
  'Dùng ít nước xả vải, da nhạy cảm',
  'Gấp gọn bỏ túi riêng từng bộ',
  'Gia đình có trẻ nhỏ, ưu tiên sấy kỹ',
  'Giảng viên đại học, gửi vest cuối tuần',
  'Bác sĩ nội trú BV Trung ương Huế, thường gửi gấp',
  'Hộ gia đình giặt chăn mền định kỳ',
];

function isArtificialTail(phone) {
  const tail = phone.slice(-4);
  if (/^(\d)\1{3}$/.test(tail)) return true;
  const d = tail.split('').map(Number);
  const diff1 = d[1] - d[0];
  if (diff1 === d[2] - d[1] && diff1 === d[3] - d[2]) return true; // arithmetic progression
  if (/0000|1111|2222|1234|4321|6789|9876/.test(phone)) return true;
  return false;
}

function makePhone(rng, usedPhones) {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const prefix = rng.pick(PHONE_PREFIXES);
    let rest = '';
    for (let i = 0; i < 6; i += 1) rest += String(rng.int(0, 9));
    const phone = prefix + rest;
    if (!usedPhones.has(phone) && !isArtificialTail(phone)) {
      usedPhones.add(phone);
      return phone;
    }
  }
  throw new Error('Failed to generate unique phone');
}

function makeHueAddress(rng) {
  const r = rng.next();
  if (r < 0.52) {
    const loc = rng.pick(HUE_STREETS);
    const kiet = rng.int(4, 198);
    const so = rng.int(1, 58);
    return `Số ${so} Kiệt ${kiet} ${loc.street}, ${loc.ward}, TP. Huế`;
  }
  if (r < 0.74) {
    const loc = rng.pick(HUE_STREETS);
    const so = rng.int(5, 295);
    return `${so} ${loc.street}, ${loc.ward}, TP. Huế`;
  }
  if (r < 0.88) {
    const apt = rng.pick(HUE_APARTMENTS);
    if (apt.name.startsWith('Chung cư')) {
      const floor = rng.int(2, 12);
      const room = rng.int(1, 14);
      return `P${floor}${String(room).padStart(2, '0')} ${apt.name}, ${apt.ward}, TP. Huế`;
    }
    return `Lô ${rng.pick(['A', 'B', 'C', 'D'])}${rng.int(1, 45)} ${apt.name}, ${apt.ward}, TP. Huế`;
  }
  const dorm = rng.pick(HUE_DORMS);
  const floor = rng.int(1, 5);
  const room = rng.int(1, 18);
  return `Phòng ${floor}${String(room).padStart(2, '0')} ${dorm.name}, ${dorm.ward}, TP. Huế`;
}

function makeEmail(fullName, idx, rng) {
  const clean = fullName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z\s]/g, '')
    .trim()
    .split(/\s+/);
  const last = clean[clean.length - 1] || 'khach';
  const prev = clean.length > 1 ? clean[clean.length - 2] : 'hue';
  const suffix = rng.int(88, 999);
  const domains = ['gmail.com', 'gmail.com', 'gmail.com', 'hueuni.edu.vn', 'icloud.com'];
  return `${prev}.${last}${suffix}@${rng.pick(domains)}`;
}

function main() {
  const rng = createRng(20261224);

  const usedPhones = new Set([
    // Staff phones
    '0905482719', '0935719462', '0779384615', '0983629174', '0914853296', '0368491725',
    // Supplier phones
    '0905128394', '0935249182', '0914873521',
    // Anchor B2C phones
    '0988660703', '0974094532', '0935597824', '0914798927', '0905550882',
    '0974256464', '0905335036', '0983876240', '0935866240', '0834156131',
    '0395206148', '0777767214', '0945732182', '0968707567',
    // Anchor B2B phones + anchor rep
    '0905518275', '0914237499', '0935417321', '0983653740', '0974538779', '0776045382',
  ]);

  const services = [
    { MaDichVu: 'DV_AQ_GIAT', NhomDichVu: 'Áo quần', DonViTinh: 'Kg', TenDichVu: 'Giặt áo quần', DonGiaNiemYet: 7000, MucGiaToiThieu: 25000 },
    { MaDichVu: 'DV_AQ_SAY', NhomDichVu: 'Áo quần', DonViTinh: 'Kg', TenDichVu: 'Sấy áo quần', DonGiaNiemYet: 12000, MucGiaToiThieu: 30000 },
    { MaDichVu: 'DV_AQ_GS', NhomDichVu: 'Áo quần', DonViTinh: 'Kg', TenDichVu: 'Giặt và Sấy áo quần', DonGiaNiemYet: 17000, MucGiaToiThieu: 50000 },
    { MaDichVu: 'DV_AQ_NHANH', NhomDichVu: 'Áo quần', DonViTinh: 'Kg', TenDichVu: 'Giặt Sấy NHANH < 4H (Áo quần)', DonGiaNiemYet: 25000, MucGiaToiThieu: 60000 },
    { MaDichVu: 'DV_CG_GIAT', NhomDichVu: 'Chăn ga', DonViTinh: 'Kg', TenDichVu: 'Giặt chăn ga', DonGiaNiemYet: 10000, MucGiaToiThieu: 30000 },
    { MaDichVu: 'DV_CG_SAY', NhomDichVu: 'Chăn ga', DonViTinh: 'Kg', TenDichVu: 'Sấy chăn ga', DonGiaNiemYet: 15000, MucGiaToiThieu: 35000 },
    { MaDichVu: 'DV_CG_GS_MONG', NhomDichVu: 'Chăn ga', DonViTinh: 'Kg', TenDichVu: 'Giặt và Sấy chăn ga mỏng', DonGiaNiemYet: 20000, MucGiaToiThieu: 50000 },
    { MaDichVu: 'DV_CG_GS_DAY', NhomDichVu: 'Chăn ga', DonViTinh: 'Kg', TenDichVu: 'Giặt và Sấy chăn ga dày/ruột bông', DonGiaNiemYet: 25000, MucGiaToiThieu: 50000 },
    { MaDichVu: 'DV_CG_NHANH', NhomDichVu: 'Chăn ga', DonViTinh: 'Kg', TenDichVu: 'Giặt Sấy NHANH < 4H (Chăn ga)', DonGiaNiemYet: 30000, MucGiaToiThieu: 60000 },
    { MaDichVu: 'DV_LH_SOMI', NhomDichVu: 'Là hơi', DonViTinh: 'Chiếc', TenDichVu: 'Là hơi Áo sơ mi', DonGiaNiemYet: 15000, MucGiaToiThieu: 0 },
    { MaDichVu: 'DV_LH_PHONG', NhomDichVu: 'Là hơi', DonViTinh: 'Chiếc', TenDichVu: 'Là hơi Áo phông', DonGiaNiemYet: 15000, MucGiaToiThieu: 0 },
    { MaDichVu: 'DV_LH_VEST', NhomDichVu: 'Là hơi', DonViTinh: 'Chiếc', TenDichVu: 'Là hơi Áo vest / Áo khoác', DonGiaNiemYet: 30000, MucGiaToiThieu: 0 },
    { MaDichVu: 'DV_LH_QUAN', NhomDichVu: 'Là hơi', DonViTinh: 'Chiếc', TenDichVu: 'Là hơi Quần vest / kaki / jeans', DonGiaNiemYet: 25000, MucGiaToiThieu: 0 },
    { MaDichVu: 'DV_LH_SHORT', NhomDichVu: 'Là hơi', DonViTinh: 'Chiếc', TenDichVu: 'Là hơi Quần short', DonGiaNiemYet: 20000, MucGiaToiThieu: 0 },
  ];

  const staff = [
    { MaNhanVien: 'NV001', HoTen: 'Nguyễn Văn Thắng', SoDienThoai: '0905482719', SoCCCD: '046099004729', TenDangNhap: 'chutiem', VaiTro: 'Chủ tiệm', LuongCoBan: 0, DonGiaMoiCa: 0, TyLeHoaHongDon: 0, HoaHongMoiLuotShip: 0 },
    { MaNhanVien: 'NV002', HoTen: 'Lê Khánh Linh', SoDienThoai: '0935719462', SoCCCD: '046103008361', TenDangNhap: 'nvquay01', VaiTro: 'Nhân viên tại quầy', LuongCoBan: 1500000, DonGiaMoiCa: 150000, TyLeHoaHongDon: 1.0, HoaHongMoiLuotShip: 0 },
    { MaNhanVien: 'NV003', HoTen: 'Trần Thị Cẩm Nhung', SoDienThoai: '0779384615', SoCCCD: '046104012947', TenDangNhap: 'nvquay02', VaiTro: 'Nhân viên tại quầy', LuongCoBan: 1500000, DonGiaMoiCa: 150000, TyLeHoaHongDon: 1.0, HoaHongMoiLuotShip: 0 },
    { MaNhanVien: 'NV004', HoTen: 'Nguyễn Thúy Anh', SoDienThoai: '0983629174', SoCCCD: '046102005813', TenDangNhap: 'shipper01', VaiTro: 'Nhân viên giao hàng', LuongCoBan: 1000000, DonGiaMoiCa: 100000, TyLeHoaHongDon: 0, HoaHongMoiLuotShip: 8000 },
    { MaNhanVien: 'NV005', HoTen: 'Đặng Nguyễn Như Quỳnh', SoDienThoai: '0914853296', SoCCCD: '046104009472', TenDangNhap: 'nvquay03', VaiTro: 'Nhân viên tại quầy', LuongCoBan: 1500000, DonGiaMoiCa: 150000, TyLeHoaHongDon: 1.0, HoaHongMoiLuotShip: 0 },
    { MaNhanVien: 'NV006', HoTen: 'Phan Thị Thùy Linh', SoDienThoai: '0368491725', SoCCCD: '046103016284', TenDangNhap: 'shipper02', VaiTro: 'Nhân viên giao hàng', LuongCoBan: 1000000, DonGiaMoiCa: 100000, TyLeHoaHongDon: 0, HoaHongMoiLuotShip: 8000 },
  ];

  // Anchor B2C customers KH0001..KH0017 (exact IDs & phones used in tests)
  const anchorB2C = [
    { MaKhachHang: 'KH0001', HoTen: 'Phạm Minh Tuấn', SoDienThoai: '0988660703', DiaChi: 'Số 18 Kiệt 42 Nguyễn Huệ, Vĩnh Ninh, TP. Huế', GhiChu: 'Khách quen ĐH Khoa học Huế', Email: 'minhtuan.hue@gmail.com', tier: 'VIP' },
    { MaKhachHang: 'KH0002', HoTen: 'Hoàng Thu Trang', SoDienThoai: '0974094532', DiaChi: 'P502 Chung cư Aranya, Xuân Phú, TP. Huế', GhiChu: 'Hay đặt lấy & giao tận nơi', Email: 'thutrang.aranya@gmail.com', tier: 'VIP' },
    { MaKhachHang: 'KH0003', HoTen: 'Nguyễn Quốc Bảo', SoDienThoai: null, DiaChi: null, GhiChu: 'Khách vãng lai tại quầy không để lại SĐT', Email: null, tier: 'WALKIN' },
    { MaKhachHang: 'KH0004', HoTen: 'Lê Hoàng Nam', SoDienThoai: '0935597824', DiaChi: 'Phòng 208 KTX Trường Bia, Trường An, TP. Huế', GhiChu: 'Sinh viên trọ xa', Email: null, tier: 'REGULAR' },
    { MaKhachHang: 'KH0005', HoTen: 'Vũ Thị Mai', SoDienThoai: '0914798927', DiaChi: '88 Bà Triệu, Xuân Phú, TP. Huế', GhiChu: 'Đi công tác dài ngày', Email: 'vuthimai.hue@gmail.com', tier: 'REGULAR' },
    { MaKhachHang: 'KH0006', HoTen: 'Tôn Nữ Thảo Trang', SoDienThoai: '0905550882', DiaChi: 'Số 12 Kiệt 36 Phan Bội Châu, Trường An, TP. Huế', GhiChu: 'Khách quen giặt chăn ga', Email: null, tier: 'REGULAR' },
    { MaKhachHang: 'KH0007', HoTen: 'Đỗ Phúc Đăng', SoDienThoai: '0974256464', DiaChi: '13 Bà Triệu, Xuân Phú, TP. Huế', GhiChu: null, Email: null, tier: 'REGULAR' },
    { MaKhachHang: 'KH0008', HoTen: 'Phan Anh Phúc', SoDienThoai: '0905335036', DiaChi: '84 Chu Văn An, Phú Hội, TP. Huế', GhiChu: null, Email: null, tier: 'REGULAR' },
    { MaKhachHang: 'KH0009', HoTen: 'Huỳnh Hoài Khang', SoDienThoai: null, DiaChi: null, GhiChu: 'Khách vãng lai gửi trực tiếp tại quầy (không lưu SĐT)', Email: null, tier: 'WALKIN' },
    { MaKhachHang: 'KH0010', HoTen: 'Đinh Xuân Hiếu', SoDienThoai: '0983876240', DiaChi: 'P601 Chung cư Aranya, Xuân Phú, TP. Huế', GhiChu: null, Email: null, tier: 'REGULAR' },
    { MaKhachHang: 'KH0011', HoTen: 'Phạm Anh Phong', SoDienThoai: null, DiaChi: null, GhiChu: 'Khách vãng lai gửi trực tiếp tại quầy (không lưu SĐT)', Email: null, tier: 'WALKIN' },
    { MaKhachHang: 'KH0012', HoTen: 'Phạm Phương Trung', SoDienThoai: '0935866240', DiaChi: 'Số 38 Kiệt 126 Hùng Vương, Phú Hội, TP. Huế', GhiChu: null, Email: null, tier: 'REGULAR' },
    { MaKhachHang: 'KH0013', HoTen: 'Phan Đình Uyên', SoDienThoai: '0834156131', DiaChi: 'Số 32 Kiệt 30 Phan Chu Trinh, Phước Vĩnh, TP. Huế', GhiChu: 'Nhân viên văn phòng hay là hơi đồ âu', Email: null, tier: 'VIP' },
    { MaKhachHang: 'KH0014', HoTen: 'Lý Phương Khoa', SoDienThoai: '0395206148', DiaChi: 'Số 19 Kiệt 64 Nguyễn Sinh Cung, Vỹ Dạ, TP. Huế', GhiChu: null, Email: null, tier: 'REGULAR' },
    { MaKhachHang: 'KH0015', HoTen: 'Đỗ Hữu Hùng', SoDienThoai: '0777767214', DiaChi: 'P501 Chung cư Vicoland, Xuân Phú, TP. Huế', GhiChu: 'Dùng ít nước xả vải, da nhạy cảm', Email: 'huuhung.hue@gmail.com', tier: 'VIP' },
    { MaKhachHang: 'KH0016', HoTen: 'Hoàng Đình Trung', SoDienThoai: '0945732182', DiaChi: '45 Hai Bà Trưng, Vĩnh Ninh, TP. Huế', GhiChu: 'Khách quen gửi đồ hàng tuần', Email: null, tier: 'VIP' },
    { MaKhachHang: 'KH0017', HoTen: 'Ngô Gia Nghĩa', SoDienThoai: '0968707567', DiaChi: 'Số 32 Kiệt 150 Nguyễn Huệ, Vĩnh Ninh, TP. Huế', GhiChu: 'Khách quen giao nhận tận nơi', Email: 'gianghia.hue@gmail.com', tier: 'VIP' },
  ];

  // Generate KH0018..KH0490 (490 B2C customers total)
  const b2cCustomers = [...anchorB2C];
  let walkInCount = anchorB2C.filter((c) => !c.SoDienThoai).length;
  const targetWalkIns = 54; // ~11% of 490 B2C

  for (let i = 18; i <= 490; i += 1) {
    const id = `KH${String(i).padStart(4, '0')}`;
    const isFemale = rng.next() < 0.52;
    let last = rng.pick(LAST_NAMES);
    if (last === 'Tôn Nữ' && !isFemale) last = 'Tôn Thất';
    if (last === 'Tôn Thất' && isFemale) last = 'Tôn Nữ';
    const mid = rng.pick(isFemale ? MIDDLE_FEMALE : MIDDLE_MALE);
    const first = rng.pick(isFemale ? FIRST_FEMALE : FIRST_MALE);
    const fullName = `${last} ${mid} ${first}`;

    // Distribute walk-ins naturally across the pool
    const remainingSlots = 490 - i + 1;
    const neededWalkIns = targetWalkIns - walkInCount;
    const isWalkIn = neededWalkIns > 0 && (rng.next() < neededWalkIns / remainingSlots);

    if (isWalkIn) {
      walkInCount += 1;
      b2cCustomers.push({
        MaKhachHang: id,
        HoTen: fullName,
        SoDienThoai: null,
        DiaChi: null,
        GhiChu: 'Khách vãng lai gửi trực tiếp tại quầy (không lưu SĐT)',
        Email: null,
        tier: 'WALKIN',
      });
    } else {
      const phone = makePhone(rng, usedPhones);
      const hasAddress = rng.next() < 0.78;
      const diaChi = hasAddress ? makeHueAddress(rng) : null;
      const hasEmail = rng.next() < 0.35;
      const email = hasEmail ? makeEmail(fullName, i, rng) : null;
      const hasNote = rng.next() < 0.45;
      const ghiChu = hasNote ? rng.pick(CUSTOMER_NOTES) : null;
      // Pareto segmentation: ~20% VIP (first 95 non-walkin), ~50% REGULAR, ~30% OCCASIONAL
      const rTier = rng.next();
      const tier = rTier < 0.21 ? 'VIP' : rTier < 0.72 ? 'REGULAR' : 'OCCASIONAL';
      b2cCustomers.push({
        MaKhachHang: id,
        HoTen: fullName,
        SoDienThoai: phone,
        DiaChi: diaChi,
        GhiChu: ghiChu,
        Email: email,
        tier,
      });
    }
  }

  // 10 Hue B2B partners (KH_B2B_01..KH_B2B_10 -> total 500 customers!)
  const b2bPartners = [
    {
      MaKhachHang: 'KH_B2B_01', HoTen: 'Trần Quang Huy (Kế toán)', SoDienThoai: '0905518275',
      DiaChi: '51 Lê Lợi, Phú Hội, TP. Huế', GhiChu: 'Giặt ga trải giường & khăn tắm khách sạn hàng tuần',
      MaSoThue: '3300101284', Email: 'ketoan@huonggianghotel.vn',
      contract: { MaHopDong: 'HD_B2B_01', SoHopDong: 'HD-2026/EVO-HGR', TenDonVi: 'Khách sạn Hương Giang Riverside', LoaiDoiTac: 'Khách sạn', NguoiDaiDien: 'Trần Quang Huy', TyLeChietKhau: 18, ChuKyDoiSoat: 'Hàng tháng', NgayChotSo: 25, HanMucCongNo: 30000000, NgayBatDau: '2026-01-01', NgayKetThuc: '2026-12-31', TrangThaiHopDong: 'Đang hiệu lực', GhiChu: 'Lấy đồ 08:00, giao trả trước 17:00 cùng ngày', GioLayCoDinh: '08:00:00', GioGiaoCoDinh: '17:00:00', MaShipperMacDinh: 'NV004' },
    },
    {
      MaKhachHang: 'KH_B2B_02', HoTen: 'Lê Thị Mỹ Duyên (Quản lý Spa)', SoDienThoai: '0914237499',
      DiaChi: '12 Nguyễn Văn Cừ, Vĩnh Ninh, TP. Huế', GhiChu: 'Khăn spa & áo choàng cotton',
      MaSoThue: '3301528471', Email: 'ops@albaspahue.vn',
      contract: { MaHopDong: 'HD_B2B_02', SoHopDong: 'HD-2026/EVO-ALBA', TenDonVi: 'Alba Wellness & Spa Huế', LoaiDoiTac: 'Spa', NguoiDaiDien: 'Lê Thị Mỹ Duyên', TyLeChietKhau: 15, ChuKyDoiSoat: 'Hàng tháng', NgayChotSo: 28, HanMucCongNo: 20000000, NgayBatDau: '2026-01-01', NgayKetThuc: '2026-12-31', TrangThaiHopDong: 'Đang hiệu lực', GhiChu: 'Giặt xả tinh dầu sả chanh riêng cho khăn spa', GioLayCoDinh: '09:00:00', GioGiaoCoDinh: '17:30:00', MaShipperMacDinh: 'NV006' },
    },
    {
      MaKhachHang: 'KH_B2B_03', HoTen: 'Phan Đức Thành (Chủ Homestay)', SoDienThoai: '0935417321',
      DiaChi: '28 Chu Văn An, Phú Hội, TP. Huế', GhiChu: 'Ga gối homestay khu phố Tây Huế',
      MaSoThue: '3301649203', Email: 'codogarden.hue@gmail.com',
      contract: { MaHopDong: 'HD_B2B_03', SoHopDong: 'HD-2026/EVO-CODO', TenDonVi: 'Cố Đô Garden Homestay', LoaiDoiTac: 'Homestay', NguoiDaiDien: 'Phan Đức Thành', TyLeChietKhau: 12, ChuKyDoiSoat: 'Hàng tháng', NgayChotSo: 25, HanMucCongNo: 12000000, NgayBatDau: '2026-01-01', NgayKetThuc: '2026-12-31', TrangThaiHopDong: 'Đang hiệu lực', GhiChu: 'Ưu tiên giặt nhanh các ngày cuối tuần', GioLayCoDinh: '10:00:00', GioGiaoCoDinh: '18:00:00', MaShipperMacDinh: 'NV004' },
    },
    {
      MaKhachHang: 'KH_B2B_04', HoTen: 'Ngô Minh Châu (Quản lý Nhà hàng)', SoDienThoai: '0983653740',
      DiaChi: '08 Bến Nghé, Phú Hội, TP. Huế', GhiChu: 'Khăn bàn & đồng phục nhân viên nhà hàng',
      MaSoThue: '3301482915', Email: 'admin@nhahangsonghuong.vn',
      contract: { MaHopDong: 'HD_B2B_04', SoHopDong: 'HD-2026/EVO-SH', TenDonVi: 'Nhà hàng Sông Hương Huế', LoaiDoiTac: 'Nhà hàng', NguoiDaiDien: 'Ngô Minh Châu', TyLeChietKhau: 10, ChuKyDoiSoat: 'Hàng tháng', NgayChotSo: 28, HanMucCongNo: 15000000, NgayBatDau: '2026-02-01', NgayKetThuc: '2026-12-31', TrangThaiHopDong: 'Đang hiệu lực', GhiChu: 'Tẩy sạch vết dầu mỡ trên khăn trải bàn trắng', GioLayCoDinh: '08:30:00', GioGiaoCoDinh: '16:30:00', MaShipperMacDinh: 'NV006' },
    },
    {
      MaKhachHang: 'KH_B2B_05', HoTen: 'Đặng Hoài Sơn (Giám đốc)', SoDienThoai: '0974538779',
      DiaChi: '104 Kim Long, Kim Long, TP. Huế', GhiChu: 'Hợp đồng mùa du lịch đã hết hạn',
      MaSoThue: '3301712048', Email: 'hoangthanhspa@gmail.com',
      contract: { MaHopDong: 'HD_B2B_05', SoHopDong: 'HD-2025/EVO-HT', TenDonVi: 'Spa Hoàng Thành Huế', LoaiDoiTac: 'Spa', NguoiDaiDien: 'Đặng Hoài Sơn', TyLeChietKhau: 10, ChuKyDoiSoat: 'Hàng tháng', NgayChotSo: 25, HanMucCongNo: 10000000, NgayBatDau: '2025-06-01', NgayKetThuc: '2026-05-31', TrangThaiHopDong: 'Hết hạn', GhiChu: 'Đã hoàn tất đối soát và kết thúc hợp đồng', GioLayCoDinh: null, GioGiaoCoDinh: null, MaShipperMacDinh: null },
    },
    {
      MaKhachHang: 'KH_B2B_06', HoTen: 'Nguyễn Tấn Dũng (Trưởng bộ phận Buồng)', SoDienThoai: makePhone(rng, usedPhones),
      DiaChi: '05 Lê Lợi, Vĩnh Ninh, TP. Huế', GhiChu: 'Khăn tắm, vỏ chăn và rèm phòng khách sạn',
      MaSoThue: '3300984125', Email: 'housekeeping@morinhotelhue.vn',
      contract: { MaHopDong: 'HD_B2B_06', SoHopDong: 'HD-2026/EVO-MORIN', TenDonVi: 'Khách sạn Saigon Morin Boutique', LoaiDoiTac: 'Khách sạn', NguoiDaiDien: 'Nguyễn Tấn Dũng', TyLeChietKhau: 20, ChuKyDoiSoat: 'Hàng tháng', NgayChotSo: 26, HanMucCongNo: 35000000, NgayBatDau: '2026-01-01', NgayKetThuc: '2026-12-31', TrangThaiHopDong: 'Đang hiệu lực', GhiChu: 'Giặt riêng đồ trắng bằng nhiệt độ chuẩn khách sạn 4 sao', GioLayCoDinh: '07:30:00', GioGiaoCoDinh: '16:30:00', MaShipperMacDinh: 'NV004' },
    },
    {
      MaKhachHang: 'KH_B2B_07', HoTen: 'Tôn Nữ Bảo Châu (Chủ Villa)', SoDienThoai: makePhone(rng, usedPhones),
      DiaChi: '42 Nguyễn Sinh Cung, Vỹ Dạ, TP. Huế', GhiChu: 'Ga gối linen cao cấp villa ven sông Hương',
      MaSoThue: '3301829402', Email: 'vydagardenvilla@gmail.com',
      contract: { MaHopDong: 'HD_B2B_07', SoHopDong: 'HD-2026/EVO-VYDA', TenDonVi: 'Vỹ Dạ Garden Villa & Homestay', LoaiDoiTac: 'Homestay', NguoiDaiDien: 'Tôn Nữ Bảo Châu', TyLeChietKhau: 12, ChuKyDoiSoat: 'Hàng tháng', NgayChotSo: 25, HanMucCongNo: 14000000, NgayBatDau: '2026-03-01', NgayKetThuc: '2026-12-31', TrangThaiHopDong: 'Đang hiệu lực', GhiChu: 'Sấy mức nhiệt vừa để giữ form vải linen', GioLayCoDinh: '10:30:00', GioGiaoCoDinh: '18:30:00', MaShipperMacDinh: 'NV006' },
    },
    {
      MaKhachHang: 'KH_B2B_08', HoTen: 'Hồ Minh Khôi (Quản lý vận hành)', SoDienThoai: makePhone(rng, usedPhones),
      DiaChi: '18 Võ Thị Sáu, Phú Hội, TP. Huế', GhiChu: 'Khăn trị liệu, ga giường massage & áo choàng',
      MaSoThue: '3301904721', Email: 'manager@senspahue.vn',
      contract: { MaHopDong: 'HD_B2B_08', SoHopDong: 'HD-2026/EVO-SEN', TenDonVi: 'Sen Spa & Trị Liệu Cố Đô', LoaiDoiTac: 'Spa', NguoiDaiDien: 'Hồ Minh Khôi', TyLeChietKhau: 14, ChuKyDoiSoat: 'Hàng tháng', NgayChotSo: 28, HanMucCongNo: 16000000, NgayBatDau: '2026-04-01', NgayKetThuc: '2026-12-31', TrangThaiHopDong: 'Đang hiệu lực', GhiChu: 'Tẩy tinh dầu massage kỹ, gấp cuộn khăn theo bộ', GioLayCoDinh: '09:30:00', GioGiaoCoDinh: '17:00:00', MaShipperMacDinh: 'NV004' },
    },
    {
      MaKhachHang: 'KH_B2B_09', HoTen: 'Phạm Quốc Việt (Bếp trưởng & Quản lý)', SoDienThoai: makePhone(rng, usedPhones),
      DiaChi: '03 Kim Long, Kim Long, TP. Huế', GhiChu: 'Khăn trải bàn gấm, khăn ăn & áo dài lễ tân',
      MaSoThue: '3301763890', Email: 'ops@cungdinhhue.vn',
      contract: { MaHopDong: 'HD_B2B_09', SoHopDong: 'HD-2026/EVO-CDH', TenDonVi: 'Nhà hàng Cung Đình Kim Long', LoaiDoiTac: 'Nhà hàng', NguoiDaiDien: 'Phạm Quốc Việt', TyLeChietKhau: 12, ChuKyDoiSoat: 'Hàng tháng', NgayChotSo: 27, HanMucCongNo: 18000000, NgayBatDau: '2026-05-01', NgayKetThuc: '2026-12-31', TrangThaiHopDong: 'Đang hiệu lực', GhiChu: 'Là hơi áo dài lễ tân và khăn bàn tiệc cuối tuần', GioLayCoDinh: '08:00:00', GioGiaoCoDinh: '15:30:00', MaShipperMacDinh: 'NV006' },
    },
    {
      MaKhachHang: 'KH_B2B_10', HoTen: 'Lê Thanh Hải (Chủ cơ sở)', SoDienThoai: makePhone(rng, usedPhones),
      DiaChi: '74 Phạm Ngũ Lão, Phú Hội, TP. Huế', GhiChu: 'Ga gối khách sạn phố Tây đón khách du lịch quốc tế',
      MaSoThue: '3301956204', Email: 'booking@hueheritageboutique.vn',
      contract: { MaHopDong: 'HD_B2B_10', SoHopDong: 'HD-2026/EVO-HHB', TenDonVi: 'Huế Heritage Boutique Hotel', LoaiDoiTac: 'Khách sạn', NguoiDaiDien: 'Lê Thanh Hải', TyLeChietKhau: 16, ChuKyDoiSoat: 'Hàng tháng', NgayChotSo: 25, HanMucCongNo: 24000000, NgayBatDau: '2026-06-01', NgayKetThuc: '2026-12-31', TrangThaiHopDong: 'Đang hiệu lực', GhiChu: 'Đổi ga sáng thứ 2, 4, 6 và Chủ nhật', GioLayCoDinh: '08:30:00', GioGiaoCoDinh: '17:00:00', MaShipperMacDinh: 'NV004' },
    },
  ];

  // SODIACHIKHACHHANG (~300+ Hue address book entries, keeping DC_HUE_01 & DC_HUE_02 for KH0017)
  const addressBook = [
    { MaDiaChi: 'DC_HUE_01', MaKhachHang: 'KH0017', NhanDiaChi: 'Nhà riêng', DiaChiChiTiet: 'Số 32 Kiệt 150 Nguyễn Huệ, Vĩnh Ninh, TP. Huế', GhiChuDiaChi: 'Cổng sắt xanh đầu kiệt', LaMacDinh: 1 },
    { MaDiaChi: 'DC_HUE_02', MaKhachHang: 'KH0017', NhanDiaChi: 'Cơ quan', DiaChiChiTiet: '15 Lê Lợi, Vĩnh Ninh, TP. Huế', GhiChuDiaChi: 'Gửi lễ tân tầng 1 giờ hành chính', LaMacDinh: 0 },
  ];
  let dcSeq = 1;
  for (const c of b2cCustomers) {
    if (!c.SoDienThoai || !c.DiaChi || c.MaKhachHang === 'KH0017') continue;
    // Save default address for ~65% of customers with phone + address, and 2nd office address for ~25% of VIPs
    if (c.tier === 'VIP' || rng.next() < 0.62) {
      const label = c.DiaChi.includes('KTX') ? 'Ký túc xá' : c.DiaChi.includes('Chung cư') ? 'Chung cư' : 'Nhà riêng';
      addressBook.push({
        MaDiaChi: `DC${String(dcSeq++).padStart(4, '0')}`,
        MaKhachHang: c.MaKhachHang,
        NhanDiaChi: label,
        DiaChiChiTiet: c.DiaChi,
        GhiChuDiaChi: rng.next() < 0.35 ? rng.pick(['Gọi trước 10 phút', 'Gửi bảo vệ nếu vắng nhà', 'Kiệt xe máy vào tận cửa', 'Nhấn chuông cổng ngoài']) : null,
        LaMacDinh: 1,
      });
      if (c.tier === 'VIP' && rng.next() < 0.35) {
        addressBook.push({
          MaDiaChi: `DC${String(dcSeq++).padStart(4, '0')}`,
          MaKhachHang: c.MaKhachHang,
          NhanDiaChi: 'Cơ quan',
          DiaChiChiTiet: rng.pick(OFFICE_BUILDINGS),
          GhiChuDiaChi: 'Giao trong giờ hành chính 08:00–17:00',
          LaMacDinh: 0,
        });
      }
    }
  }

  // DAIDIENB2B (keep DD_HUE_01 for HD_B2B_04 + add realistic reps across active contracts + 2 revoked reps)
  const b2bReps = [
    { MaDaiDien: 'DD_HUE_01', MaHopDong: 'HD_B2B_04', HoTen: 'Phan Hoài An', SoDienThoai: '0776045382', TrangThai: 'Đang hoạt động', NgayCapQuyen: '2026-02-05 09:00:00' },
    { MaDaiDien: 'DD_B2B_01', MaHopDong: 'HD_B2B_01', HoTen: 'Nguyễn Thị Kim Oanh', SoDienThoai: makePhone(rng, usedPhones), TrangThai: 'Đang hoạt động', NgayCapQuyen: '2026-01-04 08:30:00' },
    { MaDaiDien: 'DD_B2B_02', MaHopDong: 'HD_B2B_01', HoTen: 'Lê Minh Quân', SoDienThoai: makePhone(rng, usedPhones), TrangThai: 'Đã thu hồi', NgayCapQuyen: '2026-01-04 08:30:00' },
    { MaDaiDien: 'DD_B2B_03', MaHopDong: 'HD_B2B_02', HoTen: 'Trần Ngọc Trâm', SoDienThoai: makePhone(rng, usedPhones), TrangThai: 'Đang hoạt động', NgayCapQuyen: '2026-01-06 10:15:00' },
    { MaDaiDien: 'DD_B2B_04', MaHopDong: 'HD_B2B_03', HoTen: 'Võ Thị Thu Hằng', SoDienThoai: makePhone(rng, usedPhones), TrangThai: 'Đang hoạt động', NgayCapQuyen: '2026-01-10 09:40:00' },
    { MaDaiDien: 'DD_B2B_05', MaHopDong: 'HD_B2B_06', HoTen: 'Đặng Hoàng Phúc', SoDienThoai: makePhone(rng, usedPhones), TrangThai: 'Đang hoạt động', NgayCapQuyen: '2026-01-08 14:20:00' },
    { MaDaiDien: 'DD_B2B_06', MaHopDong: 'HD_B2B_06', HoTen: 'Phạm Thị Mỹ Hạnh', SoDienThoai: makePhone(rng, usedPhones), TrangThai: 'Đã thu hồi', NgayCapQuyen: '2026-02-12 09:00:00' },
    { MaDaiDien: 'DD_B2B_07', MaHopDong: 'HD_B2B_07', HoTen: 'Huỳnh Bảo Ngọc', SoDienThoai: makePhone(rng, usedPhones), TrangThai: 'Đang hoạt động', NgayCapQuyen: '2026-03-02 10:00:00' },
    { MaDaiDien: 'DD_B2B_08', MaHopDong: 'HD_B2B_08', HoTen: 'Bùi Thanh Tâm', SoDienThoai: makePhone(rng, usedPhones), TrangThai: 'Đang hoạt động', NgayCapQuyen: '2026-04-03 11:00:00' },
    { MaDaiDien: 'DD_B2B_09', MaHopDong: 'HD_B2B_09', HoTen: 'Đỗ Quốc Bảo', SoDienThoai: makePhone(rng, usedPhones), TrangThai: 'Đang hoạt động', NgayCapQuyen: '2026-05-04 08:45:00' },
    { MaDaiDien: 'DD_B2B_10', MaHopDong: 'HD_B2B_10', HoTen: 'Ngô Thảo Vy', SoDienThoai: makePhone(rng, usedPhones), TrangThai: 'Đang hoạt động', NgayCapQuyen: '2026-06-02 09:30:00' },
  ];

  const materials = [
    { MaVatTu: 'VT001', TenVatTu: 'Nước giặt công nghiệp OMO Pro (Can 10L)', DonViTinh: 'Can', MucTonToiThieu: 5, DonGiaNhap: 145000, TargetTon: 8 },
    { MaVatTu: 'VT002', TenVatTu: 'Nước xả vải Comfort Hương Ban Mai (Can 10L)', DonViTinh: 'Can', MucTonToiThieu: 5, DonGiaNhap: 135000, TargetTon: 3 },
    { MaVatTu: 'VT003', TenVatTu: 'Dung dịch tẩy điểm cổ áo & vết dầu mỡ (Chai 1L)', DonViTinh: 'Chai', MucTonToiThieu: 4, DonGiaNhap: 48000, TargetTon: 7 },
    { MaVatTu: 'VT004', TenVatTu: 'Túi nilon bọc đồ sạch có quai (Cuộn 100 túi)', DonViTinh: 'Cuộn', MucTonToiThieu: 5, DonGiaNhap: 52000, TargetTon: 9 },
    { MaVatTu: 'VT005', TenVatTu: 'Giấy in nhiệt phiếu K80 (Thùng 10 cuộn)', DonViTinh: 'Thùng', MucTonToiThieu: 3, DonGiaNhap: 95000, TargetTon: 5 },
    { MaVatTu: 'VT006', TenVatTu: 'Móc treo áo vest & sơ mi là hơi (Lốc 50 chiếc)', DonViTinh: 'Lốc', MucTonToiThieu: 4, DonGiaNhap: 35000, TargetTon: 8 },
    { MaVatTu: 'VT007', TenVatTu: 'Túi thơm treo tủ & giấy sấy thơm (Hộp 80 tờ)', DonViTinh: 'Hộp', MucTonToiThieu: 4, DonGiaNhap: 65000, TargetTon: 2 },
  ];

  const suppliers = [
    { MaNhaCungCap: 'NCC01', TenNhaCungCap: 'Công ty Hóa phẩm Giặt là Miền Trung (Huế)', SoDienThoai: '0905128394', DiaChi: '142 Phan Bội Châu, Trường An, TP. Huế', GhiChu: 'Cung cấp nước giặt, nước xả, tẩy điểm định kỳ' },
    { MaNhaCungCap: 'NCC02', TenNhaCungCap: 'Cơ sở Bao bì & Giấy in K80 An Cựu', SoDienThoai: '0935249182', DiaChi: '89 An Dương Vương, An Cựu, TP. Huế', GhiChu: 'Giao nhanh trong ngày tại nội thành Huế' },
    { MaNhaCungCap: 'NCC03', TenNhaCungCap: 'Tổng kho Phụ liệu Giặt sấy Sông Hương', SoDienThoai: '0914873521', DiaChi: '215 Trần Hưng Đạo, Phú Hòa, TP. Huế', GhiChu: 'Móc áo vest, túi thơm và phụ kiện là hơi' },
  ];

  const promos = [
    { MaKhuyenMai: 'KM001', MaCode: 'THAPDIEM15', TenChuongTrinh: 'Giảm 15% giờ thấp điểm (09:00–15:00)', LoaiGiam: 'Phần trăm', GiaTriGiam: 15, GiamToiDa: 30000, DonToiThieu: 50000, GioBatDauApDung: '09:00:00', GioKetThucApDung: '15:00:00', NgayBatDau: '2026-01-01', NgayKetThuc: '2026-12-31', GioiHanLuot: 5000, TrangThai: 'Đang áp dụng' },
    { MaKhuyenMai: 'KM002', MaCode: 'GIAM20K', TenChuongTrinh: 'Giảm thẳng 20.000đ cho đơn từ 100.000đ', LoaiGiam: 'Số tiền cố định', GiaTriGiam: 20000, GiamToiDa: null, DonToiThieu: 100000, GioBatDauApDung: null, GioKetThucApDung: null, NgayBatDau: '2026-01-01', NgayKetThuc: '2026-12-31', GioiHanLuot: 5000, TrangThai: 'Đang áp dụng' },
    { MaKhuyenMai: 'KM003', MaCode: 'MUAMUAHUE10', TenChuongTrinh: 'Ưu đãi mùa mưa Huế giảm 10% tối đa 25.000đ', LoaiGiam: 'Phần trăm', GiaTriGiam: 10, GiamToiDa: 25000, DonToiThieu: 60000, GioBatDauApDung: null, GioKetThucApDung: null, NgayBatDau: '2026-09-01', NgayKetThuc: '2026-12-31', GioiHanLuot: 4000, TrangThai: 'Đang áp dụng' },
    { MaKhuyenMai: 'KM004', MaCode: 'SINHVIENHUE', TenChuongTrinh: 'Đồng hành sinh viên ĐH Huế giảm 12%', LoaiGiam: 'Phần trăm', GiaTriGiam: 12, GiamToiDa: 20000, DonToiThieu: 50000, GioBatDauApDung: null, GioKetThucApDung: null, NgayBatDau: '2026-01-01', NgayKetThuc: '2026-12-31', GioiHanLuot: 5000, TrangThai: 'Đang áp dụng' },
    { MaKhuyenMai: 'KM005', MaCode: 'TET2026HET', TenChuongTrinh: 'Ưu đãi giặt chăn Tết Nguyên Đán 2026 (đã hết hạn)', LoaiGiam: 'Phần trăm', GiaTriGiam: 20, GiamToiDa: 40000, DonToiThieu: 120000, GioBatDauApDung: null, GioKetThucApDung: null, NgayBatDau: '2026-01-15', NgayKetThuc: '2026-02-25', GioiHanLuot: 1500, TrangThai: 'Đã kết thúc' },
  ];

  // Emit 00_master_500_customers.sql
  const lines = [];
  lines.push('-- ============================================================================');
  lines.push('-- MODULE 00: DANH MỤC CHUẨN & 500 KHÁCH HÀNG TP. HUẾ (490 B2C + 10 B2B)');
  lines.push('-- ============================================================================');
  lines.push('');
  lines.push('-- 1. NHOMDICHVU (3 nhóm chuẩn BCNF)');
  lines.push('INSERT INTO dbo.NHOMDICHVU (NhomDichVu, DonViTinh) VALUES');
  lines.push("(N'Áo quần', N'Kg'),");
  lines.push("(N'Chăn ga', N'Kg'),");
  lines.push("(N'Là hơi', N'Chiếc');");
  lines.push('GO');
  lines.push('');

  lines.push('-- 2. DICHVU (14 dịch vụ chuẩn Bảng giá EVO Laundry 10/07/2025)');
  lines.push('INSERT INTO dbo.DICHVU (MaDichVu, NhomDichVu, TenDichVu, DonGiaNiemYet, MucGiaToiThieu, NgayHieuLuc, TrangThaiApDung) VALUES');
  services.forEach((s, idx) => {
    const comma = idx < services.length - 1 ? ',' : ';';
    lines.push(`(${sqlAscii(s.MaDichVu)}, ${sqlStr(s.NhomDichVu)}, ${sqlStr(s.TenDichVu)}, ${s.DonGiaNiemYet}, ${s.MucGiaToiThieu}, '2025-07-10', N'Đang áp dụng')${comma}`);
  });
  lines.push('GO');
  lines.push('');

  lines.push('-- 3. CA (3 khung ca chuẩn 07:00 - 22:00)');
  lines.push('INSERT INTO dbo.CA (MaCa, TenCa, GioBatDau, GioKetThuc) VALUES');
  lines.push("('CA_SANG', N'Ca Sáng', '07:00:00', '12:00:00'),");
  lines.push("('CA_CHIEU', N'Ca Chiều', '12:00:00', '17:00:00'),");
  lines.push("('CA_TOI', N'Ca Tối', '17:00:00', '22:00:00');");
  lines.push('GO');
  lines.push('');

  lines.push('-- 4. NHANVIEN (6 nhân sự TP. Huế, bcrypt 123456)');
  lines.push('INSERT INTO dbo.NHANVIEN (MaNhanVien, HoTen, SoDienThoai, SoCCCD, TenDangNhap, MatKhau, VaiTro, TrangThaiLamViec, LuongCoBan, DonGiaMoiCa, TyLeHoaHongDon, HoaHongMoiLuotShip) VALUES');
  staff.forEach((nv, idx) => {
    const comma = idx < staff.length - 1 ? ',' : ';';
    lines.push(`(${sqlAscii(nv.MaNhanVien)}, ${sqlStr(nv.HoTen)}, ${sqlAscii(nv.SoDienThoai)}, ${sqlAscii(nv.SoCCCD)}, ${sqlAscii(nv.TenDangNhap)}, ${sqlAscii(BCRYPT_123456)}, ${sqlStr(nv.VaiTro)}, N'Đang làm việc', ${nv.LuongCoBan}, ${nv.DonGiaMoiCa}, ${nv.TyLeHoaHongDon.toFixed(2)}, ${nv.HoaHongMoiLuotShip})${comma}`);
  });
  lines.push('GO');
  lines.push('');

  // Batch KHACHHANG in chunks of 100
  const allCustomers = [
    ...b2cCustomers.map((c) => ({ ...c, LoaiKhachHang: 'Cá nhân', MaSoThue: null })),
    ...b2bPartners.map((b) => ({
      MaKhachHang: b.MaKhachHang, HoTen: b.HoTen, SoDienThoai: b.SoDienThoai,
      DiaChi: b.DiaChi, GhiChu: b.GhiChu, LoaiKhachHang: 'Doanh nghiệp B2B',
      MaSoThue: b.MaSoThue, Email: b.Email,
    })),
  ];
  lines.push(`-- 5. KHACHHANG (${allCustomers.length} khách hàng TP. Huế: ${b2cCustomers.length} B2C gồm ${walkInCount} vãng lai + ${b2bPartners.length} B2B)`);
  for (let start = 0; start < allCustomers.length; start += 100) {
    const chunk = allCustomers.slice(start, start + 100);
    lines.push('INSERT INTO dbo.KHACHHANG (MaKhachHang, HoTen, SoDienThoai, DiaChi, GhiChu, LoaiKhachHang, MaSoThue, Email, DiemTichLuy) VALUES');
    chunk.forEach((c, idx) => {
      const comma = idx < chunk.length - 1 ? ',' : ';';
      lines.push(`(${sqlAscii(c.MaKhachHang)}, ${sqlStr(c.HoTen)}, ${sqlAscii(c.SoDienThoai)}, ${sqlStr(c.DiaChi)}, ${sqlStr(c.GhiChu)}, ${sqlStr(c.LoaiKhachHang)}, ${sqlAscii(c.MaSoThue)}, ${sqlAscii(c.Email)}, 0)${comma}`);
    });
  }
  lines.push('GO');
  lines.push('');

  // SODIACHIKHACHHANG in chunks of 100
  lines.push(`-- 5B. SODIACHIKHACHHANG (${addressBook.length} địa chỉ TP. Huế)`);
  for (let start = 0; start < addressBook.length; start += 100) {
    const chunk = addressBook.slice(start, start + 100);
    lines.push('INSERT INTO dbo.SODIACHIKHACHHANG (MaDiaChi, MaKhachHang, NhanDiaChi, DiaChiChiTiet, GhiChuDiaChi, LaMacDinh) VALUES');
    chunk.forEach((d, idx) => {
      const comma = idx < chunk.length - 1 ? ',' : ';';
      lines.push(`(${sqlAscii(d.MaDiaChi)}, ${sqlAscii(d.MaKhachHang)}, ${sqlStr(d.NhanDiaChi)}, ${sqlStr(d.DiaChiChiTiet)}, ${sqlStr(d.GhiChuDiaChi)}, ${d.LaMacDinh})${comma}`);
    });
  }
  lines.push('GO');
  lines.push('');

  lines.push('-- 6. VATTU (7 vật tư tiêu hao — khởi tạo tồn 0, tự cộng khi duyệt phiếu nhập & trừ khi xuất dùng)');
  lines.push('INSERT INTO dbo.VATTU (MaVatTu, TenVatTu, DonViTinh, SoLuongTon, MucTonToiThieu) VALUES');
  materials.forEach((m, idx) => {
    const comma = idx < materials.length - 1 ? ',' : ';';
    lines.push(`(${sqlAscii(m.MaVatTu)}, ${sqlStr(m.TenVatTu)}, ${sqlStr(m.DonViTinh)}, 0.00, ${m.MucTonToiThieu}.00)${comma}`);
  });
  lines.push('GO');
  lines.push('');

  lines.push('-- 7. NHACUNGCAP (3 nhà cung cấp tại TP. Huế)');
  lines.push('INSERT INTO dbo.NHACUNGCAP (MaNhaCungCap, TenNhaCungCap, SoDienThoai, DiaChi, GhiChu) VALUES');
  suppliers.forEach((n, idx) => {
    const comma = idx < suppliers.length - 1 ? ',' : ';';
    lines.push(`(${sqlAscii(n.MaNhaCungCap)}, ${sqlStr(n.TenNhaCungCap)}, ${sqlAscii(n.SoDienThoai)}, ${sqlStr(n.DiaChi)}, ${sqlStr(n.GhiChu)})${comma}`);
  });
  lines.push('GO');
  lines.push('');

  lines.push('-- 8. KHUYENMAI (5 chương trình mã giảm giá B2C)');
  lines.push('INSERT INTO dbo.KHUYENMAI (MaKhuyenMai, MaCode, TenChuongTrinh, LoaiGiam, GiaTriGiam, GiamToiDa, DonToiThieu, GioBatDauApDung, GioKetThucApDung, NgayBatDau, NgayKetThuc, GioiHanLuot, DaSuDung, TrangThai) VALUES');
  promos.forEach((p, idx) => {
    const comma = idx < promos.length - 1 ? ',' : ';';
    lines.push(`(${sqlAscii(p.MaKhuyenMai)}, ${sqlAscii(p.MaCode)}, ${sqlStr(p.TenChuongTrinh)}, ${sqlStr(p.LoaiGiam)}, ${p.GiaTriGiam}, ${p.GiamToiDa ?? 'NULL'}, ${p.DonToiThieu}, ${sqlAscii(p.GioBatDauApDung)}, ${sqlAscii(p.GioKetThucApDung)}, ${sqlAscii(p.NgayBatDau)}, ${sqlAscii(p.NgayKetThuc)}, ${p.GioiHanLuot}, 0, ${sqlStr(p.TrangThai)})${comma}`);
  });
  lines.push('GO');
  lines.push('');

  lines.push(`-- 9. HOPDONGB2B (${b2bPartners.length} hợp đồng đối tác doanh nghiệp tại TP. Huế)`);
  lines.push('INSERT INTO dbo.HOPDONGB2B (MaHopDong, MaKhachHang, SoHopDong, TenDonVi, LoaiDoiTac, NguoiDaiDien, SoDienThoaiLienHe, TyLeChietKhau, ChuKyDoiSoat, NgayChotSo, HanMucCongNo, NgayBatDau, NgayKetThuc, TrangThaiHopDong, GhiChu, ThoiDiemTao) VALUES');
  b2bPartners.forEach((b, idx) => {
    const h = b.contract;
    const comma = idx < b2bPartners.length - 1 ? ',' : ';';
    lines.push(`(${sqlAscii(h.MaHopDong)}, ${sqlAscii(b.MaKhachHang)}, ${sqlAscii(h.SoHopDong)}, ${sqlStr(h.TenDonVi)}, ${sqlStr(h.LoaiDoiTac)}, ${sqlStr(h.NguoiDaiDien)}, ${sqlAscii(b.SoDienThoai)}, ${h.TyLeChietKhau.toFixed(2)}, ${sqlStr(h.ChuKyDoiSoat)}, ${h.NgayChotSo}, ${h.HanMucCongNo}, ${sqlAscii(h.NgayBatDau)}, ${sqlAscii(h.NgayKetThuc)}, ${sqlStr(h.TrangThaiHopDong)}, ${sqlStr(h.GhiChu)}, '${h.NgayBatDau} 08:30:00')${comma}`);
  });
  lines.push('GO');
  lines.push('');

  lines.push(`-- 9B. DAIDIENB2B (${b2bReps.length} đại diện được cấp quyền / thu hồi xem B2B Portal)`);
  lines.push('INSERT INTO dbo.DAIDIENB2B (MaDaiDien, MaHopDong, HoTen, SoDienThoai, TrangThai, NgayCapQuyen) VALUES');
  b2bReps.forEach((r, idx) => {
    const comma = idx < b2bReps.length - 1 ? ',' : ';';
    lines.push(`(${sqlAscii(r.MaDaiDien)}, ${sqlAscii(r.MaHopDong)}, ${sqlStr(r.HoTen)}, ${sqlAscii(r.SoDienThoai)}, ${sqlStr(r.TrangThai)}, ${sqlAscii(r.NgayCapQuyen)})${comma}`);
  });
  lines.push('GO');
  lines.push('');

  fs.mkdirSync(SEED_DIR, { recursive: true });
  fs.mkdirSync(path.join(SEED_DIR, 'months'), { recursive: true });

  const masterSqlPath = path.join(SEED_DIR, '00_master_500_customers.sql');
  fs.writeFileSync(masterSqlPath, lines.join('\n') + '\n', 'utf8');

  const registry = {
    generatedAt: '2026-12-24',
    summary: {
      totalCustomers: allCustomers.length,
      b2cCount: b2cCustomers.length,
      walkInCount,
      b2bCount: b2bPartners.length,
      addressBookCount: addressBook.length,
      b2bRepsCount: b2bReps.length,
    },
    services,
    staff,
    materials,
    suppliers,
    promos,
    b2bPartners: b2bPartners.map((b) => ({
      MaKhachHang: b.MaKhachHang,
      SoDienThoai: b.SoDienThoai,
      DiaChi: b.DiaChi,
      ...b.contract,
    })),
    b2cCustomers: b2cCustomers.map((c) => ({
      MaKhachHang: c.MaKhachHang,
      HoTen: c.HoTen,
      SoDienThoai: c.SoDienThoai,
      DiaChi: c.DiaChi,
      tier: c.tier,
    })),
  };

  const registryPath = path.join(SEED_DIR, 'master_registry.json');
  fs.writeFileSync(registryPath, JSON.stringify(registry, null, 2), 'utf8');

  console.log(`Built 00_master_500_customers.sql & master_registry.json:`);
  console.log(JSON.stringify(registry.summary, null, 2));
}

main();
