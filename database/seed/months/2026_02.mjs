import { emitMonthSql } from '../lib/month_builder.mjs';

emitMonthSql({
  year: 2026,
  month: 2,
  startDay: 1,
  endDay: 28,
  seed: 20260202,
  closeB2BStatements: true,

  // Tháng 02/2026 TP. Huế: cao điểm cận Tết Bính Ngọ (10–16/02) giặt chăn ga,
  // là hơi áo dài/vest đi chúc Tết; đóng cửa nghỉ Tết ngày 17–18/02; khai xuân
  // ngày 19–20/02; sau Tết có đợt mưa xuân ẩm 21–24/02. Hợp đồng HD_B2B_04
  // (Nhà hàng Sông Hương Huế) bắt đầu hoạt động từ 01/02/2026.
  theme: 'TP. Huế cao điểm cận Tết 10–16/02 giặt chăn ga và là hơi áo dài/vest chúc Tết, nghỉ Tết 17–18/02, khai xuân 19–20/02, sau Tết mưa xuân ẩm 21–24/02; Nhà hàng Sông Hương bắt đầu đi vào hợp đồng B2B',
  rainyDays: [21, 22, 23, 24],
  closedDays: [17, 18],
  peakDays: [10, 11, 12, 13, 14, 15, 16, 19, 20],

  // Tháng ngắn sau Tết: ngày thường 10–14 đơn, cuối tuần 14–18 đơn; cận Tết
  // và đợt mưa xuân ẩm tự nhân hệ số lên vùng 18–24 đơn/ngày.
  volume: {
    tueWed: [16, 21],
    midWeek: [20, 25],
    weekend: [26, 33],
  },

  // Cận Tết ưu tiên chăn ga dày, là hơi vest/sơ mi đi chúc Tết; mưa xuân ẩm
  // kích nhu cầu sấy nhanh.
  serviceBias: {
    DV_AQ_SAY: 1.35,
    DV_AQ_GS: 1.4,
    DV_AQ_NHANH: 1.2,
    DV_CG_GIAT: 1.3,
    DV_CG_SAY: 1.65,
    DV_CG_GS_MONG: 1.4,
    DV_CG_GS_DAY: 2.2,
    DV_CG_NHANH: 1.4,
    DV_LH_VEST: 2.1,
    DV_LH_SOMI: 1.6,
    DV_LH_QUAN: 1.5,
  },

  // Tháng 02 có thêm Nhà hàng Sông Hương Huế (HD_B2B_04) đi vào hoạt động,
  // khách sạn/spa Huế phục vụ khách Tết rồi nghỉ ngắn, tổng nhu cầu B2B tăng nhẹ.
  b2bMultiplier: 1.2,

  // 9 nhận xét 5 sao đậm bối cảnh cận Tết, nghỉ Tết 17–18 và mưa xuân ẩm ở Huế.
  reviewTemplates: [
    'Tạt qua tiệm Lê Lợi ngày 14 Tết giặt sấy bộ chăn ga phòng khách, nhận lại thơm tho khô ráo kịp đón con cháu về quê.',
    'Là hơi chiếc áo dài nhung và vest đi chúc Tết, nếp ly thẳng tắp, nhân viên còn bọc túi cẩn thận treo móc về.',
    'Chăn lông mùa Tết giặt sạch mùi ẩm, sấy khô tơi, gấp xếp gọn trong túi thơm treo tủ thơm cả phòng.',
    'Ngày 16 Tết quầy đông nghẹt mà vẫn ghi phiếu rõ ràng, hẹn giờ lấy cụ thể, không lo thất lạc đồ.',
    'Đặt lịch online qua cổng khách hàng sáng 20 Tết, shipper gọi trước 10 phút và lấy đồ đúng hẹn ở đường Hùng Vương.',
    'Mưa xuân ẩm 23–24/02 giặt sấy nguyên mẻ áo quần, hôm sau nhận lại khô tơi, không còn mùi hăng khó chịu.',
    'Rửa sạch vết dầu mỡ trên khăn trải bàn trắng bằng dịch vụ giặt chăn ga, trắng sáng như mới mua.',
    'Tiệm nghỉ Tết 17–18/02 có thông báo trước rõ ràng, sáng 19 khai xuân mở lại nhận đồ ngay cho khách.',
    'Bộ sơ mi trắng và quần tây đi tiệc Tết được là phẳng, mặc vào ai cũng khen chỉnh tề, giá ghi rõ trước làm.',
    'Giao trả chăn ga tận nhà ở An Cựu đúng chiều 22 Tết, shipper Huế dễ thương dặn giữ túi cho khô ráo.',
  ],

  // 3 góp ý 3 sao thực tế dịp Tết đông khách và mưa xuân.
  threeStarComments: [
    'Đồ giặt sạch thơm nhưng cận Tết quầy đông, chờ nhận đồ ban tối khoảng 20 phút, thông cảm ngày Tết.',
    'Chất lượng là hơi áo vest rất đẹp, tuy nhiên chiều mưa xuân 23/02 shipper giao trễ hơn hẹn chút xíu.',
    'Tiệm nghỉ Tết 17–18/02 nên đồ gửi sát ngày phải chờ sang hôm khai xuân mới lấy được, nên có thông báo rõ hơn trên cổng online.',
  ],

  reviewTags: [
    'Sấy chăn ẩm mưa xuân',
    'Là hơi áo dài đón Tết',
    'Gấp gọn thơm nước xả',
    'Giao tận nơi đúng hẹn',
    'Báo giá rõ trước khi làm',
    'Nhân viên Huế chu đáo',
  ],

  // 9 ghi chú đơn hàng B2C đặc trưng tháng 02 cận Tết và sau Tết.
  orderNotes: [
    'Chăn ga giường phòng khách cần giặt sấy gấp trước 16 Tết, khách ghi rõ dùng nước xả hương ban mai',
    'Áo dài lụa vest chúc Tết chỉ là hơi, không giặt nước, ủi nhiệt thấp giữ nếp vải',
    'Bộ vest xám và sơ mi trắng là hơi 2 chiếc, buộc móc treo riêng từng bộ',
    'Khách gửi mẻ chăn bông 4kg chiều 14 Tết, dặn sấy khô kỹ để kịp đón Tết',
    'Đơn đặt sáng 19 khai xuân, khách dặn gọi trước khi giao vì cả nhà đi lễ chùa',
    'Mưa xuân ẩm nên khách xin bọc túi nilon hai lớp cho đồ sạch mang về',
    'Không gộp áo dài màu sẫm với khăn trắng, đã tách túi và ghi riêng',
    'Khách vãng lai ghé mua sắm Tết không để lại SĐT, cấp mã tra cứu in phiếu K80',
    'Khăn trải bàn trắng bị dầu mỡ nhờ tẩy kỹ cổ áo và vết dầu, khách nhận chiều 21/02',
    'Chăn lông cừu giao trả tận nhà An Cựu chiều 24/02, nhờ shipper gọi trước 15 phút',
  ],

  // 6 ghi chú đặt lịch online qua Cổng Khách hàng /portal.
  bookingNotes: [
    'Đặt lấy chăn ga tận nơi sáng 11/02 tại đường Nguyễn Huệ để kịp giặt trước Tết',
    'Khách hẹn lấy vest và áo dài tại nhà khu Vỹ Dạ chiều 13/02, trời se lạnh',
    'Lấy mẻ áo quần sáng 16/02 ở đường Bà Triệu, khách dặn gọi chuông 2 lần',
    'Khách đặt lượt lấy đồ sau Tết sáng 20/02 khai xuân tại An Cựu City, nhà có người lớn tuổi',
    'Đặt lịch ngày mưa xuân 22/02 ở Phan Chu Trinh, nhờ shipper mang túi bọc kín',
    'Khách hẹn lấy đồ góc Đống Đa chiều 25/02 sau giờ tan làm, gọi trước khi tới',
  ],

  // 5 lý do giao thất bại thực tế ở Huế dịp Tết và mưa xuân.
  failReasons: [
    'Khách đi chúc Tết nhà họ hàng chưa về, hẹn giao lại sau 1 giờ',
    'Nhà khóa cổng đi lễ chùa sáng mùng, người nhà hẹn nhận buổi chiều',
    'Khách không nghe máy do đang dự tiệc Tết, nhắn Zalo hẹn giao lại ca tối',
    'Mưa xuân ẩm đường vào kiệt trơn, shipper gọi khách ra đầu hẻm nhận đồ',
    'Địa chỉ chỉ ghi tên đường và quán ăn quen, khách chưa nghe máy xác nhận số nhà',
  ],

  // Vật tư tiêu hao tháng 02: tháng ngắn, nghỉ Tết 2 ngày 17–18, cận Tết
  // nhiều chăn ga và là hơi nên nước xả, nước giặt, móc treo giảm nhẹ so tháng 01.
  inventoryImports: {
    VT001: 24,
    VT002: 19,
    VT003: 8,
    VT004: 20,
    VT005: 5,
    VT006: 14,
    VT007: 16,
  },

  // 1 sự cố nhỏ đã bồi thường trong tháng 02.
  incidents: [
    {
      hangMuc: 'Áo sơ mi trắng bị xước nhẹ nút áo khi là hơi ngày cận Tết',
      nguyenNhan: 'Bàn là va chạm nút trong mẻ là hơi đông khách sáng 15/02',
      soTien: 70000,
      trangThai: 'Đã bồi thường',
    },
  ],

  // Chi phí vận hành tháng 02/2026: mặt bằng 8.5tr, điện ~5.1tr do sấy chăn
  // mùa Tết và mưa xuân ẩm, nước 1.5tr, bảo trì máy đầu năm 800k.
  expenses: [
    {
      ngay: 5,
      nhom: 'Mặt bằng',
      ten: 'Thuê mặt bằng cửa hàng số 28 Lê Lợi, TP. Huế tháng 02/2026',
      soTien: 8500000,
      pttt: 'Chuyển khoản',
      chungTu: 'MB-202602',
      ghiChu: 'Thanh toán đầu tháng theo hợp đồng thuê mặt bằng kỳ 02/2026',
    },
    {
      ngay: 20,
      nhom: 'Điện',
      ten: 'Tiền điện 3 pha tháng 02/2026 — máy sấy chăn ga cận Tết và mưa xuân ẩm',
      soTien: 5100000,
      pttt: 'Chuyển khoản',
      chungTu: 'EVN-202602',
      ghiChu: 'Cao điểm giặt sấy chăn ga 10–16/02 và đợt mưa xuân ẩm 21–24/02',
    },
    {
      ngay: 20,
      nhom: 'Nước',
      ten: 'Tiền nước tháng 02/2026',
      soTien: 1500000,
      pttt: 'Chuyển khoản',
      chungTu: 'NCT-202602',
      ghiChu: 'Phục vụ giặt ướt, xả vải và vệ sinh lồng máy dịp Tết',
    },
    {
      ngay: 12,
      nhom: 'Bảo trì máy',
      ten: 'Bảo trì máy giặt, máy sấy đầu năm trước cao điểm Tết',
      soTien: 800000,
      pttt: 'Tiền mặt',
      chungTu: 'BT-202602',
      ghiChu: 'Kiểm tra lồng sấy, thay bộ lọc xơ vải đầu năm 2026',
    },
    {
      ngay: 22,
      nhom: 'Khác',
      ten: 'Cước Internet và phần mềm quản lý EVO Laundry tháng 02/2026',
      soTien: 550000,
      pttt: 'Chuyển khoản',
      chungTu: 'WEBPOS-202602',
      ghiChu: 'Duy trì POS quầy và Cổng Khách hàng /portal dịp Tết',
    },
  ],
});
