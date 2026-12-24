import { emitMonthSql } from '../lib/month_builder.mjs';

emitMonthSql({
  year: 2026,
  month: 6,
  startDay: 1,
  endDay: 30,
  seed: 20260606,
  closeB2BStatements: true,

  // Tháng 06/2026 TP. Huế: cao điểm du lịch hè, khách sạn/homestay phố Tây và bờ sông Hương
  // kín phòng, khách gia đình giặt chăn mỏng và đồ thể thao/du lịch. HD_B2B_10
  // (Huế Heritage Boutique Hotel, đường Phạm Ngũ Lão) bắt đầu hiệu lực từ 01/06/2026.
  theme: 'TP. Huế cao điểm du lịch hè, khách sạn/homestay phố Tây và bờ sông Hương đông khách, B2C giặt chăn mỏng và đồ thể thao du lịch, HD_B2B_10 Huế Heritage Boutique bắt đầu từ 01/06',
  rainyDays: [7, 16, 27],
  peakDays: [6, 7, 13, 14, 20, 21],

  // Lượng đơn tháng 06: ngày thường 11–16 đơn, cuối tuần 17–23 đơn; ngày mưa và cuối tuần cao điểm
  // du lịch tự tăng thêm ~20–35% lên vùng 22–24 đơn/ngày.
  volume: {
    tueWed: [15, 20],
    midWeek: [19, 25],
    weekend: [25, 32],
  },

  // Mùa hè du lịch: giặt áo quần thường và đồ thể thao/tập gym đi biển tăng, chăn mỏng homestay
  // giặt gói tăng, sấy giảm nhẹ vì nắng khô ráo nhưng ngày mưa giông Huế vẫn cần sấy nhanh.
  serviceBias: {
    DV_AQ_GIAT: 1.35,
    DV_AQ_SAY: 0.9,
    DV_AQ_GS: 1.1,
    DV_AQ_NHANH: 1.3,
    DV_CG_GIAT: 1.2,
    DV_CG_SAY: 0.9,
    DV_CG_GS_MONG: 1.65,
    DV_CG_GS_DAY: 1.1,
    DV_CG_NHANH: 1.25,
    DV_LH_SOMI: 1.35,
    DV_LH_QUAN: 1.2,
    DV_LH_VEST: 1.05,
    DV_LH_PHONG: 1.15,
    DV_LH_SHORT: 1.55,
  },

  // Cao điểm du lịch hè các khách sạn/homestay tăng đơn lô, cộng thêm HD_B2B_10 bắt đầu từ 01/06.
  b2bMultiplier: 1.35,

  // 10 nhận xét 5 sao tự nhiên đúng bối cảnh tháng 06 cao điểm du lịch hè TP. Huế.
  reviewTemplates: [
    'Cả nhà đi Huế du lịch hè về gửi mẻ đồ thể thao và áo phông dính mồ hôi, giặt xong thơm như mới mua còn gấp gọn gàng.',
    'Homestay phố Tây nhờ giặt 4 bộ chăn ga mỏng cho khách hè, trả đúng hẹn buổi sáng kịp đón đoàn khách mới.',
    'Trời Huế tháng 6 nắng gắt nhưng có cơn giông chiều, may đặt sấy nhẹ giúp mẻ chăn mỏng khô thơm không ẩm mốc.',
    'Gửi áo quần gia đình 9kg có cả đồ bơi và khăn tắm đi biển Thuận An, sạch cát và thơm tho sẵn sàng đi tiếp.',
    'Khách sạn chúng tôi đổi ga hằng ngày cho khách du lịch hè, đơn lô giao đúng 17 giờ nhân viên đếm đủ từng bộ.',
    'Bộ đồ thể thao chạy bộ dọc bờ sông Hương buổi sáng được giặt nhanh trong ngày, chiều đã có đồ khô ráo thơm tho.',
    'Là hơi chăn mỏng cho bé nhà ở đường Đống Đa, nhiệt vừa không bóng cháy vải mà còn xử lý sạch vết sữa bám lâu.',
    'Đặt lịch lấy đồ tại homestay đường Nguyễn Huệ qua Cổng Khách hàng, shipper tới đúng hẹn giữa phố đông khách du lịch.',
    'Quần áo của khách đoàn du lịch gửi buổi tối, sáng hôm sau đã nhận lại sạch gấp đẹp kịp lịch trình tham quan Đại Nội.',
    'Nhân viên dặn kỹ tách đồ thể thao nhiều mồ hôi với áo lụa mỏng, giặt xong không ám màu và thơm dịu dễ chịu.',
  ],

  // 3 góp ý 3 sao thực tế cao điểm du lịch hè tháng 06/2026.
  threeStarComments: [
    'Đồ giặt sạch thơm nhưng chiều cuối tuần cao điểm khách sạn gửi lô đông, quầy ghi phiếu chờ chừng 10–15 phút.',
    'Là hơi chăn mỏng rất đẹp, tuy nhiên shipper giao trả tới homestay phố Tây trễ hơn hẹn 15 phút vì đường đông khách du lịch.',
    'Chất lượng giặt ổn, chỉ mong tiệm thông báo rõ khung giờ dự kiến xong thêm vào dịp cuối tuần mùa hè đông đơn.',
  ],

  reviewTags: [
    'Đồ thể thao du lịch sạch thơm',
    'Chăn mỏng homestay gọn gàng',
    'Mùa hè Huế giao đúng hẹn',
    'Sấy khô ngày giông chiều',
    'B2B đếm đủ từng bộ',
    'Đặt lịch Portal tiện lợi',
  ],

  // 10 ghi chú đơn hàng B2C tháng 06: đồ du lịch hè, chăn mỏng homestay, đồ thể thao.
  orderNotes: [
    'Đồ thể thao và áo phông đi biển Thuận An dính cát và mồ hôi, nhờ giặt kỹ và sấy thơm trước chiều nay',
    '4 bộ chăn ga mỏng homestay phố Tây đổi cho khách hè, cuộn gọn từng bộ để xếp lại giường',
    'Mẻ áo quần cả gia đình đi du lịch Huế về 9kg, có đồ bơi và khăn tắm, tách riêng đồ trẻ nhỏ màu nhạt',
    'Bộ đồ chạy bộ dọc bờ sông Hương ướt mồ hôi, giặt nhanh trong ngày để chiều tập tiếp',
    'Chăn mỏng trẻ em ở đường Đống Đa có vết sữa khô, nhờ xử lý trước khi giặt và là hơi nhiệt vừa',
    'Khách du lịch ghé phố Tây không để lại SĐT, cấp mã tra cứu in phiếu K80 để nhận đồ cuối buổi chiều',
    'Áo lụa mỏng đi chụp ảnh Đại Nội sáng mai, nhờ giặt nhẹ và treo móc riêng tránh nhăn',
    'Đồ tập gym màu đen và áo trắng tách túi riêng, dặn dùng nước xả dịu nhẹ không mùi gắt',
    'Quần đùi và áo khoác gió dính bùn sau chuyến lang thang đồi Vọng Cảnh, nhờ chà sạch vết bùn trước khi giặt',
    'Mẻ chăn ga mỏng cho đoàn khách hẹn trả trước 10 giờ sáng thứ Bảy để kịp dọn phòng đón khách',
  ],

  // 6 ghi chú đặt lịch online qua Cổng Khách hàng /portal tháng 06.
  bookingNotes: [
    'Đặt lấy mẻ đồ du lịch hè tại homestay đường Phạm Ngũ Lão sáng 05/06, nhờ gọi trước khi tới cổng phụ',
    'Hẹn lấy 4 bộ chăn ga mỏng homestay ven sông Hương chiều 12/06 trước giờ đón đoàn khách mới',
    'Khách gia đình hẹn lấy đồ thể thao và áo phông ở đường Bà Triệu lúc 7 giờ 30 ngày 18/06 trước khi đi biển',
    'Đặt giao trả đồ sạch cho khách đoàn tại khách sạn phố Tây trước 17 giờ ngày 22/06 để kịp lịch trình',
    'Khách chạy bộ hẹn lấy bộ đồ thể thao ở đường Nguyễn Huệ tối 26/06 sau buổi tập bờ sông',
    'Đặt lấy chăn mỏng cho bé ở khu An Cựu City sáng 29/06, nhờ shipper mang túi buộc kín vì trời có thể mưa giông',
  ],

  // 5 lý do giao thất bại thực tế ở Huế tháng 06 (phố Tây đông khách, giông chiều, khách đi tour).
  failReasons: [
    'Khách đang đi tour tham quan Đại Nội chưa về homestay, hẹn giao lại sau 16 giờ 30',
    'Phố Tây cuối tuần đông khách du lịch, shipper không dừng lâu được nên khách hẹn ra đầu hẻm nhận',
    'Cơn mưa giông chiều đổ xuống đột ngột, khách ở lại quán cà phê chờ tạnh nên hẹn giao lại sau 30 phút',
    'Khách gia đình ra bờ biển Thuận An tắm chưa về, nhắn Zalo hẹn giao lại ca tối sau 19 giờ',
    'Cổng homestay khóa ngoài buổi trưa, lễ tân đang dọn phòng nên hẹn giao lại đầu giờ chiều',
  ],

  // Vật tư tiêu hao tháng 06: cao điểm du lịch hè, đơn lô B2B khách sạn/homestay tăng mạnh cộng thêm
  // HD_B2B_10 Huế Heritage Boutique bắt đầu từ 01/06 nên bột giặt, nước xả, bao giặt và túi gói tăng rõ.
  inventoryImports: {
    VT001: 38,
    VT002: 30,
    VT003: 9,
    VT004: 32,
    VT005: 8,
    VT006: 18,
    VT007: 26,
  },

  // 1 sự cố nhỏ đã bồi thường trong tháng 06: vết ố nhẹ trên áo lụa khách du lịch do xử lý nhiệt chưa phù hợp.
  incidents: [
    {
      hangMuc: 'Áo lụa mỏng màu tím nhạt của khách du lịch bị hằn vệt bóng nhẹ ở tay áo khi là hơi',
      nguyenNhan: 'Bàn là hơi để nhiệt cao hơn mức khuyến nghị cho lụa mỏng trong ca chiều 15/06 đông đơn',
      soTien: 80000,
      trangThai: 'Đã bồi thường',
    },
  ],

  // Chi phí vận hành tháng 06/2026: mặt bằng 8.5tr, điện ~4.1tr (cao điểm hè, điều hòa phòng chờ
  // và máy sấy chạy nhiều ngày giông), nước ~1.6tr, bảo trì máy 1.2tr, marketing hè 1.0tr,
  // internet/phần mềm 600k.
  expenses: [
    {
      ngay: 5,
      nhom: 'Mặt bằng',
      ten: 'Thuê mặt bằng cửa hàng số 28 Lê Lợi, TP. Huế tháng 06/2026',
      soTien: 8500000,
      pttt: 'Chuyển khoản',
      chungTu: 'MB-202606',
      ghiChu: 'Thanh toán đầu tháng theo hợp đồng thuê mặt bằng kỳ 06/2026',
    },
    {
      ngay: 20,
      nhom: 'Điện',
      ten: 'Tiền điện 3 pha tháng 06/2026 — cao điểm du lịch hè, điều hòa phòng chờ và máy sấy chạy nhiều ngày giông',
      soTien: 4100000,
      pttt: 'Chuyển khoản',
      chungTu: 'EVN-202606',
      ghiChu: 'Nắng nóng tháng 6, điều hòa chạy liên tục giờ cao điểm và sấy bổ sung ngày mưa giông',
    },
    {
      ngay: 20,
      nhom: 'Nước',
      ten: 'Tiền nước tháng 06/2026',
      soTien: 1600000,
      pttt: 'Chuyển khoản',
      chungTu: 'NCT-202606',
      ghiChu: 'Tăng theo sản lượng giặt đồ du lịch hè và đơn lô chăn ga B2B thêm HD_B2B_10',
    },
    {
      ngay: 11,
      nhom: 'Bảo trì máy',
      ten: 'Bảo trì định kỳ máy giặt công nghiệp và máy sấy tháng 06/2026',
      soTien: 1200000,
      pttt: 'Chuyển khoản',
      chungTu: 'BT-202606',
      ghiChu: 'Thay lọc xơ vải, vệ sinh lồng sấy và kiểm tra bơm nước trước cao điểm hè',
    },
    {
      ngay: 8,
      nhom: 'Marketing',
      ten: 'Chiến dịch marketing hè 2026 cho homestay/khách sạn phố Tây và giặt đồ thể thao du lịch',
      soTien: 1000000,
      pttt: 'Chuyển khoản',
      chungTu: 'MKT-202606',
      ghiChu: 'Tờ rơi tại homestay bờ sông Hương, bài đăng Cổng Khách hàng /portal ưu đãi hè',
    },
    {
      ngay: 22,
      nhom: 'Khác',
      ten: 'Cước Internet và phần mềm quản lý EVO Laundry tháng 06/2026',
      soTien: 600000,
      pttt: 'Chuyển khoản',
      chungTu: 'WEBPOS-202606',
      ghiChu: 'Duy trì POS quầy, Cổng Khách hàng /portal và kết nối đối soát B2B',
    },
  ],
});
