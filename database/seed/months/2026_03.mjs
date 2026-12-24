import { emitMonthSql } from '../lib/month_builder.mjs';

emitMonthSql({
  year: 2026,
  month: 3,
  startDay: 1,
  endDay: 31,
  seed: 20260303,
  closeB2BStatements: true,

  // Tháng 03/2026 TP. Huế: giao mùa nắng ấm đầu xuân, sinh viên ĐH Huế (KTX Trường Bia,
  // ĐH Y Dược, ĐH Khoa học) quay lại học kỳ mới nên nhu cầu giặt áo quần, sơ mi, quần tây
  // và chăn mền ký túc xá tăng đều; chỉ mưa nhẹ 2 ngày 11–12/03. Homestay Vỹ Dạ Garden Villa
  // (HD_B2B_07) bắt đầu hoạt động từ 01/03/2026.
  theme: 'TP. Huế giao mùa nắng ấm, sinh viên ĐH Huế quay lại học kỳ mới gửi giặt áo quần, mưa nhẹ 11–12/03; Homestay Vỹ Dạ Garden Villa (HD_B2B_07) bắt đầu hoạt động',
  rainyDays: [11, 12],
  peakDays: [2, 3, 9, 10, 21],

  // Lượng đơn ổn định trở lại sau Tết: ngày thường 10–16 đơn, cuối tuần 16–21 đơn;
  // ngày cao điểm (đầu học kỳ, mưa nhẹ) tự nhân hệ số lên vùng 19–24 đơn/ngày.
  volume: {
    tueWed: [14, 19],
    midWeek: [18, 23],
    weekend: [24, 30],
  },

  // Nắng ấm đầu mùa sinh viên giặt nhiều áo quần thường ngày, là hơi sơ mi/quần tây đi học;
  // mưa nhẹ 11–12/03 đẩy nhẹ nhu cầu sấy nhanh và giặt chăn mền ký túc xá.
  serviceBias: {
    DV_AQ_GIAT: 1.25,
    DV_AQ_SAY: 1.3,
    DV_AQ_GS: 1.3,
    DV_AQ_NHANH: 1.15,
    DV_CG_GIAT: 1.1,
    DV_CG_SAY: 1.15,
    DV_CG_GS_MONG: 1.35,
    DV_CG_GS_DAY: 1.2,
    DV_LH_SOMI: 1.7,
    DV_LH_QUAN: 1.5,
    DV_LH_PHONG: 1.3,
    DV_LH_VEST: 1.25,
  },

  // Tháng 03 có thêm Homestay Vỹ Dạ Garden Villa (HD_B2B_07) từ 01/03, các khách sạn/spa
  // Huế vào mùa du lịch xuân nên tổng đơn lô B2B tăng nhẹ so tháng 02.
  b2bMultiplier: 1.25,

  // 10 nhận xét 5 sao đậm bối cảnh giao mùa nắng ấm và sinh viên ĐH Huế đầu học kỳ.
  reviewTemplates: [
    'Đưa mẻ áo quần KTX Trường Bia ra giặt sấy chiều nắng ấm, hôm sau nhận lại thơm phức, mặc đi học luôn.',
    'Là hơi bộ sơ mi trắng và quần tây đi học kỳ mới ở đường Lê Lợi, phẳng đẹp từng nếp, giá ghi rõ trước khi làm.',
    'Sinh viên Y Dược gửi cả chăn mền ký túc xá từ đợt mưa nhẹ 11–12/03, nhận lại khô ráo thơm tho hẳn.',
    'Nắng ấm giao mùa giặt nguyên thùng áo khoác mỏng, tiệm phân loại màu cẩn thận, không lem sang đồ trắng.',
    'Đặt lịch online qua cổng khách hàng tối hôm trước, sáng shipper tới lấy đồ ở khu Vỹ Dạ đúng hẹn.',
    'Giặt sấy nhanh bộ đồ thể dục chạy bộ ven sông Hương, chiều gửi tối đã có đồ sạch mang đi tập.',
    'Chăn ga ga trải giường phòng trọ An Cựu gửi giặt gói theo kg, gấp gọn trong túi giấy thơm mùi nước xả.',
    'Nhân viên quầy dễ thương chỉ kỹ cách bảo quản áo len mỏng giao mùa, lấy đồ đúng giờ hẹn trên phiếu.',
    'Đồ giao trả tận phòng trọ gần Đống Đa chiều 20/03, shipper gọi trước 10 phút, đóng túi kín cẩn thận.',
    'Giặt sạch vết cà phê trên áo sơ mi đi học, tẩy kỹ cổ tay áo mà vải vẫn mềm như cũ.',
  ],

  // 3 góp ý 3 sao thực tế đầu học kỳ đông sinh viên và ngày mưa nhẹ.
  threeStarComments: [
    'Đồ sạch thơm nhưng đầu học kỳ sinh viên gửi nhiều, chiều 09/03 chờ nhận đồ hơi lâu khoảng 15 phút.',
    'Chất lượng giặt sấy tốt, tuy nhiên ngày mưa nhẹ 12/03 shipper giao trả trễ hơn hẹn chừng 10 phút.',
    'Giá theo kg rõ ràng, chỉ mong quầy có thêm chỗ ngồi chờ cho phụ huynh đưa con lên nhập học.',
  ],

  reviewTags: [
    'Sấy khô ngày mưa nhẹ',
    'Là hơi sơ mi đi học',
    'Giặt chăn mền KTX',
    'Giao tận nơi đúng hẹn',
    'Thơm nước xả dịu',
    'Báo giá rõ trước làm',
  ],

  // 10 ghi chú đơn hàng B2C tháng 03 đặc trưng sinh viên nhập học và giao mùa nắng ấm.
  orderNotes: [
    'Mẻ áo quần KTX Trường Bia 5kg gửi chiều 02/03, dặn gấp riêng đồ trắng và đồ màu',
    'Bộ sơ mi trắng quần tây đi học kỳ mới, chỉ là hơi ủi phẳng không giặt nước',
    'Chăn mền ký túc xá ĐH Y Dược gửi sau đợt mưa nhẹ 11/03, nhờ sấy khô kỹ',
    'Áo khoác mỏng giao mùa giặt riêng, khách dặn không dùng nước xả mùi nồng',
    'Khách vãng lai ghé ăn sáng ở Hùng Vương không để lại SĐT, cấp mã tra cứu in phiếu K80',
    'Đồ thể dục chạy bộ ven sông Hương gửi giặt sấy nhanh lấy trong chiều',
    'Phụ huynh đưa con nhập học gửi mẻ quần áo mới mua cần giặt trước khi mặc',
    'Tách riêng áo len mỏng màu kem và quần jean xanh đậm để tránh phai màu',
    'Chăn ga phòng trọ khu An Cựu gói theo kg, dặn cuộn tròn bỏ vừa tủ đầu giường',
    'Giao trả tận phòng trọ đường Đống Đa chiều tối, nhờ shipper gọi trước 15 phút',
  ],

  // 6 ghi chú đặt lịch online qua Cổng Khách hàng /portal.
  bookingNotes: [
    'Đặt lấy mẻ áo quần KTX Trường Bia sáng 03/03, hẹn trước cổng ký túc xá B',
    'Khách hẹn lấy chăn mền phòng trọ Y Dược chiều 12/03 vì trời mưa nhẹ',
    'Lấy bộ sơ mi quần tây đi học kỳ mới tại đường Nguyễn Huệ sáng 09/03, gọi trước khi tới',
    'Đặt lịch lấy đồ tại nhà khu Vỹ Dạ sáng 15/03, nhà có chó nhỏ nên nhờ gọi chuông',
    'Khách hẹn lấy áo khoác giao mùa ở Phan Chu Trinh chiều 21/03 sau giờ tan học',
    'Đặt lấy chăn ga homestay ven sông Hương sáng 26/03, gửi tại quầy lễ tân',
  ],

  // 5 lý do giao thất bại thực tế ở Huế tháng 03.
  failReasons: [
    'Sinh viên đang học ca chiều chưa về KTX, hẹn giao lại sau 17 giờ',
    'Khách đi ăn cơm quán quen gần đó không nghe máy, nhắn Zalo hẹn giao lại',
    'Ngày mưa nhẹ 12/03, hẻm vào trọ ngập nhẹ nên khách hẹn ra đầu hẻm nhận sau 20 phút',
    'Phòng trọ khóa cửa, bạn cùng phòng đi học chưa về, hẹn giao lại ca tối',
    'Địa chỉ ghi tên quán cà phê trước KTX nhưng khách chưa ra kịp, gọi lại hẹn 15 phút sau',
  ],

  // Vật tư tiêu hao tháng 03: sản lượng đơn ổn định trở lại, đông sinh viên giặt áo quần
  // và chăn mền nên bột giặt, nước xả, túi nilon tăng đồng đều so tháng 02.
  inventoryImports: {
    VT001: 26,
    VT002: 21,
    VT003: 8,
    VT004: 23,
    VT005: 5,
    VT006: 14,
    VT007: 18,
  },

  // 1 sự cố nhỏ đã bồi thường trong tháng 03.
  incidents: [
    {
      hangMuc: 'Áo khoác mỏng màu kem bị xước nhẹ khóa kéo khi sấy mẻ sinh viên đầu học kỳ',
      nguyenNhan: 'Khóa kéo áo khoác móc vào lưới sấy chung mẻ sáng 10/03',
      soTien: 70000,
      trangThai: 'Đã bồi thường',
    },
  ],

  // Chi phí vận hành tháng 03/2026: mặt bằng 8.5tr, điện ~3.5tr (nắng ấm nên sấy ít hơn Tết),
  // nước 1.3tr, marketing sinh viên ĐH Huế 1.1tr, internet/phần mềm 550k.
  expenses: [
    {
      ngay: 5,
      nhom: 'Mặt bằng',
      ten: 'Thuê mặt bằng cửa hàng số 28 Lê Lợi, TP. Huế tháng 03/2026',
      soTien: 8500000,
      pttt: 'Chuyển khoản',
      chungTu: 'MB-202603',
      ghiChu: 'Thanh toán đầu tháng theo hợp đồng thuê mặt bằng kỳ 03/2026',
    },
    {
      ngay: 20,
      nhom: 'Điện',
      ten: 'Tiền điện 3 pha tháng 03/2026 — nắng ấm giao mùa, sấy giảm so cao điểm Tết',
      soTien: 3500000,
      pttt: 'Chuyển khoản',
      chungTu: 'EVN-202603',
      ghiChu: 'Máy sấy chạy vừa phải, chỉ tăng nhẹ 2 ngày mưa 11–12/03',
    },
    {
      ngay: 20,
      nhom: 'Nước',
      ten: 'Tiền nước tháng 03/2026',
      soTien: 1300000,
      pttt: 'Chuyển khoản',
      chungTu: 'NCT-202603',
      ghiChu: 'Phục vụ giặt ướt, xả vải và vệ sinh lồng máy',
    },
    {
      ngay: 8,
      nhom: 'Marketing',
      ten: 'Chiến dịch marketing sinh viên ĐH Huế quay lại học kỳ mới (tờ rơi KTX, banner online)',
      soTien: 1100000,
      pttt: 'Chuyển khoản',
      chungTu: 'MKT-202603',
      ghiChu: 'Phát tờ rơi KTX Trường Bia, Y Dược và chạy bài Cổng Khách hàng /portal',
    },
    {
      ngay: 22,
      nhom: 'Khác',
      ten: 'Cước Internet và phần mềm quản lý EVO Laundry tháng 03/2026',
      soTien: 550000,
      pttt: 'Chuyển khoản',
      chungTu: 'WEBPOS-202603',
      ghiChu: 'Duy trì POS quầy và Cổng Khách hàng /portal mùa nhập học',
    },
  ],
});
