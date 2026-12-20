const names = [
  'Nguyễn Thị Thanh Trúc', 'Trần Minh Huy', 'Lê Ngọc Phương Thảo',
  'Hoàng Văn Quốc Bảo', 'Hồ Thị Bích Ngân', 'Phan Đức Nhật Anh',
  'Võ Thị Quỳnh Như', "Đặng Ngọc Anh Thư", 'Bùi Văn Hoài Nam',
  'Đoàn Thị Thảo Vy', 'Trương Quốc Khánh', 'Nguyễn Hoàng Yến Nhi',
];

const addresses = [
  'Kiệt 33 Nguyễn Công Trứ', 'Kiệt 7 Nguyễn Huệ', 'Kiệt 104 Kim Long',
  'Kiệt 20 Nguyễn Sinh Cung', 'Kiệt 51 Bà Triệu', 'Kiệt 46 Phan Chu Trinh',
  'Kiệt 42 Lê Lợi', 'Kiệt 10 Đống Đa', 'Kiệt 11 Trần Phú',
];

export function randomForDate(date) {
  let seed = Number(date.replaceAll('-', '')) ^ 0x5a17ed63;
  return (min, max) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return min + Math.floor(seed / 2 ** 32 * (max - min + 1));
  };
}

export function dailyPlan(date, finalDay) {
  const roll = randomForDate(date);
  const weekday = new Date(date + 'T00:00:00Z').getUTCDay();
  const holiday = (date >= '2026-12-24' && date <= '2026-12-25')
    || (date >= '2026-12-31' && date <= '2027-01-02');
  const weather = randomForDate(date.slice(0, 8) + String(
    Math.floor((Number(date.slice(-2)) - 1) / 3) * 3 + 1,
  ).padStart(2, '0'))(0, 4);
  const orderCount = Math.min(16, [12, 8, 7, 7, 9, 10, 12][weekday]
    + (weather >= 3 ? 2 : 0) + (holiday ? 3 : 0) + roll(-1, 2));
  const bookingCount = roll(1, 2);
  const active = finalDay ? ['Tiếp nhận', 'Đang giặt', 'Đang sấy/là', 'Chờ trả hàng'] : [];
  if (finalDay && roll(0, 1)) active.push('Chờ trả hàng');

  const orders = Array.from({ length: orderCount + active.length }, (_, index) => {
    const status = active[index - orderCount] ?? 'Đã trả hàng';
    const finished = index < orderCount;
    const pickupBooking = !finalDay && index < bookingCount;
    const delivery = pickupBooking ? roll(1, 2) : finished && roll(1, 100) <= 25 ? roll(1, 3) : 0;
    const timing = finished ? roll(7 * 3600 + 1800, 18 * 3600 + 10 * 60)
      : roll(status === 'Chờ trả hàng' ? 15 * 3600 : 19 * 3600, 21 * 3600 + 15 * 60);

    return {
      status, delivery, timing,
      returnDelay: roll(125 * 60, 205 * 60),
      serviceCount: roll(1, 3),
      seed: roll(1, 2000000000),
      payment: roll(1, 100) <= 45 ? 'Tiền mặt' : 'Chuyển khoản',
      promo: roll(1, 100) <= 18,
      redeem: roll(1, 100) <= 10 ? roll(1, 3) * 100 : 0,
    };
  });

  const customers = Array.from({ length: roll(0, 2) }, () => ({
    name: names[roll(0, names.length - 1)],
    phones: Array.from({ length: 8 }, () => {
      const prefixes = ['032', '038', '070', '076', '081', '090', '091', '093', '096', '098'];
      return prefixes[roll(0, prefixes.length - 1)] + String(roll(0, 9999999)).padStart(7, '0');
    }),
    address: roll(1, 39) + '/' + addresses[roll(0, addresses.length - 1)] + ', TP. Huế',
  }));

  return {
    orders, orderCount, customers, bookingCount,
    reviews: roll(1, 2),
    b2bCount: roll(1, 3),
    b2bSeed: roll(1, 2000000000),
    differences: Array.from({ length: 3 }, () => roll(1, 100) <= 8 ? roll(0, 1) * 10000 - 5000 : 0),
    supplies: [
      ['VT001', roll(40, 105) / 100, 145000, 9],
      ['VT002', roll(22, 65) / 100, 135000, 7],
      ['VT004', roll(18, 55) / 100, 52000, 8],
      ['VT005', roll(5, 18) / 100, 95000, 5],
    ],
  };
}
