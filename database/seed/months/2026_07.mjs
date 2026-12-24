import { emitMonthSql } from '../lib/month_builder.mjs';

emitMonthSql({
  year: 2026,
  month: 7,
  startDay: 1,
  endDay: 31,
  seed: 20260707,
  closeB2BStatements: true,

  // Tháng 07/2026 TP. Huế: du lịch hè giữa mùa, sinh viên nghỉ hè về quê nên đơn ngày thường
  // giảm nhẹ, nhưng cuối tuần và đơn lô B2B khách sạn/spa vẫn rất cao; xen vài ngày mưa dông
  // nhiệt đới ngắn giữa tháng và cuối tháng.
  theme: 'TP. Huế du lịch hè giữa mùa, sinh viên nghỉ hè về quê ngày thường giảm nhẹ nhưng cuối tuần và B2B khách sạn/spa vẫn cao, có mưa dông nhiệt đới ngắn ngày 14–15 và 26–27',
  rainyDays: [14, 15, 26, 27],
  peakDays: [4, 5, 11, 12, 18, 19, 25],

  // Lượng đơn tháng 07: ngày thường 13–22 đơn, cuối tuần 22–29 đơn; ngày cuối tuần cao điểm
  // và ngày mưa dông tự tăng thêm ~20–35% theo cơ chế mùa hè Huế.
  volume: {
    tueWed: [13, 17],
    midWeek: [17, 22],
    weekend: [22, 29],
  },

  // Du lịch hè giữa mùa: đồ áo quần thường và đồ thể thao/đi biển tăng; chăn mỏng khách sạn –
  // homestay vẫn giặt gói đều; sấy tăng nhẹ vào các ngày mưa dông nhiệt đới ngắn ở Huế.
  // Tỷ trọng dịch vụ điều chỉnh cân bằng hơn: ưu tiên giặt thường/ủi hơi, hạn chế giặt nhanh
  // giá cao để hóa đơn bình quân vừa phải dù lượng đơn tăng.
  serviceBias: {
    DV_AQ_GIAT: 1.6,
    DV_AQ_SAY: 1.05,
    DV_AQ_GS: 0.68,
    DV_AQ_NHANH: 0.5,
    DV_CG_GIAT: 1.5,
    DV_CG_SAY: 1.2,
    DV_CG_GS_MONG: 1.35,
    DV_CG_GS_DAY: 0.88,
    DV_CG_NHANH: 0.4,
    DV_LH_SOMI: 1.5,
    DV_LH_QUAN: 1.25,
    DV_LH_VEST: 0.75,
    DV_LH_PHONG: 1.4,
    DV_LH_SHORT: 1.5,
  },

  // Du lịch hè giữa mùa: khách sạn/spa ở Huế vẫn gửi đơn lô định kỳ rất cao.
  b2bMultiplier: 1.35,

  // 10 nhận xét tiếng Việt tự nhiên của khách Huế đúng bối cảnh du lịch hè giữa mùa tháng 07/2026.
  reviewTemplates: [
    'Con tôi nghỉ hè về quê ở đường Hùng Vương gửi cả thùng áo quần mang theo, giặt xong thơm phức còn gấp phẳng gọn gàng.',
    'Khách sạn bên bờ sông Hương đổi ga cho khách du lịch hè mỗi ngày, đơn lô tháng 7 vẫn giao đủ 17 giờ không thiếu bộ nào.',
    'Chiều 14/7 mưa dông ào xuống, may nhờ sấy nhanh giúp mẻ áo đi biển Thuận An khô thơm kịp tối đi ăn cơm.',
    'Spa ở đường Bà Triệu gửi khăn tắm và chăn mỏng giặt gói, nhân viên đếm kỹ từng túi và thông báo rõ khi cần sấy thêm.',
    'Đồ tập gym và giày chạy bộ dọc sông Hương đẫm mồ hôi, giặt nhanh buổi sáng mà chiều đã khô ráo thơm tho.',
    'Cả nhà ghé Huế du lịch giữa hè gửi áo lụa đi chụp Đại Nội, tiệm dặn nhiệt vừa nên vải không bóng và giữ màu đẹp.',
    'Mẻ chăn mỏng homestay phố Tây cần trả trước 11 giờ trưa, chuẩn bị đón đoàn khách mới, shipper đến đúng hẹn.',
    'Sinh viên nghỉ hè về quê mang theo cả mền và ga giường ký túc xá, giặt sạch hẳn mùi ẩm cũ rất ưng ý.',
    'Đặt lịch lấy đồ qua Cổng Khách hàng /portal ở khu An Cựu City, shipper gọi trước và mang túi buộc kín vì trời sắp mưa.',
    'Nhân viên quầy tư vấn tách đồ trắng với đồ màu đỏ hè, giặt xong không ám màu lại còn thơm dịu dễ chịu.',
  ],

  // 3 góp ý 3 sao thực tế trong tháng 07/2026.
  threeStarComments: [
    'Đồ giặt sạch thơm nhưng cuối tuần du lịch hè khách gửi đông, quầy tiếp nhận chờ chừng 10 phút mới xong phiếu.',
    'Là hơi áo sơ mi mùa hè rất đẹp, chỉ tiếc shipper giao trả trễ hơn hẹn 15 phút đúng lúc mưa dông chiều 15/7.',
    'Chất lượng ổn nhưng mong tiệm báo trước giờ xong chính xác hơn trên Cổng Khách hàng những ngày mưa giông giữa tháng.',
  ],

  reviewTags: [
    'Du lịch hè sạch thơm',
    'Sinh viên về quê gọn gàng',
    'Chăn mỏng khách sạn đủ bộ',
    'Sấy khô ngày mưa dông',
    'Đặt lịch Portal tiện lợi',
    'Spa khăn tắm thơm dịu',
  ],

  // 10 ghi chú đơn hàng B2C tháng 07: đồ du lịch hè, sinh viên về quê, chăn mỏng khách sạn/homestay.
  orderNotes: [
    'Thùng áo quần sinh viên nghỉ hè mang về quê, có cả mền ký túc xá cũ cần giặt kỹ khử mùi ẩm',
    'Đồ đi biển Thuận An dính cát và mặn, nhờ giặt sạch và sấy thơm gấp để chiều ra bãi tiếp',
    '3 bộ chăn ga mỏng khách sạn phố Tây đổi giữa ca, cuộn gọn từng bộ đánh dấu số phòng',
    'Áo lụa màu pastel đi chụp ảnh Đại Nội sáng mai, nhờ giặt nhẹ và treo móc riêng tránh nhăn',
    'Khách du lịch ghé quầy không để lại SĐT, cấp mã tra cứu in phiếu K80 để nhận đồ cuối buổi chiều',
    'Khăn tắm và drap giường spa đường Bà Triệu, nhờ tách túi riêng và sấy khô thơm dịu không mùi gắt',
    'Đồ tập gym màu tối và áo trắng để riêng, dặn dùng nước xả dịu nhẹ cho da nhạy cảm mùa hè',
    'Quần áo trẻ nhỏ dính nước quả và kem chống nắng, nhờ xử lý vết bẩn trước khi giặt rồi là hơi nhiệt vừa',
    'Quần đùi, áo khoác gió dính bùn sau chuyến dạo đồi Vọng Cảnh chiều mưa, nhờ chà sạch trước khi giặt',
    'Mẻ chăn mỏng homestay ven sông Hương hẹn trả trước 10 giờ sáng Chủ nhật để kịp dọn phòng đón khách',
  ],

  // 6 ghi chú đặt lịch online qua Cổng Khách hàng /portal tháng 07.
  bookingNotes: [
    'Đặt lấy thùng áo quần sinh viên về quê ở đường Đống Đa sáng 03/07, nhờ gọi trước khi tới hẻm',
    'Hẹn lấy 3 bộ chăn mỏng khách sạn phố Tây chiều 10/07 trước giờ đoàn khách hè nhận phòng',
    'Khách gia đình hẹn lấy đồ đi biển ở đường Nguyễn Huệ lúc 7 giờ 30 ngày 17/07 trước khi ra Thuận An',
    'Đặt giao trả đồ sạch cho spa đường Bà Triệu trước 16 giờ ngày 22/07 để kịp phục vụ khách buổi tối',
    'Khách hẹn lấy mẻ chăn mỏng ở homestay ven sông Hương tối 26/07, nhờ mang túi buộc kín vì dự báo có mưa dông',
    'Đặt lấy đồ du lịch hè tại khách sạn đường Lê Lợi sáng 30/07, nhờ shipper liên hệ lễ tân trước 15 phút',
  ],

  // 5 lý do giao thất bại thực tế ở Huế tháng 07 (mưa dông chiều, khách đi tour, sinh viên về quê).
  failReasons: [
    'Khách đang tham quan Đại Nội chưa về khách sạn, hẹn giao lại sau 16 giờ 30',
    'Mưa dông nhiệt đới đổ đột ngột, khách núp trong quán cà phê chờ tạnh nên hẹn giao lại sau 30 phút',
    'Khách gia đình đang tắm biển Thuận An chưa về, nhắn Zalo hẹn giao lại ca tối sau 19 giờ',
    'Sinh viên về quê đi chơi với bạn chưa có nhà, người nhà hẹn nhận thay vào buổi chiều',
    'Cổng homestay phố Tây khóa ngoài giờ dọn phòng, lễ tân hẹn giao lại đầu giờ chiều',
  ],

  // Vật tư tiêu hao tháng 07: du lịch hè giữa mùa, đơn lô B2B khách sạn/spa vẫn cao, ngày thường
  // sinh viên về quê giảm nhẹ nên nhập cân đối hơn tháng 06.
  inventoryImports: {
    VT001: 42,
    VT002: 32,
    VT003: 9,
    VT004: 35,
    VT005: 9,
    VT006: 20,
    VT007: 29,
  },

  // 1 sự cố nhỏ đã bồi thường trong tháng 07: áo sơ mi khách du lịch bị phai màu nhẹ ở cổ tay
  // do giặt chung lô đồ màu đậm trong ca chiều ngày mưa dông.
  incidents: [
    {
      hangMuc: 'Áo sơ mi trắng của khách du lịch bị phai hồng nhẹ ở viền cổ tay khi giặt chung lô',
      nguyenNhan: 'Lọt một khăn màu đỏ đậm của lô khách sạn vào mẻ giặt áo trắng trong ca chiều 15/07 đông đơn',
      soTien: 75000,
      trangThai: 'Đã bồi thường',
    },
  ],

  // Chi phí vận hành tháng 07/2026: mặt bằng 8.5tr, điện ~3.9tr (điều hòa phòng chờ và máy sấy
  // chạy các ngày mưa dông), nước ~1.4tr, bảo trì máy 1.0tr, marketing hè 800k, internet/phần mềm 600k.
  expenses: [
    {
      ngay: 5,
      nhom: 'Mặt bằng',
      ten: 'Thuê mặt bằng cửa hàng số 28 Lê Lợi, TP. Huế tháng 07/2026',
      soTien: 8500000,
      pttt: 'Chuyển khoản',
      chungTu: 'MB-202607',
      ghiChu: 'Thanh toán đầu tháng theo hợp đồng thuê mặt bằng kỳ 07/2026',
    },
    {
      ngay: 20,
      nhom: 'Điện',
      ten: 'Tiền điện 3 pha tháng 07/2026 — điều hòa phòng chờ và máy sấy chạy ngày mưa dông nhiệt đới',
      soTien: 3900000,
      pttt: 'Chuyển khoản',
      chungTu: 'EVN-202607',
      ghiChu: 'Giảm nhẹ so với tháng 6 nhờ ngày thường sinh viên về quê vắng hơn, sấy tăng vào 14–15 và 26–27',
    },
    {
      ngay: 20,
      nhom: 'Nước',
      ten: 'Tiền nước tháng 07/2026',
      soTien: 1400000,
      pttt: 'Chuyển khoản',
      chungTu: 'NCT-202607',
      ghiChu: 'Sản lượng giặt du lịch hè và đơn lô chăn ga khách sạn/spa giữ mức cao',
    },
    {
      ngay: 12,
      nhom: 'Bảo trì máy',
      ten: 'Bảo trì định kỳ máy giặt công nghiệp và máy sấy tháng 07/2026',
      soTien: 1000000,
      pttt: 'Chuyển khoản',
      chungTu: 'BT-202607',
      ghiChu: 'Vệ sinh lồng sấy, thay lọc xơ vải sau cao điểm đầu hè và kiểm tra bơm xả',
    },
    {
      ngay: 9,
      nhom: 'Marketing',
      ten: 'Chiến dịch marketing du lịch hè giữa mùa cho khách sạn, spa và homestay TP. Huế',
      soTien: 800000,
      pttt: 'Chuyển khoản',
      chungTu: 'MKT-202607',
      ghiChu: 'Tờ rơi tại khách sạn phố Tây, ưu đãi gói chăn mỏng trên Cổng Khách hàng /portal',
    },
    {
      ngay: 22,
      nhom: 'Khác',
      ten: 'Cước Internet và phần mềm quản lý EVO Laundry tháng 07/2026',
      soTien: 600000,
      pttt: 'Chuyển khoản',
      chungTu: 'WEBPOS-202607',
      ghiChu: 'Duy trì POS quầy, Cổng Khách hàng /portal và kết nối đối soát B2B',
    },
  ],
});
