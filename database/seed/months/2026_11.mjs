import { emitMonthSql } from '../lib/month_builder.mjs';

emitMonthSql({
  year: 2026,
  month: 11,
  startDay: 1,
  endDay: 30,
  seed: 20261111,
  closeB2BStatements: true,

  // Tháng 11/2026 TP. Huế: đỉnh điểm mưa lạnh ẩm với 3 đợt mưa dài 2–6, 12–16 và 21–25/11.
  // Hơi lạnh kèm mưa phùn khiến đồ phơi mãi không khô, nhu cầu giặt sấy chăn dày, áo khoác,
  // sấy nhanh dưới 4 giờ lên đỉnh năm; nhiều khách đặt giao nhận tận nơi vì ngại ra đường mưa rét.
  theme: 'TP. Huế đỉnh điểm mưa lạnh ẩm tháng 11 với 3 đợt mưa dài 2–6, 12–16 và 21–25/11, nhu cầu giặt sấy chăn dày, áo khoác và sấy nhanh dưới 4 giờ lên đỉnh năm, đặt giao nhận tận nơi tăng mạnh',
  rainyDays: [2, 3, 4, 5, 6, 12, 13, 14, 15, 16, 21, 22, 23, 24, 25],
  peakDays: [2, 3, 4, 5, 6, 12, 13, 14, 15, 16, 21, 22, 23, 24, 25],

  // Lượng đơn tháng 11: ngày thường 9–15 đơn, cuối tuần 15–20 đơn; các đợt mưa lạnh
  // 2–6, 12–16, 21–25/11 cộng hưởng nhu cầu sấy chăn dày/áo khoác nên phổ biến 14–24 đơn/ngày.
  volume: {
    tueWed: [12, 16],
    midWeek: [15, 19],
    weekend: [20, 26],
  },

  // Mưa lạnh ẩm: sấy áo quần, giặt & sấy, chăn ga dày, chăn ga giặt sấy và sấy nhanh <4H
  // bứt phá mạnh nhất trong năm; áo khoác/là hơi tăng nhẹ do nhu cầu là phẳng kịp đi làm ngày rét.
  serviceBias: {
    DV_AQ_GIAT: 1.1,
    DV_AQ_SAY: 2.0,
    DV_AQ_GS: 1.85,
    DV_AQ_NHANH: 1.95,
    DV_CG_GIAT: 1.25,
    DV_CG_SAY: 1.9,
    DV_CG_GS_MONG: 1.95,
    DV_CG_GS_DAY: 2.1,
    DV_CG_NHANH: 1.8,
    DV_LH_SOMI: 1.15,
    DV_LH_QUAN: 1.1,
    DV_LH_VEST: 1.15,
    DV_LH_PHONG: 1.25,
    DV_LH_SHORT: 1.0,
  },

  // Mùa mưa lạnh, khách du lịch trú mưa lưu trú dài ngày hơn nên khách sạn/spa gom chăn dày
  // và khăn ẩm tăng nhẹ; nhà hàng vẫn giữ nhịp đều.
  b2bMultiplier: 1.25,

  // 10 nhận xét tiếng Việt tự nhiên của khách Huế đúng bối cảnh tháng 11/2026.
  reviewTemplates: [
    'Đợt mưa lạnh 2–6/11 phơi cả tuần không khô, gửi gói Sấy áo quần ở tiệm Lê Lợi lấy về khô ráo thơm tho, cảm giác ấm hẳn.',
    'Chăn bông dày phòng ngủ đường Hùng Vương ẩm mốc sau mưa 13/11, giặt sấy chăn ga dày xong mềm tơi, tối đắp không còn ngai ngái.',
    'Sáng 22/11 trời mưa rét cần bộ vest kịp đi làm, đặt Giặt Sấy NHANH < 4H mà chưa đầy 3 tiếng đã nhận, phẳng phiu thơm mùi nước xả.',
    'Áo khoác phao và áo nỉ của con ướt sũng khi đi học về ngày 15/11, tiệm sấy khô nhanh, còn gấp gọn cho vào túi giấy cẩn thận.',
    'Đặt lấy đồ tận nơi trên /portal lúc mưa phùn chiều 4/11, shipper mặc áo mưa tới đúng hẹn, túi buộc kín không rỉ nước ra sàn.',
    'Chăn lông cừu nhà ở khu An Cựu City lâu ngày hút ẩm mùa mưa lạnh, giặt sấy khử mùi xong bông xốp thơm như mới mua.',
    'Đợt mưa dài 21–25/11, gửi cả ga giường và vỏ gối ở đường Bà Triệu, tính tiền theo kg minh bạch, trả đồ chiều nào cũng khô tơi.',
    'Bộ sơ mi trắng bị mưa lạnh hắt ướt trên đường Nguyễn Huệ, nhờ giặt sấy nhanh và là hơi ve áo, hôm sau mặc đi họp ai cũng khen phẳng.',
    'Khách sạn bên Đống Đa gửi đơn lô chăn dày mùa mưa lạnh, bảng kê B2B chốt rõ ràng, đối soát chuyển khoản không lệch đồng nào.',
    'Gói Giặt & Sấy cho cả nhà 4 người trong tuần mưa rét 23/11, quần áo thơm khô ráo, nhân viên còn nhắc cho thêm nước xả dịu nhẹ cho đồ em bé.',
  ],

  // 3 góp ý 3 sao thực tế trong tháng 11/2026.
  threeStarComments: [
    'Đồ sấy khô thơm ổn nhưng tối 4/11 mưa lạnh khách gửi sấy chăn dày dồn nhiều nên nhận đồ trễ hơn giờ hẹn khoảng 25 phút.',
    'Gói sấy nhanh dưới 4 giờ rất tiện ngày mưa rét, mong tiệm nhắn Zalo sớm hơn lúc đồ xong để kịp lấy trước khi trời tối mưa phùn.',
    'Chất lượng giặt tốt, chỉ tiếc chiều 22/11 shipper giao trả chậm 15 phút vì kẹt xe đoạn đường Phan Chu Trinh lúc mưa tan tầm.',
  ],

  reviewTags: [
    'Sấy khô ngày mưa lạnh',
    'Chăn bông thơm tơi',
    'Sấy nhanh dưới 4 giờ',
    'Áo khoác khô ráo',
    'Shipper mưa đúng hẹn',
    'Khử mùi ẩm mốc tốt',
  ],

  // 10 ghi chú đơn hàng B2C tháng 11/2026: mưa lạnh ẩm, chăn dày, áo khoác, sấy nhanh.
  orderNotes: [
    'Chăn bông dày phòng ngủ đường Bà Triệu bị ẩm mốc mùa mưa lạnh 2–6/11, nhờ giặt sấy kỹ và thêm nước xả hương nhẹ',
    'Áo khoác phao lông vũ của khách bị ướt mưa ngày 13/11, nhờ sấy khô nhiệt vừa để không xẹp lông và gấp gọn',
    'Bộ vest công sở cần gấp sáng 23/11 trời rét mưa phùn, nhờ giặt sấy nhanh dưới 4 giờ và là hơi phẳng ve áo',
    'Chăn ga và vỏ gối phòng trọ sinh viên đường Phan Chu Trinh hút ẩm lâu ngày, nhờ sấy khô ráo và gấp riêng từng bộ',
    'Áo nỉ, quần jogger và tất em bé bị ẩm do phơi trong nhà ngày mưa rét 15/11, nhờ giặt nước xả dịu nhẹ và sấy khô hẳn',
    'Áo khoác gió dính bùn đất khi đi xe máy qua đoạn đường trơn 22/11, nhờ chà vết bùn trước rồi giặt sấy khô',
    'Mền bông mỏng khu An Cựu City có mùi tủ ẩm mùa mưa lạnh, nhờ giặt sấy khử mùi và làm tơi bông',
    'Đồ công sở cả tuần bị ướt mưa phùn trên đường Lê Lợi, nhờ giặt & sấy chung một đơn để tiện lấy cuối ngày 24/11',
    'Rèm vải phòng khách hắt mưa từ cửa sổ mấy ngày liền, nhờ giặt sấy khô rồi gấp gọn giao lại trong ca chiều',
    'Áo len trắng của khách cần giặt riêng mẻ đồ sáng màu vì sợ lem màu, nhờ sấy lạnh và là hơi nhẹ mặt trước',
  ],

  // 6 ghi chú đặt lịch online qua Cổng Khách hàng /portal tháng 11/2026.
  bookingNotes: [
    'Đặt lấy chăn bông dày và ga giường tại đường Lê Lợi sáng 3/11 lúc mưa lạnh nặng hạt, nhờ mang túi kéo lớn vì chăn khá nặng',
    'Hẹn lấy áo khoác ướt mưa và quần dài chiều 13/11 ở đường Hùng Vương, nhờ shipper mang túi buộc kín vì trời mưa phùn',
    'Đặt giao trả sơ mi công sở trước 7 giờ 30 sáng 22/11 cho nhà ở đường Đống Đa để kịp giờ họp cơ quan',
    'Hẹn lấy chăn lông cừu và áo nỉ phòng trọ đường Bà Triệu sáng 16/11, ghi chú gọi chuông cổng số 2 vì cổng khóa ngoài giờ',
    'Đặt lịch lấy rèm cửa và mền bông khu An Cựu City chiều 24/11 lúc mưa lạnh kéo dài, nhờ gọi trước 15 phút',
    'Hẹn lấy đồng phục và đồ em bé ở đường Nguyễn Huệ sáng 26/11 sau đợt mưa dài 21–25/11, nhờ chia túi vải riêng và ghi rõ tên',
  ],

  // 5 lý do giao thất bại thực tế ở Huế tháng 11/2026 (mưa lạnh, đường trơn, kẹt xe giờ tan tầm).
  failReasons: [
    'Mưa lạnh chiều 5/11 khiến đường Phan Chu Trinh trơn ướt và kẹt xe, shipper tới chậm quá khung hẹn, khách hẹn giao lại sau 30 phút',
    'Khách đi làm về muộn ngày mưa rét 14/11, cổng nhà khóa ngoài giờ và điện thoại để im lặng, hẹn giao lại ca tối',
    'Hẻm đường Bà Triệu ngập nước mưa sáng 23/11, xe shipper không vào được, liên hệ khách hẹn giao lại đầu giờ chiều',
    'Khách đưa con nhỏ đi học tránh mưa lạnh nên chưa về nhà khu Đống Đa, hẹn giao lại sau 17 giờ 30',
    'Cổng khu chung cư An Cựu City đóng chắn mưa gió, bảo vệ không cho shipper vào, khách nhờ gửi lại quầy để tự lấy hôm sau',
  ],

  // Vật tư tiêu hao tháng 11: mưa lạnh kéo dài 3 đợt, sấy chăn dày liên tục nên bột giặt,
  // nước xả, túi vải lớn, túi nilon buộc kín, túi giấy và móc treo tăng cao nhất năm;
  // nước tẩy tăng nhẹ khi xử lý đồ ẩm mốc và vết bùn mưa.
  inventoryImports: {
    VT001: 44,
    VT002: 38,
    VT003: 12,
    VT004: 42,
    VT005: 12,
    VT006: 21,
    VT007: 34,
  },

  // 1 sự cố đã duyệt trong tháng 11: áo khoác phao của khách bị xước nhẹ lớp vải ngoài
  // do dây khóa kéo của chăn bị kẹt trong lồng sấy ngày cao điểm mưa lạnh 14/11.
  incidents: [
    {
      hangMuc: 'Áo khoác phao của khách bị xước nhẹ lớp vải ngoài ở tay áo trái',
      nguyenNhan: 'Ngày cao điểm mưa lạnh 14/11, khóa kéo của chăn dày kẹt vào tay áo phao trong lồng sấy do lồng quay tải nặng',
      soTien: 140000,
      trangThai: 'Đã duyệt',
    },
  ],

  // Chi phí vận hành tháng 11/2026: mặt bằng 8.5tr, điện 3 pha ~5.6tr do máy sấy chạy
  // liên tục 3 đợt mưa lạnh 2–6, 12–16, 21–25/11, nước ~1.8tr, bảo trì lồng sấy 1.2tr
  // (vệ sinh lọc xơ, kiểm tra rong nhiệt và tra dầu trục sau cao điểm), marketing
  // mùa mưa 900k, internet/phần mềm 650k.
  expenses: [
    {
      ngay: 5,
      nhom: 'Mặt bằng',
      ten: 'Thuê mặt bằng cửa hàng số 28 Lê Lợi, TP. Huế tháng 11/2026',
      soTien: 8500000,
      pttt: 'Chuyển khoản',
      chungTu: 'MB-202611',
      ghiChu: 'Thanh toán đầu tháng theo hợp đồng thuê mặt bằng kỳ 11/2026',
    },
    {
      ngay: 20,
      nhom: 'Điện',
      ten: 'Tiền điện 3 pha tháng 11/2026 — máy sấy chạy liên tục 3 đợt mưa lạnh 2–6, 12–16 và 21–25/11',
      soTien: 5600000,
      pttt: 'Chuyển khoản',
      chungTu: 'EVN-202611',
      ghiChu: 'Điện sấy cao điểm nhất năm do nhu cầu sấy chăn dày, áo khoác và sấy nhanh dưới 4H bùng nổ',
    },
    {
      ngay: 20,
      nhom: 'Nước',
      ten: 'Tiền nước tháng 11/2026',
      soTien: 1800000,
      pttt: 'Chuyển khoản',
      chungTu: 'NCT-202611',
      ghiChu: 'Sản lượng giặt chăn ga dày, áo khoác và đồ ẩm mốc sau mưa lạnh tăng mạnh so với tháng 10',
    },
    {
      ngay: 21,
      nhom: 'Bảo trì máy',
      ten: 'Bảo trì lồng sấy, vệ sinh lọc xơ và kiểm tra rong nhiệt máy sấy sau đợt mưa lạnh cao điểm tháng 11/2026',
      soTien: 1200000,
      pttt: 'Chuyển khoản',
      chungTu: 'BT-202611',
      ghiChu: 'Thay dây curoa lồng sấy, vệ sinh ống xả bụi xơ và tra dầu trục sau các đợt sấy chăn dày tăng ca',
    },
    {
      ngay: 10,
      nhom: 'Marketing',
      ten: 'Chiến dịch mùa mưa lạnh Huế tháng 11 — quảng bá gói Sấy áo quần, chăn dày và Giặt Sấy NHANH < 4H',
      soTien: 900000,
      pttt: 'Chuyển khoản',
      chungTu: 'MKT-202611',
      ghiChu: 'Đăng bài cộng đồng cư dân TP. Huế, biển bảng tại quầy và đẩy mạnh đặt lịch lấy đồ tận nơi qua /portal ngày mưa rét',
    },
    {
      ngay: 23,
      nhom: 'Khác',
      ten: 'Cước Internet và phần mềm quản lý EVO Laundry tháng 11/2026',
      soTien: 650000,
      pttt: 'Chuyển khoản',
      chungTu: 'WEBPOS-202611',
      ghiChu: 'Duy trì POS quầy, Cổng Khách hàng /portal, Zalo nhắc hẹn và kết nối đối soát bảng kê B2B',
    },
  ],
});
